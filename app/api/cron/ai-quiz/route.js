import { generateDaily } from '@/lib/aiQuizGen';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Called by the Vercel cron. Vercel sends "Authorization: Bearer <CRON_SECRET>" by itself.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: 'CRON_SECRET is not set' }, { status: 500 });
  if (req.headers.get('authorization') !== 'Bearer ' + secret) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  if (!process.env.GEMINI_API_KEY) return Response.json({ error: 'GEMINI_API_KEY is not set' }, { status: 500 });
  try {
    return Response.json(await generateDaily());
  } catch (e) {
    console.error('ai-quiz failed', e);
    return Response.json({ error: 'AI quiz job failed' }, { status: 500 });
  }
}
