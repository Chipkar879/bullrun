import webpush from 'web-push';
import { admin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return Response.json({ error: 'Missing VAPID keys' }, { status: 500 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@example.com', pub, priv);

  const db = typeof admin === 'function' ? admin() : admin;
  const { data: subs, error } = await db.from('push_subscriptions').select('endpoint, p256dh, auth');
  if (error) return Response.json({ error: 'Read failed' }, { status: 500 });

  const payload = JSON.stringify({
    title: 'Bull Run daily quiz',
    body: 'Your daily quiz is ready. Keep your streak going!',
    url: '/quiz',
  });
  let sent = 0;
  const dead = [];
  await Promise.all((subs || []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint);
    }
  }));
  if (dead.length) await db.from('push_subscriptions').delete().in('endpoint', dead);
  return Response.json({ sent, removed: dead.length });
}