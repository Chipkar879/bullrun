import { admin, getUserFromRequest } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

const HIDE_AT = 2; // a question is hidden once this many different students report it

// A student reports a question from their latest quiz, by its number in that quiz (0 is the first).
export async function POST(req) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const idx = Number(body.index);
    if (!Number.isInteger(idx) || idx < 0) return Response.json({ error: 'Bad question' }, { status: 400 });
    const { data: s, error } = await admin.from('quiz_sessions').select('questions').eq('user_id', user.id)
      .order('quiz_date', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    const q = s && Array.isArray(s.questions) ? s.questions[idx] : null;
    if (!q || !q.k) return Response.json({ error: 'Bad question' }, { status: 400 });
    const { error: insError } = await admin.from('quiz_reports').insert({ user_id: user.id, k: q.k });
    if (insError && insError.code !== '23505') throw insError;
    const { count, error: countError } = await admin.from('quiz_reports').select('user_id', { count: 'exact', head: true }).eq('k', q.k);
    if (countError) throw countError;
    if ((count || 0) >= HIDE_AT) await admin.from('ai_quiz_questions').update({ hidden: true }).eq('k', q.k);
    return Response.json({ ok: true });
  } catch (e) {
    console.error('quiz-report failed', e);
    return Response.json({ error: 'Could not send your report' }, { status: 500 });
  }
}
