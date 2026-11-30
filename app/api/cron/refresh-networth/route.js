import { refreshAllNetWorth } from '@/lib/refreshAllNetWorth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const result = await refreshAllNetWorth(new URL(req.url).origin);
    return Response.json({ ok: true, ...result });
  } catch (e) {
    console.error('cron refresh-networth failed', e);
    return Response.json({ error: 'Refresh failed' }, { status: 500 });
  }
}
