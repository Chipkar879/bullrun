// lib/reservations.js
// Cash blocked by open limit-buy orders. Pure functions, safe on server and browser.
// The amount uses the trigger price plus slippage and charges. A limit buy never fills above
// its trigger, so the blocked cash always covers the fill.

import { ASSET_BY_SYM } from './catalog';
import { assetClassOf, applySlippage, computeBuyCosts } from './costs';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function reserveFor({ sym, qty, trigger }) {
  if (!(qty > 0) || !(trigger > 0)) return 0;
  const { fillPrice } = applySlippage({ side: 'BUY', price: trigger, qty, liq: ASSET_BY_SYM[sym]?.liq });
  const costs = computeBuyCosts({ cls: assetClassOf(sym), price: fillPrice, qty });
  return r2(r2(fillPrice * qty) + costs.total);
}

export function blockedByOrders(orders) {
  return r2(
    (orders || []).reduce(
      (sum, o) =>
        o.kind === 'LIMIT_BUY'
          ? sum + reserveFor({ sym: o.sym, qty: Number(o.qty), trigger: Number(o.trigger_price) })
          : sum,
      0
    )
  );
}
