const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { db, hash, seed } = require('./db');
const ach = require('./ach');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

const sessions = new Map(); // token -> userId

// ---------- helpers ----------
const money = (cents) => Math.round(cents) / 100;
const toCents = (amount) => Math.round(Number(amount) * 100);

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const userId = sessions.get(token);
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Missing or invalid token' });
  req.userId = userId;
  return next();
}

function serializePayment(p) {
  return {
    id: p.id,
    payeeId: p.payee_id,
    payeeName: p.payee_name,
    amount: money(p.amount_cents),
    secCode: p.sec_code,
    memo: p.memo,
    effectiveDate: p.effective_date,
    status: p.status,
    returnCode: p.return_code,
    traceNumber: p.trace_number,
    createdAt: p.created_at,
  };
}

const serializePayee = (p) => ({
  id: p.id,
  name: p.name,
  routingNumber: p.routing_number,
  accountMasked: `****${p.account_last4}`,
  accountType: p.account_type,
});

function setStatus(paymentId, from, to, returnCode = null) {
  db.prepare("UPDATE payments SET status = ?, return_code = ?, updated_at = datetime('now') WHERE id = ?").run(to, returnCode, paymentId);
  db.prepare('INSERT INTO audit_log (payment_id, from_status, to_status) VALUES (?, ?, ?)').run(paymentId, from, to);
}

const getPayment = (id, userId) =>
  db.prepare(
    'SELECT p.*, y.name AS payee_name, y.account_last4 FROM payments p JOIN payees y ON y.id = p.payee_id WHERE p.id = ? AND p.user_id = ?',
  ).get(id, userId);

// ---------- auth ----------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'VALIDATION', message: 'Username and password are required' });
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || user.password_hash !== hash(password)) {
    return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid username or password' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, user.id);
  return res.json({ token, user: { id: user.id, username: user.username, fullName: user.full_name, dailyLimit: user.daily_limit } });
});

