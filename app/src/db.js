const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'payments.db');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });

const db = new DatabaseSync(DB_FILE);

const hash = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      daily_limit REAL NOT NULL DEFAULT 25000
    );
    CREATE TABLE IF NOT EXISTS payees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      routing_number TEXT NOT NULL,
      account_hash TEXT NOT NULL,
      account_last4 TEXT NOT NULL,
      account_type TEXT NOT NULL CHECK (account_type IN ('CHECKING','SAVINGS')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      payee_id INTEGER NOT NULL REFERENCES payees(id),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      sec_code TEXT NOT NULL DEFAULT 'PPD',
      memo TEXT,
      effective_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PENDING','COMPLETED','CANCELLED','RETURNED')),
      return_code TEXT,
      trace_number TEXT UNIQUE NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id INTEGER NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seed() {
  db.exec('DELETE FROM audit_log; DELETE FROM payments; DELETE FROM payees; DELETE FROM users; DELETE FROM sqlite_sequence;');
  const addUser = db.prepare('INSERT INTO users (username, password_hash, full_name, daily_limit) VALUES (?, ?, ?, ?)');
  addUser.run('ach.tester', hash('Passw0rd!'), 'ACH Tester', 25000);
  addUser.run('low.limit', hash('Passw0rd!'), 'Low Limit User', 500);

  const addPayee = db.prepare(
    'INSERT INTO payees (user_id, name, routing_number, account_hash, account_last4, account_type) VALUES (?, ?, ?, ?, ?, ?)',
  );
  addPayee.run(1, 'City Power & Light', '021000021', hash('123456789'), '6789', 'CHECKING');
  addPayee.run(1, 'Metro Water Utility', '011000015', hash('987654321'), '4321', 'SAVINGS');
}

migrate();

module.exports = { db, hash, migrate, seed };
