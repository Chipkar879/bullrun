import { limited } from '@/lib/rateLimit';
import { admin, getUserFromRequest } from '@/lib/supabaseAdmin';
import { onlyRanked, aheadOf } from '@/lib/netWorthRank';

export const dynamic = 'force-dynamic';

// Only these columns ever leave the server. No email, school, class, documents or XP.
const SAFE = 'id, name, role, net_worth, wallet_balance, avatar';
const clamp = (v, lo, hi, d) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

export async function GET(req) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (limited('lb:' + user.id, 40, 60000)) return Response.json({ error: 'Too many requests' }, { status: 429 });

    const url = new URL(req.url);
    const scope = ['world', 'school', 'class'].includes(url.searchParams.get('scope')) ? url.searchParams.get('scope') : 'world';
    const topCount = clamp(url.searchParams.get('top'), 1, 100, 5);
    const bottomCount = clamp(url.searchParams.get('bottom'), 0, 50, 1);

    const { data: me } = await admin
      .from('profiles')
      .select('id, school_id, specific_class_id, hide_from_public, net_worth')
      .eq('id', user.id)
      .maybeSingle();
    if (!me) return Response.json({ error: 'No profile' }, { status: 403 });

    const applyScope = (query) => {
      query = onlyRanked(query);
      if (scope === 'school' && me.school_id) return query.eq('school_id', me.school_id);
      if (scope === 'class' && me.specific_class_id) return query.eq('specific_class_id', me.specific_class_id);
      return query;
    };
    const rankedQuery = () =>
      applyScope(admin.from('profiles').select(SAFE, { count: 'exact' }))
        .order('net_worth', { ascending: false, nullsFirst: false })
        .order('id', { ascending: true });

    const clean = (t) => ({ id: t.id, name: t.name, role: t.role, avatar: t.avatar, net_worth: t.net_worth ?? t.wallet_balance ?? 0 });
    const toEntries = (rows, start) => (rows || []).map((t, i) => ({ type: 'row', rank: start + i + 1, trader: clean(t) }));

    const myValue = me.hide_from_public ? null : (me.net_worth ?? null);
    const ranked = myValue !== null && Number.isFinite(Number(myValue));
    let entries = [];

    if (!ranked) {
      const { data, count, error } = await rankedQuery().range(0, topCount - 1);
      if (error) throw error;
      const rows = data || [];
      entries = toEntries(rows, 0);
      if ((count ?? 0) > rows.length) entries.push({ type: 'more', key: 'more' });
    } else {
      const value = Number(myValue);
      const { count: ahead, error: aheadError } = await applyScope(
        admin.from('profiles').select('id', { count: 'exact', head: true })
      ).or(aheadOf(value, me.id));
      if (aheadError) throw aheadError;

      const myIndex = ahead ?? 0;
      const windowStart = Math.max(0, myIndex - 1);
      const windowEnd = myIndex + bottomCount;

      if (windowStart <= topCount) {
        const end = Math.max(topCount - 1, windowEnd);
        const { data, count, error } = await rankedQuery().range(0, end);
        if (error) throw error;
        const rows = data || [];
        entries = toEntries(rows, 0);
        if ((count ?? 0) > rows.length) entries.push({ type: 'gap', key: 'gap-bottom' });
      } else {
        const [topRes, winRes] = await Promise.all([
          rankedQuery().range(0, topCount - 1),
          rankedQuery().range(windowStart, windowEnd),
        ]);
        if (topRes.error) throw topRes.error;
        if (winRes.error) throw winRes.error;
        const winRows = winRes.data || [];
        entries = [
          ...toEntries(topRes.data, 0),
          { type: 'more', key: 'more' },
          ...toEntries(winRows, windowStart),
        ];
        if ((winRes.count ?? 0) > windowStart + winRows.length) entries.push({ type: 'gap', key: 'gap-bottom' });
      }
    }
    return Response.json({ entries });
  } catch (e) {
    console.error('leaderboard failed', e);
    return Response.json({ error: 'Could not load leaderboard' }, { status: 500 });
  }
}
