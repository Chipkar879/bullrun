import { getUserFromRequest } from '@/lib/supabaseAdmin';
import { refreshAllNetWorth } from '@/lib/refreshAllNetWorth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MIN_GAP_MS = 45000;
let lastRun = 0;
let running = null;

export async function POST(req) {
  try {
    const user = await getUserFromRequest(req);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    if (running) return Response.json({ skipped: true });
    if (Date.now() - lastRun < MIN_GAP_MS) return Response.json({ skipped: true });

    lastRun = Date.now();
    running = refreshAllNetWorth(new URL(req.url).origin);
    try {
      const result = await running;
      return Response.json({ ok: true, ...result });
    } finally {
      running = null;
    }
  } catch (e) {
    console.error('refresh-leaderboard failed', e);
    return Response.json({ error: 'Refresh failed' }, { status: 500 });
  }
}
