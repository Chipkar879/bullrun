// lib/bracketRules.js
// A bracket is a stop-loss and a take-profit attached to a buy. When one fills, the other is
// cancelled (OCO = one cancels the other). Pure functions, safe on server and browser.

const empty = (v) => v === undefined || v === null || String(v).trim() === '';
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// entry = the buy price (market price, or the limit price of a limit buy).
// Returns { bracket: null } when neither level is given.
export function parseBracket({ stop, target, entry }) {
  if (empty(stop) && empty(target)) return { bracket: null };
  if (empty(stop) || empty(target)) return { error: 'Enter both a stop-loss and a take-profit, or leave both empty.' };
  const s = r2(Number(stop));
  const t = r2(Number(target));
  if (!(s > 0) || !(t > 0) || !Number.isFinite(t)) return { error: 'Enter valid stop-loss and take-profit prices.' };
  if (s >= entry) return { error: 'The stop-loss must be below the buy price.' };
  if (t <= entry) return { error: 'The take-profit must be above the buy price.' };
  return { bracket: { stop: s, target: t } };
}
