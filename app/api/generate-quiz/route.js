import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextResponse } from 'next/server';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

const COUNT = 15;
const MAX_TRIES = 2;
const LETTERS = ['A', 'B', 'C', 'D'];

// Edit these lists to add more variety. Each quiz uses 15 different topics.
const TOPICS = [
  'what a share (stock) is and what owning one means',
  'market order versus limit order',
  'stop-loss orders and why traders use them',
  'bull market versus bear market',
  'how a stock split changes price and share count',
  'bonus shares versus stock split',
  'dividends and dividend yield',
  'P/E ratio and what a high or low value suggests',
  'EPS (earnings per share)',
  'debt-to-equity ratio',
  'market capitalisation: large, mid and small cap',
  'moving averages and crossovers',
  'RSI and overbought or oversold levels',
  'MACD signals',
  'candlestick patterns (doji, hammer, engulfing)',
  'support and resistance levels',
  'volume and what it confirms',
  'Nifty 50 and Sensex: what they measure',
  'NSE and BSE: what each one is',
  'SEBI and how it protects investors',
  'circuit breakers and price bands',
  'T+1 settlement and demat accounts',
  'brokerage, STT and other trading charges',
  'intraday versus delivery trading',
  'diversification and spreading risk',
  'risk-reward ratio when planning a trade',
  'position sizing and not risking too much on one trade',
  'mutual funds and index funds versus picking stocks',
  'IPOs: how a company lists and how investors apply',
  'call options: basic idea and premium',
  'put options: basic idea and premium',
  'futures contracts and lot size',
  'inflation and why saving in cash loses value',
  'compounding and long-term investing',
  'short selling: the idea and its risk',
  'bid, ask and the spread',
  'FII and DII: who they are and why they matter',
  'trading psychology: fear, greed and FOMO',
  'fundamental analysis versus technical analysis',
  'a company result day: how prices can react',
];

const STYLES = [
  'a plain concept check that tests understanding, not memory of a definition',
  'a small calculation with rupee numbers given in the question',
  'a real-life scenario about a student or trader and what is the best action',
  'an "which of these is NOT true" question',
  'spot the beginner mistake in a short statement',
  'compare two things and pick the correct difference',
  'a situation described in words (price, volume or order details) and what it most likely means',
  'a rules question about limits, timings or settlement',
];

const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function makePlan() {
  const topics = shuffle(TOPICS).slice(0, COUNT);
  const styles = shuffle(STYLES);
  return topics.map((topic, i) => ({ topic, style: styles[i % styles.length] }));
}

function buildPrompt(plan) {
  const lines = plan
    .map((p, i) => 'Question ' + (i + 1) + ': topic = ' + p.topic + '; style = ' + p.style)
    .join('\n');
  return [
    'Write exactly ' + COUNT + ' multiple-choice questions for Indian students aged 13 to 18 learning the stock market.',
    'Follow this plan, one question per line, so that no two questions are alike:',
    '',
    lines,
    '',
    'Rules for every question:',
    '1. Keep the question clear and simple, with exactly one correct answer. Use rupee amounts and Indian examples (NSE, BSE, SEBI, Nifty, UPI) where they fit.',
    '2. All four options must be about the same length (within a few words of each other) and written in the same style. The right answer must NOT be longer or more detailed than the wrong ones.',
    '3. Wrong options must be believable mistakes that a beginner might really make, not jokes or obvious nonsense.',
    '4. Never repeat a question idea, a number or a company name within this list.',
    '5. Put the correct answer in option_a and set correct_option to "A". The server shuffles the options afterwards.',
    '6. Do not ask about general accounting, basic economics, maths puzzles or banking trivia.',
    '',
    'Variation seed: ' + Math.floor(Math.random() * 1e9),
  ].join('\n');
}

// Cleans the AI output, drops broken or duplicate questions, and shuffles the options.
function tidy(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const q of raw) {
    if (!q) continue;
    const text = String(q.question_text || '').trim();
    const opts = [q.option_a, q.option_b, q.option_c, q.option_d].map((o) => String(o || '').trim());
    const ci = LETTERS.indexOf(String(q.correct_option || '').trim().toUpperCase().charAt(0));
    if (!text || opts.some((o) => !o) || ci < 0) continue;
    if (new Set(opts.map((o) => o.toLowerCase())).size < 4) continue;
    const norm = text.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
    if (seen.has(norm)) continue;
    seen.add(norm);
    const order = shuffle([0, 1, 2, 3]);
    out.push({
      question_text: text,
      options: order.map((i) => opts[i]),
      correct: order.indexOf(ci),
    });
  }
  return out;
}

// True when the correct option is strictly the longest one.
function longestIsCorrect(q) {
  const lens = q.options.map((o) => o.length);
  const max = Math.max(...lens);
  return lens[q.correct] === max && lens.filter((l) => l === max).length === 1;
}

export async function GET() {
  try {
    if (!process.env.GEMINI_API_KEY) {
      console.error('Missing GEMINI_API_KEY environment variable setup.');
      return NextResponse.json({ error: 'API configuration missing' }, { status: 500 });
    }

    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      systemInstruction:
        'You are a specialized stock market analyst and professional trading instructor. Your sole function is to design clear, varied multiple-choice questions about stock trading, equity investing, chart patterns and Indian stock exchange rules. You write wrong options that are as detailed and believable as the right one.',
      generationConfig: {
        temperature: 1.0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'ARRAY',
          description: 'List of exactly ' + COUNT + ' different stock market multiple choice questions.',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'INTEGER' },
              question_text: { type: 'STRING' },
              option_a: { type: 'STRING' },
              option_b: { type: 'STRING' },
              option_c: { type: 'STRING' },
              option_d: { type: 'STRING' },
              correct_option: {
                type: 'STRING',
                description: 'Letter of the correct option. Always A; the server shuffles the options.',
              },
            },
            required: ['id', 'question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_option'],
          },
        },
      },
    });

    let best = null;
    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      let items = [];
      try {
        const result = await model.generateContent(buildPrompt(makePlan()));
        const text = result.response.text().replace(/```json|```/g, '').trim();
        items = tidy(JSON.parse(text));
      } catch (e) {
        console.error('Quiz attempt ' + (attempt + 1) + ' failed:', e);
        continue;
      }
      if (items.length < 10) continue;
      const biased = items.filter(longestIsCorrect).length;
      if (!best || biased < best.biased || items.length > best.items.length + 2) {
        best = { items, biased };
      }
      // Pure chance would be about a quarter. Accept up to 6 of 15, else try once more.
      if (biased <= 6) break;
    }

    if (!best) throw new Error('No usable quiz was generated');

    const quizData = best.items.slice(0, COUNT).map((q, i) => ({
      id: i + 1,
      question_text: q.question_text,
      option_a: q.options[0],
      option_b: q.options[1],
      option_c: q.options[2],
      option_d: q.options[3],
      correct_option: LETTERS[q.correct],
    }));

    return NextResponse.json(quizData, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      },
    });
  } catch (error) {
    console.error('Gemini runtime API failure:', error);
    return NextResponse.json({ error: 'Failed to generate dynamic context pool' }, { status: 500 });
  }
}
