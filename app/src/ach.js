/**
 * ACH business rules used by the demo app.
 */

/** ABA routing number checksum: 3*(d1+d4+d7) + 7*(d2+d5+d8) + (d3+d6+d9) must be divisible by 10 */
function isValidRoutingNumber(routing) {
  if (!/^\d{9}$/.test(String(routing))) return false;
  const d = String(routing).split('').map(Number);
  const sum = 3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8]);
  return sum % 10 === 0;
}

const isValidAccountNumber = (acct) => /^\d{4,17}$/.test(String(acct));

/** Weekends are not ACH settlement days: shift to the next Monday. */
function nextBusinessDay(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  const day = d.getUTCDay();
  if (day === 6) d.setUTCDate(d.getUTCDate() + 2);
  if (day === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/** 15-digit trace number: 8-digit ODFI routing prefix + 7-digit sequence */
const traceNumber = (seq) => `02100002${String(seq).padStart(7, '0')}`;

/**
 * Simulated bank response when the batch is processed.
 * Accounts ending in 0001 -> R01 (insufficient funds), 0003 -> R03 (no account).
 */
function simulateReturn(last4) {
  if (last4 === '0001') return 'R01';
  if (last4 === '0003') return 'R03';
  return null;
}

const MAX_SINGLE_PAYMENT = 10000;

module.exports = {
  isValidRoutingNumber, isValidAccountNumber, nextBusinessDay, todayIso, traceNumber, simulateReturn, MAX_SINGLE_PAYMENT,
};
