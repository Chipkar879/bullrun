import { limited } from '@/lib/rateLimit';
import { admin, getUserFromRequest } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const STAFF = '(teacher,school_admin)';

export async function GET(req) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (limited('qlb:' + user.id, 40, 60000)) return Response.json({ error: 'Too many requests' }, { status: 429 });

    const { data: top, error } = await admin
      .from('profiles')
      .select('id, name, quiz_points, role')
      .not('role', 'in', STAFF)
      .order('quiz_points', { ascending: false, nullsFirst: false })
      .order('id', { ascending: true })
      .limit(10);
    if (error) throw error;

    const { data: me } = await admin.from('profiles').select('id, role, quiz_points').eq('id', user.id).maybeSingle();
    let rank = null;
    if (me && me.role !== 'teacher' && me.role !== 'school_admin') {
      const base = () => admin.from('profiles').select('id', { count: 'exact', head: true }).not('role', 'in', STAFF);
      let ahead = 0;
      if (me.quiz_points === null || me.quiz_points === undefined) {
        const a = await base().not('quiz_points', 'is', null);
        const b = await base().is('quiz_points', null).lt('id', me.id);
        ahead = (a.count || 0) + (b.count || 0);
      } else {
        const v = Number(me.quiz_points);
        const a = await base().or(`quiz_points.gt.${v},and(quiz_points.eq.${v},id.lt.${me.id})`);
        ahead = a.count || 0;
      }
      rank = ahead + 1;
    }
    return Response.json({ top: top || [], rank });
  } catch (e) {
    console.error('quiz-leaderboard failed', e);
    return Response.json({ error: 'Could not load standings' }, { status: 500 });
  }
}
