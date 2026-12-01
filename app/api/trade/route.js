import { admin, getUserFromRequest } from '@/lib/supabaseAdmin';
import { getServerPrices, recomputeNetWorth } from '@/lib/serverMarket';
import { isTradable, ASSET_BY_SYM } from '@/lib/catalog';
import {
  assetClassOf,
  applySlippage,
  usesDeliveryRules,
  computeBuyCosts,
  computeSellCosts,
  intradayQtyFor,
  istDayStartMs,
} from '@/lib/costs';
import { penalise, istDay } from '@/lib/penalties';
import { blockedCashFor } from '@/lib/simAccount';
import { parseBracket } from '@/lib/bracketRules';
import { createBracket, cancelSellOrdersIfEmpty } from '@/lib/bracket';

export const dynamic = 'force-dynamic';

const bad = (message, status = 400) => Response.json({ error: message }, { status });
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const round4 = (n) => Math.round((n + Number.EPSILON) * 10000) / 10000;

// XP per sale (unlimited). Retune here.
const TRADE_XP = { profit: 30, bigProfit: 70, loss: 0, bigPct: 0.02 };
// Sales below this value earn no XP. 0 = all sales count.
const MIN_SELL_VALUE = 500;

// Works out the price, charges and cash effect. Used for both the preview and the real trade,
// so the number the student sees before confirming is the number the server charges.
async function buildQuote(userId, sym, side, qty, marketPrice) {
  const cls = assetClassOf(sym);
  const slip = applySlippage({ side, price: marketPrice, qty, liq: ASSET_BY_SYM[sym]?.liq });
  const price = slip.fillPrice;
  const gross = round2(price * qty);

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('wallet_balance')
    .eq('id', userId)
    .single();
  if (profileError) throw profileError;

  const balance = Number(profile.wallet_balance);
  // Cash held for open limit buys cannot be spent again.
  const blocked = side === 'BUY' ? await blockedCashFor(userId) : 0;
  const available = round2(balance - blocked);
  let costs;
  let avgCost = 0;

  if (side === 'BUY') {
    costs = computeBuyCosts({ cls, price, qty });
  } else {
    const { data: holding, error: holdingError } = await admin
      .from('user_holdings')
      .select('shares, avg_price')
      .eq('user_id', userId)
      .eq('sym', sym)
      .maybeSingle();
    if (holdingError) throw holdingError;
    if (!holding || Number(holding.shares) < qty) {
      return { error: 'Insufficient shares to sell.' };
    }
    avgCost = Number(holding.avg_price);

    let intradayQty = 0;
    if (usesDeliveryRules(cls)) {
      const since = new Date(istDayStartMs()).toISOString();
      const { data: today, error: todayError } = await admin
        .from('trade_history')
        .select('side, qty')
        .eq('user_id', userId)
        .eq('sym', sym)
        .gte('created_at', since);
      if (todayError) throw todayError;

      let boughtToday = 0;
      let soldToday = 0;
      (today || []).forEach((row) => {
        if (row.side === 'BUY') boughtToday += Number(row.qty);
        if (row.side === 'SELL') soldToday += Number(row.qty);
      });
      intradayQty = intradayQtyFor({ boughtToday, soldToday, qty });
    }
    costs = computeSellCosts({ cls, price, qty, intradayQty, avgCost });
  }

  const cashEffect = round2(side === 'BUY' ? gross + costs.total : gross - costs.total);

  if (side === 'SELL' && cashEffect <= 0) {
    return { error: 'This sale is too small to cover its charges. Sell a larger amount.' };
  }

  return {
    quote: {
      sym,
      side,
      qty,
      price,
      marketPrice,
      slippageBps: slip.bps,
      slippageAmount: slip.amount,
      assetClass: cls,
      gross,
      fees: { lines: costs.lines, total: costs.total },
      cashEffect,
      balance,
      blocked,
      affordable: side === 'BUY' ? available >= cashEffect : true,
      intradayQty: costs.intradayQty || 0,
      deliveryQty: side === 'SELL' ? (costs.deliveryQty ?? qty) : 0,
    },
    avgCost,
    costs,
  };
}

