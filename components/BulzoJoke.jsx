'use client';

import { useEffect, useState } from 'react';
import { JOKES } from '@/lib/jokes';

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} };

// Shows a new joke on every visit. The AI batch is saved for the next visit, so nothing waits on it.
export default function BulzoJoke() {
  const [joke, setJoke] = useState('');

  useEffect(() => {
    const pool = [...read('br-ai-jokes'), ...JOKES];
    const seen = read('br-seen-jokes');
    let fresh = pool.filter((j) => !seen.includes(j));
    const reset = !fresh.length;
    if (reset) fresh = pool.filter((j) => j !== seen[seen.length - 1]);
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    setJoke(pick);
    write('br-seen-jokes', [...(reset ? [] : seen), pick].slice(-200));
    fetch('/api/joke')
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d.jokes) && d.jokes.length) write('br-ai-jokes', d.jokes); })
      .catch(() => {});
  }, []);

  return (
    <div className="relative max-w-xs min-h-[64px] flex items-center justify-center rounded-2xl border-2 border-bull-lime/60 bg-bull-surface px-4 py-3 shadow-lg" aria-live="polite">
      <p className="text-sm font-bold leading-snug text-white">{joke || '...'}</p>
      <span className="absolute -bottom-[9px] left-1/2 -translate-x-1/2 h-4 w-4 rotate-45 border-b-2 border-r-2 border-bull-lime/60 bg-bull-surface" />
    </div>
  );
}
