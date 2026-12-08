/** Returns YYYY-MM-DD for today + n days (UTC, same as the API) */
export const isoDate = (daysFromToday = 0) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
};

/** Next Saturday from today (UTC) */
export const nextSaturday = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
};

export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const formatUsd = (n) =>
  `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Generates a unique numeric account number so tests never collide */
export const uniqueAccount = () => `${Date.now()}`.slice(-10);

/** First Mon–Fri date on or after today + n days (avoids weekend settlement shifts in assertions) */
export const nextWeekday = (daysFromToday = 1) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
