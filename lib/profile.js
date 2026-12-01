// lib/profile.js
// Company numbers for the profile card. Every company and every number is invented.

import { ASSETS, ASSET_BY_SYM } from './catalog';

// Typical debt-to-equity range for each kind of business (lenders borrow far more).
const DEBT_RANGE = {
  'Banking & NBFC': [4.5, 8.5], IT: [0.02, 0.2], 'Energy & Power': [0.5, 1.6],
  'Metals & Mining': [0.2, 1.1], 'Pharma & Health': [0.05, 0.5], 'FMCG & Consumer': [0.05, 0.4],
  Auto: [0.1, 0.9], 'Infra & Industrials': [0.4, 1.7], 'Telecom & Media': [0.6, 2.1],
};

// The same company always gets the same number.
function debtToEquity(sym, category) {
  const [lo, hi] = DEBT_RANGE[category] || [0.2, 1];
  let h = 2166136261;
  for (let i = 0; i < sym.length; i += 1) {
    h ^= sym.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Number((lo + (((h >>> 0) % 1000) / 999) * (hi - lo)).toFixed(2));
}

export function sectorPe(category) {
  const list = ASSETS.filter((a) => a.category === category && a.cls === 'equity')
    .map((a) => Number(a.pe))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (!list.length) return null;
  // The middle value, so one very expensive company does not distort it.
  const mid = Math.floor(list.length / 2);
  return Number((list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2).toFixed(1));
}

export function assetProfile(sym, price) {
  const a = ASSET_BY_SYM[sym];
  if (!a) return null;
  if (a.cls !== 'equity') return { equity: false, cls: a.cls, cap: a.cap, div: a.div };
  const eps = Number(a.eps);
  const pe = price > 0 && eps > 0 ? Number((price / eps).toFixed(1)) : Number(a.pe);
  return {
    equity: true,
    pe: Number.isFinite(pe) ? pe : null,
    sectorPe: sectorPe(a.category),
    category: a.category,
    cap: a.cap,
    eps: a.eps,
    debtToEquity: debtToEquity(a.sym, a.category),
    div: a.div,
  };
}
