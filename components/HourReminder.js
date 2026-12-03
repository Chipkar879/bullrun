'use client';

import { useEffect, useState } from 'react';
import { tickTime } from '@/lib/usageTime';

const KEY = 'bullrun_usage';
const HOUR = 60 * 60 * 1000;
const GAP = 30 * 60 * 1000;

const read = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; }
};
const write = (v) => {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
};

export default function HourReminder() {
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let st = read();
    const t0 = Date.now();
    if (!st || t0 - st.last > GAP) st = { start: t0, last: t0, shown: 0 };
    write(st);

    const tick = () => {
      const now = Date.now();
      let cur = read() || st;
      if (now - cur.last > GAP) cur = { start: now, last: now, shown: 0 };
      const hours = Math.floor((now - cur.start) / HOUR);
      if (hours > cur.shown) {
        cur.shown = hours;
        const text = "You've been on Bull Run for " + hours + (hours === 1 ? ' hour' : ' hours') + '. Stretch, drink some water, then get back to it! 💧';
        setMsg(text);
        try {
          if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            new Notification('Bull Run', { body: text });
          }
        } catch (e) {}
      }
      cur.last = now;
      write(cur);
      st = cur;
    };

    const timer = setInterval(tick, 15000);
    const clock = setInterval(() => { if (!document.hidden) tickTime(); }, 5000);
    return () => { clearInterval(timer); clearInterval(clock); };
  }, []);

  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(''), 15000);
    return () => clearTimeout(t);
  }, [msg]);

  if (!msg) return null;
  return (
    <div role="status" className="fixed bottom-4 left-4 z-[80] max-w-xs rounded-2xl border-2 border-bull-lime bg-bull-surface p-4 shadow-2xl animate-fadeInFast">
      <div className="flex items-start gap-3">
        <span className="text-2xl">⏰</span>
        <p className="flex-1 text-sm font-bold text-slate-200">{msg}</p>
        <button type="button" onClick={() => setMsg('')} aria-label="Close" className="text-slate-400 hover:text-white cursor-pointer">✕</button>
      </div>
    </div>
  );
}
