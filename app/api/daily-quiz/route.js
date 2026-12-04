import crypto from 'crypto';
import { admin, getUserFromRequest } from '@/lib/supabaseAdmin';
import { ORDER, getLesson } from '@/lib/moduleData';
import { moduleNumber } from '@/lib/progressLogic';
import { calcQuestions } from '@/lib/calcQuiz';
import EXTRA from '@/app/data/quiz_extra.json';

export const dynamic = 'force-dynamic';

const COUNT = 15;
const CALC = 3; // fresh number questions in every quiz
const FROM_BANK = COUNT - CALC;
const LIMIT_SECONDS = 360; // 5 minutes plus a minute of room for Time Freeze
const REPEAT_DAYS = 30;
const LETTERS = ['A', 'B', 'C', 'D'];
const istNow = () => new Date(Date.now() + 19800000);
const istToday = () => istNow().toISOString().slice(0, 10);
const secondsSince = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
const keyOf = (text) => crypto.createHash('md5').update(String(text)).digest('hex').slice(0, 10);
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Every lesson quiz question, with its module number.
function bank() {
  const out = [];
  ORDER.forEach((id) => {
    const lesson = getLesson(id);
    const mod = moduleNumber(id) || 0;
    ((lesson && lesson.quiz) || []).forEach((q) => {
      if (!q || typeof q.question !== 'string' || !Array.isArray(q.options) || q.options.length !== 4) return;
      const ci = Number(q.correctIndex);
      if (!(ci >= 0 && ci < 4)) return;
      out.push({ k: keyOf(q.question), mod, q: q.question, options: q.options.map(String), correct: ci });
    });
  });
  // Extra questions: each topic is treated like its own module
  EXTRA.forEach((x) => out.push({ k: keyOf(x.q), mod: 'x-' + x.topic, q: x.q, options: x.options, correct: x.correct }));
  return out;
}

// 15 questions: not seen recently, at most 2 per module, options shuffled.
function pick(seen) {
  const all = shuffle(bank());
  const fresh = all.filter((x) => !seen.has(x.k));
  const pool = fresh.length >= FROM_BANK * 2 ? fresh : all;
  const used = new Set();
  const perMod = {};
  const chosen = [];
  const take = (x) => { used.add(x.k); perMod[x.mod] = (perMod[x.mod] || 0) + 1; chosen.push(x); };
  for (const x of pool) {
    if (chosen.length >= FROM_BANK) break;
    if (used.has(x.k) || (perMod[x.mod] || 0) >= 2) continue;
    take(x);
  }
  for (const x of pool) {
    if (chosen.length >= FROM_BANK) break;
    if (!used.has(x.k)) take(x);
  }
  const calc = calcQuestions(CALC).map((x) => ({ ...x, k: keyOf(x.q) }));
  return shuffle([...chosen, ...calc]).map((x) => {
    const order = shuffle([0, 1, 2, 3]);
    return { k: x.k, q: x.q, options: order.map((i) => x.options[i]), correct: order.indexOf(x.correct) };
  });
}

// What the browser may see: no correct answers.
const view = (s) => s.questions.map((q, i) => ({
  id: i + 1,
  question_text: q.q,
  option_a: q.options[0],
  option_b: q.options[1],
  option_c: q.options[2],
  option_d: q.options[3],
}));

// Works out the score on the server and saves it once (the unique key stops a second save).
async function finalize(user, s) {
  const total = s.questions.length;
  let score = 0;
  Object.entries(s.answers || {}).forEach(([i, a]) => {
    const q = s.questions[Number(i)];
    if (q && Number(a) === q.correct) score += 1;
  });
  const spent = Math.min(300, Math.max(0, secondsSince(s.started_at)));
  const { error: histError } = await admin.from('quiz_history').insert({
    user_id: user.id, quiz_date: s.quiz_date, score, total, points: score, time_spent: spent,
  });
  if (histError && histError.code !== '23505') throw histError;
  const { data: prof, error: readError } = await admin.from('profiles').select('quiz_points').eq('id', user.id).single();
  if (readError) throw readError;
  let quizPoints = Number(prof.quiz_points || 0);
  if (!histError) {
    quizPoints += score;
    const { error: upError } = await admin.from('profiles').update({ quiz_points: quizPoints, last_quiz_date: s.quiz_date }).eq('id', user.id);
    if (upError) throw upError;
  }
  await admin.from('quiz_sessions').update({ finished: true }).eq('id', s.id);
  return { score, total, points: score, quizPoints };
}