app.post('/api/auth/logout', auth, (req, res) => {
  sessions.delete((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  res.status(204).end();
});

// ---------- payees ----------
app.get('/api/payees', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM payees WHERE user_id = ? ORDER BY id').all(req.userId);
  res.json(rows.map(serializePayee));
});

app.post('/api/payees', auth, (req, res) => {
  const { name, routingNumber, accountNumber, accountType = 'CHECKING' } = req.body || {};
  const errors = {};
  if (!name || String(name).trim().length < 2) errors.name = 'Payee name must be at least 2 characters';
  if (!ach.isValidRoutingNumber(routingNumber)) errors.routingNumber = 'Invalid routing number';
  if (!ach.isValidAccountNumber(accountNumber)) errors.accountNumber = 'Account number must be 4-17 digits';
  if (!['CHECKING', 'SAVINGS'].includes(accountType)) errors.accountType = 'Account type must be CHECKING or SAVINGS';
  if (Object.keys(errors).length) return res.status(422).json({ error: 'VALIDATION', fields: errors });

  const dup = db.prepare('SELECT id FROM payees WHERE user_id = ? AND routing_number = ? AND account_hash = ?')
    .get(req.userId, routingNumber, hash(accountNumber));
  if (dup) return res.status(409).json({ error: 'DUPLICATE_PAYEE', message: 'This bank account is already saved' });

  const info = db.prepare(
    'INSERT INTO payees (user_id, name, routing_number, account_hash, account_last4, account_type) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(req.userId, String(name).trim(), routingNumber, hash(accountNumber), String(accountNumber).slice(-4), accountType);
  const payee = db.prepare('SELECT * FROM payees WHERE id = ?').get(info.lastInsertRowid);
  return res.status(201).json(serializePayee(payee));
});

app.delete('/api/payees/:id', auth, (req, res) => {
  const pending = db.prepare("SELECT COUNT(*) AS n FROM payments WHERE payee_id = ? AND status = 'PENDING'").get(req.params.id);
  if (pending.n > 0) return res.status(409).json({ error: 'PAYEE_HAS_PENDING', message: 'Cancel pending payments first' });
  const info = db.prepare('DELETE FROM payees WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  if (!info.changes) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.status(204).end();
});

// ---------- payments ----------
app.get('/api/payments', auth, (req, res) => {
  const { status } = req.query;
  let sql = 'SELECT p.*, y.name AS payee_name FROM payments p JOIN payees y ON y.id = p.payee_id WHERE p.user_id = ?';
  const params = [req.userId];
  if (status) { sql += ' AND p.status = ?'; params.push(String(status).toUpperCase()); }
  sql += ' ORDER BY p.id DESC';
  res.json(db.prepare(sql).all(...params).map(serializePayment));
});

app.get('/api/payments/:id', auth, (req, res) => {
  const p = getPayment(req.params.id, req.userId);
  if (!p) return res.status(404).json({ error: 'NOT_FOUND' });
  return res.json(serializePayment(p));
});

app.post('/api/payments', auth, (req, res) => {
  const idemKey = req.headers['idempotency-key'];
  if (idemKey) {
    const existing = db.prepare('SELECT id FROM payments WHERE idempotency_key = ? AND user_id = ?').get(idemKey, req.userId);
    if (existing) return res.status(200).json(serializePayment(getPayment(existing.id, req.userId)));
  }

  const { payeeId, amount, effectiveDate = ach.todayIso(), memo = '', confirmDuplicate = false } = req.body || {};
  const errors = {};
  const payee = db.prepare('SELECT * FROM payees WHERE id = ? AND user_id = ?').get(payeeId, req.userId);
  if (!payee) errors.payeeId = 'Select a valid payee';
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) errors.amount = 'Amount must be greater than 0';
  else if (!/^\d+(\.\d{1,2})?$/.test(String(amount))) errors.amount = 'Amount can have at most 2 decimal places';
  else if (amt > ach.MAX_SINGLE_PAYMENT) errors.amount = `Amount cannot exceed $${ach.MAX_SINGLE_PAYMENT.toLocaleString('en-US')}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) errors.effectiveDate = 'Date must be YYYY-MM-DD';
  else if (effectiveDate < ach.todayIso()) errors.effectiveDate = 'Date cannot be in the past';
  if (String(memo).length > 80) errors.memo = 'Memo must be 80 characters or fewer';
  if (Object.keys(errors).length) return res.status(422).json({ error: 'VALIDATION', fields: errors });

  const cents = toCents(amt);
  const settlementDate = ach.nextBusinessDay(effectiveDate);

  // daily limit (per effective date, excluding cancelled/returned)
  const user = db.prepare('SELECT daily_limit FROM users WHERE id = ?').get(req.userId);
  const used = db.prepare(
    "SELECT COALESCE(SUM(amount_cents),0) AS c FROM payments WHERE user_id = ? AND effective_date = ? AND status IN ('PENDING','COMPLETED')",
  ).get(req.userId, settlementDate).c;
  if (used + cents > toCents(user.daily_limit)) {
    return res.status(422).json({
      error: 'DAILY_LIMIT_EXCEEDED',
      message: `Daily limit of $${user.daily_limit.toLocaleString('en-US')} exceeded. Remaining: $${money(toCents(user.daily_limit) - used).toFixed(2)}`,
    });
  }

  // duplicate detection: same payee + amount + date still pending
  const dup = db.prepare(
    "SELECT id FROM payments WHERE user_id = ? AND payee_id = ? AND amount_cents = ? AND effective_date = ? AND status = 'PENDING'",
  ).get(req.userId, payeeId, cents, settlementDate);
  if (dup && !confirmDuplicate) {
    return res.status(409).json({ error: 'POSSIBLE_DUPLICATE', message: 'A pending payment with the same payee, amount and date exists', duplicateOf: dup.id });
  }

  const seq = (db.prepare('SELECT COALESCE(MAX(id),0) + 1 AS n FROM payments').get().n);
  const info = db.prepare(
    `INSERT INTO payments (user_id, payee_id, amount_cents, memo, effective_date, status, trace_number, idempotency_key)
     VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
  ).run(req.userId, payeeId, cents, memo, settlementDate, ach.traceNumber(seq), idemKey || null);
  db.prepare('INSERT INTO audit_log (payment_id, from_status, to_status) VALUES (?, NULL, ?)').run(info.lastInsertRowid, 'PENDING');
  return res.status(201).json(serializePayment(getPayment(info.lastInsertRowid, req.userId)));
});

app.post('/api/payments/:id/cancel', auth, (req, res) => {
  const p = getPayment(req.params.id, req.userId);
  if (!p) return res.status(404).json({ error: 'NOT_FOUND' });
  if (p.status !== 'PENDING') return res.status(409).json({ error: 'INVALID_STATE', message: `Cannot cancel a ${p.status} payment` });
  setStatus(p.id, 'PENDING', 'CANCELLED');
  return res.json(serializePayment(getPayment(p.id, req.userId)));
});

/** Simulates the nightly ACH batch: settles PENDING payments or applies a return code */
app.post('/api/payments/process-batch', auth, (req, res) => {
  const pending = db.prepare(
    "SELECT p.*, y.account_last4 FROM payments p JOIN payees y ON y.id = p.payee_id WHERE p.user_id = ? AND p.status = 'PENDING'",
  ).all(req.userId);
  const result = { processed: 0, completed: 0, returned: 0 };
  for (const p of pending) {
    const code = ach.simulateReturn(p.account_last4);
    setStatus(p.id, 'PENDING', code ? 'RETURNED' : 'COMPLETED', code);
    result.processed += 1;
    result[code ? 'returned' : 'completed'] += 1;
  }
  res.json(result);
});

// ---------- test support (disabled in production) ----------
if (process.env.NODE_ENV !== 'production') {
  app.post('/api/test/reset', (req, res) => {
    seed();
    res.json({ reset: true });
  });
}

app.get('/api/health', (req, res) => res.json({ status: 'UP' }));

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  seed();
  app.listen(PORT, () => console.log(`ACH Pay demo running on http://localhost:${PORT}`));
}

module.exports = app;
