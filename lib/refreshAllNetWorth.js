import { admin } from './supabaseAdmin';
import { getServerPrices } from './serverMarket';

const PAGE = 1000;
const CHUNK = 20;

// Recalculates net worth (cash + holdings at current prices) for everyone who holds shares.
// Only writes rows whose value actually changed.
export async function refreshAllNetWorth(origin) {
  const prices = await getServerPrices(origin);

  // 1. all holdings, paged (Supabase returns at most 1000 rows per request)
  const holdings = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from('user_holdings')
      .select('user_id, sym, shares, avg_price')
      .range(from, from + PAGE - 1);
    if (error) throw error;
    holdings.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }

  const holdingsValue = new Map();
  for (const h of holdings) {
    const px = Number(prices[h.sym] ?? h.avg_price ?? 0);
    holdingsValue.set(
      h.user_id,
      (holdingsValue.get(h.user_id) || 0) + Number(h.shares) * px
    );
  }

  const ids = [...holdingsValue.keys()];
  let updated = 0;

  // 2. cash and saved net worth for those users, then update what changed
  for (let i = 0; i < ids.length; i += CHUNK * 5) {
    const slice = ids.slice(i, i + CHUNK * 5);
    const { data: profs, error } = await admin
      .from('profiles')
      .select('id, wallet_balance, net_worth')
      .in('id', slice);
    if (error) throw error;

    const changes = [];
    for (const p of profs || []) {
      const net = Number(
        (Number(p.wallet_balance || 0) + (holdingsValue.get(p.id) || 0)).toFixed(2)
      );
      if (!Number.isFinite(net)) continue;
      if (Math.abs(net - Number(p.net_worth || 0)) >= 0.01) changes.push({ id: p.id, net });
    }

    for (let j = 0; j < changes.length; j += CHUNK) {
      const results = await Promise.all(
        changes.slice(j, j + CHUNK).map((c) =>
          admin.from('profiles').update({ net_worth: c.net }).eq('id', c.id)
        )
      );
      updated += results.filter((r) => !r.error).length;
    }
  }

  return { holders: ids.length, updated };
}