export async function POST(req) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return bad('Unauthorized', 401);

    const body = await req.json().catch(() => ({}));
    const action = body.action === 'quote' ? 'quote' : 'execute';
    const sym = body.sym;
    const side = body.side;
    const qty = round4(Number(body.qty));

    if (typeof sym !== 'string' || !['BUY', 'SELL'].includes(side) ||
        !Number.isFinite(qty) || qty < 0.0001 || qty > 1e6) {
      return bad('Invalid order');
    }

    const prices = await getServerPrices(new URL(req.url).origin);
    if (!isTradable(sym)) return bad('This asset is view-only and cannot be traded.');

    const price = prices[sym];
    if (!price) return bad('Price not available');

    const built = await buildQuote(user.id, sym, side, qty, price);
    if (built.error) return bad(built.error);

    // Optional stop-loss and take-profit on a buy. Checked before any money moves.
    let bracket = null;
    if (side === 'BUY') {
      const parsed = parseBracket({ stop: body.stop, target: body.target, entry: price });
      if (parsed.error) return bad(parsed.error);
      bracket = parsed.bracket;
      if (bracket) {
        const { count, error: countError } = await admin
          .from('pending_orders').select('id', { count: 'exact', head: true })
          .eq('user_id', user.id).eq('status', 'OPEN');
        if (countError) throw countError;
        if ((count || 0) > 18) return bad('A bracket needs two free order slots. Cancel an open order first.');
      }
    }

    if (action === 'quote') {
      if (side === 'BUY' && !built.quote.affordable) {
        return Response.json(
          {
            ...built.quote,
            error: built.quote.blocked > 0
              ? 'Not enough available cash. Some cash is blocked for pending buy orders.'
              : 'Insufficient cash balance for this order plus charges.',
          },
          { status: 200 }
        );
      }
      return Response.json(built.quote);
    }

    if (side === 'BUY' && !built.quote.affordable) {
      return bad('Not enough available cash for this order plus charges.');
    }

    const { data, error } = await admin.rpc('execute_trade_v2', {
      p_user: user.id,
      p_sym: sym,
      p_side: side,
      p_qty: qty,
      p_price: built.quote.price,
      p_fees: {
        total: built.costs.total,
        lines: built.costs.lines,
        class: built.quote.assetClass,
        slippage: built.quote.slippageAmount,
        market_price: built.quote.marketPrice,
      },
      p_intraday_qty: built.quote.intradayQty,
      p_kind: 'MARKET',
    });
    if (error) return bad(error.message);

    // The trade is done. Order housekeeping must never turn it into an error.
    let bracketStatus = null;
    try {
      if (side === 'SELL') await cancelSellOrdersIfEmpty(user.id, sym);
      if (bracket) {
        await createBracket({ userId: user.id, sym, qty, stop: bracket.stop, target: bracket.target });
        bracketStatus = 'placed';
      }
    } catch (e) {
      console.error('bracket step failed', e);
      if (bracket) bracketStatus = 'failed';
    }

    // A sale at a loss bigger than 5% costs a little XP (the trade itself never fails because of this)
    let xpNote = null;
    try {
      const cost = built.avgCost * qty;
      const pnl = Number(data.realized_gross);
      if (side === 'SELL' && cost > 0 && Number.isFinite(pnl) && pnl < -0.05 * cost) {
        const pct = Math.round((-pnl / cost) * 100);
        const r = await penalise({ userId: user.id, kind: 'trade', reason: 'Trade closed at a loss', day: istDay(0), ref: 'trade:' + data.history_id });
        xpNote = 'Your trade dipped ' + pct + '%.' + (r.applied ? ' That costs ' + r.amount + ' XP. Check the news and your stop-loss next time.' : ' Learn from it and try again.');
      }
    } catch (penErr) { console.error('penalty failed', penErr); }

    let xpEarned = 0;
    if (side === 'SELL') {
      try {
        const basis = built.avgCost * qty;
        const pnl = Number(data.realized_gross);
        const value = built.quote.price * qty;
        if (basis > 0 && Number.isFinite(pnl) && value >= MIN_SELL_VALUE) {
          if (pnl > 0) {
            xpEarned = pnl / basis > TRADE_XP.bigPct
              ? TRADE_XP.bigProfit : TRADE_XP.profit;
          } else {
            xpEarned = TRADE_XP.loss;
          }
          const r = await admin.from('trade_history')
            .update({ xp: xpEarned }).eq('id', data.history_id);
          if (r.error) { console.error(r.error.message); xpEarned = 0; }
        }
      } catch (e) { console.error(e); xpEarned = 0; }
    }

    const netWorth = await recomputeNetWorth(user.id, prices);

    return Response.json({
      balance: data.balance,
      price: built.quote.price,
      marketPrice: built.quote.marketPrice,
      slippageAmount: built.quote.slippageAmount,
      gross: data.gross,
      fees: built.quote.fees,
      cashEffect: built.quote.cashEffect,
      intradayQty: built.quote.intradayQty,
      realizedGross: data.realized_gross,
      historyId: data.history_id,
      netWorth,
      xpNote,
      xpEarned,
      bracketStatus,
    });
  } catch (e) {
    console.error('trade failed', e);
    return bad('Trade failed', 500);
  }
}