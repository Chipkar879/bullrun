// SERVER ONLY. Writes new quiz questions every day with Gemini.
// Every question must pass three checks before it is saved. Students never talk to Gemini.
import crypto from 'crypto';
import { admin } from '@/lib/supabaseAdmin';
import { ORDER, getLesson } from '@/lib/moduleData';
import EXTRA from '@/app/data/quiz_extra.json';

const GEN_MODEL = process.env.GEMINI_QUIZ_MODEL || 'gemini-2.5-flash';
const CHECK_MODEL = process.env.GEMINI_QUIZ_CHECK_MODEL || 'gemini-2.5-flash-lite';
const TARGET = 100; // new questions saved per day
const BATCH = 20; // questions written per Gemini request
const PARALLEL = 2; // batches handled at the same time
const MAX_ROUNDS = 6;
const NEW_ROUND_BEFORE_MS = 120000; // do not start another round after this much time
const LETTERS = ['A', 'B', 'C', 'D'];

const TOPICS = [
  'saving money and building an emergency fund',
  'budgeting, needs versus wants',
  'inflation and the changing value of money',
  'simple interest and compound interest',
  'risk and return',
  'diversification',
  'how the stock market works: shares, exchanges, buyers and sellers',
  'reading stock prices, market capitalisation and basic ratios',
  'index funds and mutual funds',
  'bonds and fixed deposits',
  'investor psychology: fear, greed and FOMO',
  'money scams, frauds and online safety',
  'credit, loans, EMIs and debt',
  'banking, UPI and digital payment safety',
  'taxes for beginners',
  'economy basics: GDP, demand and supply',
  'central banks, interest rates and the repo rate',
  'company basics: revenue, profit and dividends',
  'long-term investing and patience',
  'insurance and protecting against risk',
  'entrepreneurship and starting a small business',
  'market orders, limit orders and stop-loss',
  'IPOs and how companies raise money',
  'setting financial goals and planning',
];

const BAD = /\b(fuck\w*|shit\w*|bitch\w*|sex\w*|porn\w*|nude|naked|kill\w*|suicid\w*|murder\w*|rape\w*|drugs?|cocaine|weed|alcohol|beer|liquor|gambl\w*|casino|betting|guaranteed returns?|sure[- ]shot|hot tips?|stock tips?)\b/i;
const NAMES = /\b(reliance|tata|infosys|wipro|adani|hdfc|icici|sbi|paytm|zomato|apple|google|alphabet|tesla|amazon|microsoft|meta|facebook|netflix|nvidia|bitcoin|crypto\w*|dogecoin)\b/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const istDay = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const keyOf = (text) => crypto.createHash('md5').update(String(text)).digest('hex').slice(0, 10);
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const tokens = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
const similar = (a, b) => {
  if (!a.size || !b.size) return false;
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / (a.size + b.size - n) >= 0.6;
};
const isDup = (set, known) => known.some((k) => similar(set, k));

// One Gemini request. Waits and retries on busy or limit errors. The key is sent in a header and never logged.
async function gemini(model, prompt, temperature) {
  let lastErr = new Error('Gemini failed');
  const waits = [5000, 15000, 30000];
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature, responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(70000),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error('Gemini ' + res.status);
        if (attempt < 3) await sleep(waits[attempt]);
        continue;
      }
      if (!res.ok) throw new Error('Gemini ' + res.status);
      const data = await res.json();
      const text = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [])
        .map((p) => p.text || '').join('');
      return JSON.parse(text.replace(/```json|```/g, '').trim());
    } catch (e) {
      lastErr = e;
      if (/Gemini 4\d\d/.test(String(e.message))) throw e; // bad key or request: retrying will not help
      if (attempt < 3) await sleep(2000);
    }
  }
  throw lastErr;
}