export async function POST(req) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const today = istToday();

    const load = async () => {
      const { data, error } = await admin.from('quiz_sessions').select('*').eq('user_id', user.id).eq('quiz_date', today).maybeSingle();
      if (error) throw error;
      return data;
    };
    let s = await load();

    if (action === 'start') {
      const { data: played } = await admin.from('quiz_history').select('quiz_date').eq('user_id', user.id).eq('quiz_date', today).maybeSingle();
      if (played || (s && s.finished)) return Response.json({ error: 'Already played today' }, { status: 409 });
      if (s && secondsSince(s.started_at) > LIMIT_SECONDS) {
        await finalize(user, s);
        return Response.json({ error: 'Already played today' }, { status: 409 });
      }
      if (!s) {
        const since = new Date(istNow().getTime() - REPEAT_DAYS * 86400000).toISOString().slice(0, 10);
        const { data: old } = await admin.from('quiz_sessions').select('questions').eq('user_id', user.id).gte('quiz_date', since);
        const seen = new Set();
        (old || []).forEach((r) => (r.questions || []).forEach((q) => seen.add(q.k)));
        const { data: created, error } = await admin.from('quiz_sessions')
          .insert({ user_id: user.id, quiz_date: today, questions: pick(seen) }).select('*').single();
        if (error) {
          if (error.code === '23505') s = await load(); else throw error;
        } else s = created;
      }
      if (!s) throw new Error('No session');
      const answered = Object.keys(s.answers || {}).map(Number);
      const startIndex = answered.length ? Math.max(...answered) + 1 : 0;
      if (startIndex >= s.questions.length) {
        await finalize(user, s);
        return Response.json({ error: 'Already played today' }, { status: 409 });
      }
      return Response.json({
        questions: view(s),
        startIndex,
        secondsLeft: Math.max(0, 300 - secondsSince(s.started_at)),
      });
    }

    if (action === 'finish') {
      if (!s) return Response.json({ error: 'No quiz found' }, { status: 400 });
      return Response.json({ ok: true, ...(await finalize(user, s)) });
    }

    if (!s || s.finished) return Response.json({ error: 'No active quiz' }, { status: 409 });
    if (secondsSince(s.started_at) > LIMIT_SECONDS) return Response.json({ error: 'Time is up' }, { status: 410 });

    const idx = Number(body.index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= s.questions.length) return Response.json({ error: 'Bad question' }, { status: 400 });
    const q = s.questions[idx];
    const answers = s.answers || {};

    if (action === 'answer') {
      const choice = Number(body.choice);
      if (!Number.isInteger(choice) || choice < 0 || choice > 3) return Response.json({ error: 'Bad choice' }, { status: 400 });
      if (answers[String(idx)] !== undefined) return Response.json({ error: 'Already answered' }, { status: 400 });
      answers[String(idx)] = choice;
      const { error } = await admin.from('quiz_sessions').update({ answers }).eq('id', s.id);
      if (error) throw error;
      return Response.json({ correctIndex: q.correct });
    }

    if (action === 'fifty') {
      if (s.fifty_used || answers[String(idx)] !== undefined) return Response.json({ error: 'Not available' }, { status: 400 });
      const { data: claimed, error } = await admin.from('quiz_sessions').update({ fifty_used: true }).eq('id', s.id).eq('fifty_used', false).select('id');
      if (error) throw error;
      if (!claimed || !claimed.length) return Response.json({ error: 'Not available' }, { status: 400 });
      const wrong = [0, 1, 2, 3].filter((i) => i !== q.correct);
      const keep = parseInt(crypto.createHash('md5').update(s.id + ':' + idx).digest('hex').slice(0, 6), 16) % 3;
      return Response.json({ hide: wrong.filter((_, j) => j !== keep).map((i) => LETTERS[i]) });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e) {
    console.error('daily-quiz failed', e);
    return Response.json({ error: 'Could not process your quiz' }, { status: 500 });
  }
}
