import { admin } from '@/lib/supabaseAdmin';

const getDb = () => (typeof admin === 'function' ? admin() : admin);

async function userFrom(req, db) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  return data && data.user ? data.user : null;
}

export async function POST(req) {
  const db = getDb();
  const user = await userFrom(req, db);
  if (!user) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const sub = body.subscription;
  if (!sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
    return Response.json({ error: 'Bad subscription' }, { status: 400 });
  }
  const { error } = await db.from('push_subscriptions').upsert({
    endpoint: sub.endpoint,
    user_id: user.id,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
  });
  if (error) return Response.json({ error: 'Could not save' }, { status: 500 });
  return Response.json({ ok: true });
}

export async function DELETE(req) {
  const db = getDb();
  const user = await userFrom(req, db);
  if (!user) return Response.json({ error: 'Not logged in' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (!body.endpoint) return Response.json({ error: 'Bad request' }, { status: 400 });
  await db.from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', user.id);
  return Response.json({ ok: true });
}