const genPrompt = (topic, avoid) => `You write multiple-choice quiz questions for school students in India (ages 13 to 18) who are learning about money, the stock market and the economy.
Topic: ${topic}
Write exactly ${BATCH} different questions on this topic.
Rules:
- Each question must stand alone: no passage, no case study, no "the above", no table or chart.
- Exactly one option is correct. The three wrong options must be clearly wrong to an expert but believable to a beginner.
- Put the correct answer FIRST in the options array. It will be shuffled later.
- Use only facts that do not change over time. No current prices, rates, dates, news or rankings.
- Do not name real companies, products or people. Do not give investment tips or tell students what to buy.
- Do not use "all of the above", "none of the above" or "both A and B".
- Keep the four options similar in length so the right answer is not obvious from its size.
- For maths questions, keep numbers small and double-check the arithmetic.
- Mix difficulty: about 40% easy, 40% medium, 20% harder. Plain English. Indian rupees are fine for examples.
- Clean and school-friendly.
- Do not repeat or rephrase any of these existing questions:
${avoid.length ? avoid.map((q) => '- ' + q).join('\n') : '(none)'}
Reply with JSON only: {"questions":[{"question":"...","options":["correct answer","wrong","wrong","wrong"]}]}`;

const solvePrompt = (items) => `You are an expert in personal finance, the stock market and economics. Answer each multiple-choice question below.
Pick the single best option. If two or more options could be correct, or none is correct, or the question is unclear, answer "X".
Reply with JSON only: {"answers":[{"id":1,"choice":"A"}]}
Questions:
${JSON.stringify(items)}`;

const judgePrompt = (items) => `You are a strict quiz checker for school students. For each question, a marked answer is given.
Say ok=true ONLY if ALL of these are true: the marked answer is correct, each of the other three options is clearly wrong, exactly one option is correct, the wording is clear, and the question does not depend on current prices, rates or news.
Otherwise say ok=false.
Reply with JSON only: {"verdicts":[{"id":1,"ok":true}]}
Questions:
${JSON.stringify(items)}`;

// Raw question -> clean { q, options } or null. options[0] is the correct answer.
function clean(raw) {
  if (!raw || typeof raw.question !== 'string' || !Array.isArray(raw.options) || raw.options.length !== 4) return null;
  const q = raw.question.trim().replace(/\s+/g, ' ');
  const options = raw.options.map((o) => String(o).trim().replace(/\s+/g, ' '));
  if (q.length < 15 || q.length > 260 || options.some((o) => !o || o.length > 140)) return null;
  if (new Set(options.map((o) => o.toLowerCase())).size !== 4) return null;
  if (options.some((o) => /\b(all|none) of the above\b|\bboth [a-d] and [a-d]\b/i.test(o))) return null;
  if (/\b(passage|case study|above text|following text|scenario above)\b/i.test(q)) return null;
  return { q, options };
}

// Shows the questions with shuffled options. Returns true where the checker agrees with the marked answer.
async function solve(model, cands) {
  const perms = cands.map(() => shuffle([0, 1, 2, 3]));
  const items = cands.map((c, i) => ({ id: i + 1, question: c.q, options: perms[i].map((p, j) => LETTERS[j] + ') ' + c.options[p]) }));
  const data = await gemini(model, solvePrompt(items), 0);
  const got = new Map(((data && data.answers) || []).map((a) => [Number(a.id), String(a.choice || '').trim().toUpperCase().slice(0, 1)]));
  return cands.map((c, i) => got.get(i + 1) === LETTERS[perms[i].indexOf(0)]);
}

// Shows the marked answer and asks whether exactly one option is right.
async function judge(model, cands) {
  const perms = cands.map(() => shuffle([0, 1, 2, 3]));
  const items = cands.map((c, i) => ({
    id: i + 1, question: c.q,
    options: perms[i].map((p, j) => LETTERS[j] + ') ' + c.options[p]),
    marked_answer: LETTERS[perms[i].indexOf(0)],
  }));
  const data = await gemini(model, judgePrompt(items), 0);
  const got = new Map(((data && data.verdicts) || []).map((v) => [Number(v.id), v.ok === true]));
  return cands.map((c, i) => got.get(i + 1) === true);
}

async function knownQuestions() {
  const texts = [];
  ORDER.forEach((id) => {
    const lesson = getLesson(id);
    ((lesson && lesson.quiz) || []).forEach((q) => { if (q && q.question) texts.push(q.question); });
  });
  EXTRA.forEach((x) => texts.push(x.q));
  const { data } = await admin.from('ai_quiz_questions').select('q').order('created_at', { ascending: false }).limit(5000);
  (data || []).forEach((r) => texts.push(r.q));
  return texts.map(tokens);
}

