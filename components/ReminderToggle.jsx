'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

function keyToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data && data.session ? data.session.access_token : '';
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
}

export default function ReminderToggle() {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setSupported(ok);
    if (!ok) return;
    navigator.serviceWorker.getRegistration()
      .then((reg) => (reg ? reg.pushManager.getSubscription() : null))
      .then((sub) => setOn(Boolean(sub)))
      .catch(() => {});
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setMsg('Notifications are blocked in your browser settings.');
        setBusy(false);
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
      });
      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (!res.ok) throw new Error('save failed');
      setOn(true);
    } catch (e) {
      setMsg('Could not turn on reminders. Try again.');
    }
    setBusy(false);
  }

  async function turnOff() {
    setBusy(true);
    setMsg('');
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: await authHeaders(),
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setOn(false);
    } catch (e) {
      setMsg('Could not turn off reminders. Try again.');
    }
    setBusy(false);
  }

  if (!supported) {
    return (
      <p className="text-xs text-slate-500 font-medium">
        Daily reminders need a browser that supports notifications. On iPhone, add Bull Run to your Home Screen first.
      </p>
    );
  }

  return (
    <div className="space-y-1">
      <button
        onClick={on ? turnOff : turnOn}
        disabled={busy}
        className={'px-4 py-2 text-xs font-black uppercase tracking-wider rounded-xl transition-all disabled:opacity-50 ' + (on ? 'bg-bull-raised border border-bull-line text-slate-400' : 'bg-bull-lime hover:bg-bull-lime-light text-bull-ink')}
      >
        {busy ? 'Please wait...' : on ? 'Turn off daily quiz reminder' : 'Turn on daily quiz reminder'}
      </button>
      {msg && <p className="text-xs text-rose-400 font-medium">{msg}</p>}
    </div>
  );
}