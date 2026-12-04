import { admin, getUserFromRequest } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

// Today's and this week's (from Monday) time for the signed-in account, in India time.
export async function GET(req) {
  const user = await getUserFromRequest(req);
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 });
  const now = new Date(Date.now() + 19800000);
  const today = now.toISOString().slice(0, 10);
  const monday = new Date(now.getTime() - ((now.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
  const { data, error } = await admin.from('user_activity').select('day, seconds').eq('user_id', user.id).gte('day', monday);
  if (error) return Response.json({ error: 'Could not load time' }, { status: 500 });
  const sum = (rows) => rows.reduce((a, r) => a + Number(r.seconds || 0), 0);
  return Response.json({ today: sum(data.filter((r) => r.day === today)), week: sum(data) });
}
