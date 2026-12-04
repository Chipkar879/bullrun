import { unstable_cache } from 'next/cache';

export const dynamic = 'force-dynamic';

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const BLOCKED = /\b(buy now|sell now|crypto|bitcoin|casino|bet|betting|gambl\w*|loan app|sex\w*|kill\w*|die|suicide|drunk|beer|god|religion|election|nifty|sensex|reliance|tata|adani)\b|https?:/i;
let retryAfter = 0;

const freshJokes = unstable_cache(async (day) => {
  const prompt = 'Write 30 short, clean jokes in English that teach a little financial literacy to school students in India (saving, budgeting, inflation, compounding, risk, scams). Each under 110 characters. No real companies, brands, people, politics, religion, gambling or investment tips. Reply with only a JSON array of strings. Batch date: ' + day;
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 1 } }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error('AI request failed: ' + res.status);
  const data = await res.json();
  const list = JSON.parse(data.candidates[0].content.parts.map((p) => p.text || '').join(''));
  const clean = list.filter((j) => typeof j === 'string' && j.length > 10 && j.length <= 130 && !BLOCKED.test(j));
  if (!clean.length) throw new Error('No usable jokes');
  return clean;
}, ['bulzo-jokes'], { revalidate: 86400 });

export async function GET() {
  if (!process.env.GEMINI_API_KEY || Date.now() < retryAfter) return Response.json({ jokes: [] });
  try {
    const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
    return Response.json({ jokes: await freshJokes(day) });
  } catch (e) {
    console.error('Joke batch failed:', e.message);
    retryAfter = Date.now() + 3600000;
    return Response.json({ jokes: [] });
  }
}