// Write one batch on one topic and run the three checks. Throws if a check cannot run, so nothing unchecked is ever saved.
async function processBatch(topic, known, stats) {
  const { data: recent } = await admin.from('ai_quiz_questions').select('q').eq('topic', topic).order('created_at', { ascending: false }).limit(25);
  const avoid = (recent || []).map((r) => r.q);
  const raw = await gemini(GEN_MODEL, genPrompt(topic, avoid), 0.9);
  const list = Array.isArray(raw && raw.questions) ? raw.questions : [];
  stats.generated += list.length;
  let cands = [];
  for (const r of list) {
    const c = clean(r);
    if (!c) { stats.rejected.shape++; continue; }
    const text = c.q + ' ' + c.options.join(' ');
    if (BAD.test(text) || NAMES.test(text)) { stats.rejected.filter++; continue; }
    const set = tokens(c.q);
    if (isDup(set, known) || cands.some((x) => similar(set, x.set))) { stats.rejected.duplicate++; continue; }
    cands.push({ ...c, set, topic });
  }
  cands = cands.slice(0, BATCH);
  const steps = [
    ['check1', () => solve(GEN_MODEL, cands)],
    ['check2', () => solve(CHECK_MODEL, cands)],
    ['check3', () => judge(GEN_MODEL, cands)],
  ];
  for (const [name, run] of steps) {
    if (!cands.length) break;
    const pass = await run();
    stats.rejected[name] += pass.filter((p) => !p).length;
    cands = cands.filter((c, i) => pass[i]);
  }
  return cands;
}

export async function generateDaily() {
  const started = Date.now();
  const day = istDay();
  const stats = {
    day, target: TARGET, saved_before: 0, saved_now: 0, generated: 0, rounds: 0, stopped: '', errors: [],
    rejected: { shape: 0, filter: 0, duplicate: 0, check1: 0, check2: 0, check3: 0 },
  };
  const { count } = await admin.from('ai_quiz_questions').select('id', { count: 'exact', head: true }).eq('day', day);
  let have = count || 0;
  stats.saved_before = have;
  const known = await knownQuestions();
  const dayNum = Math.floor((Date.now() + 19800000) / 86400000);
  let used = ((dayNum * 7) % TOPICS.length) + Math.floor(have / 8); // second run of the day starts on new topics
  let failedRounds = 0;

  for (let round = 0; round < MAX_ROUNDS && have < TARGET; round++) {
    if (round > 0 && Date.now() - started > NEW_ROUND_BEFORE_MS) { stats.stopped = 'time'; break; }
    stats.rounds++;
    const topics = Array.from({ length: PARALLEL }, (_, j) => TOPICS[(used + j) % TOPICS.length]);
    used += PARALLEL;
    const results = await Promise.allSettled(topics.map((t) => processBatch(t, known, stats)));
    const accepted = [];
    let roundErrors = 0;
    for (const r of results) {
      if (r.status === 'rejected') { roundErrors++; stats.errors.push(String((r.reason && r.reason.message) || r.reason).slice(0, 120)); continue; }
      for (const c of r.value) {
        if (isDup(c.set, known)) { stats.rejected.duplicate++; continue; }
        known.push(c.set);
        accepted.push(c);
      }
    }
    const rows = accepted.slice(0, TARGET - have).map((c) => {
      const order = shuffle([0, 1, 2, 3]);
      return { k: keyOf(c.q), topic: c.topic, q: c.q, options: order.map((i) => c.options[i]), correct: order.indexOf(0), day };
    });
    if (rows.length) {
      const { data, error } = await admin.from('ai_quiz_questions').upsert(rows, { onConflict: 'k', ignoreDuplicates: true }).select('k');
      if (error) { stats.errors.push('save: ' + String(error.message).slice(0, 120)); break; }
      const n = (data || []).length;
      have += n;
      stats.saved_now += n;
    }
    failedRounds = roundErrors === topics.length ? failedRounds + 1 : 0;
    if (failedRounds >= 2) { stats.stopped = 'errors'; break; }
  }
  if (!stats.stopped) stats.stopped = have >= TARGET ? 'target reached' : 'rounds finished';
  stats.total_today = have;
  console.log('ai-quiz', JSON.stringify(stats));
  return stats;
}
