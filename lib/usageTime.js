const KEY = 'bullrun_time';
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { days: {}, t: 0 }; } catch (e) { return { days: {}, t: 0 }; }
}

export function tickTime() {
  try {
    const d = load();
    const now = Date.now();
    if (now - (d.t || 0) < 4500) return;
    d.t = now;
    const k = dayKey();
    d.days[k] = (d.days[k] || 0) + 5;
    const keys = Object.keys(d.days).sort();
    while (keys.length > 60) delete d.days[keys.shift()];
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch (e) {}
}

export function getTimes() {
  const d = load();
  const now = new Date();
  const today = d.days[dayKey(now)] || 0;
  const dow = (now.getDay() + 6) % 7;
  let week = 0;
  for (let i = 0; i <= dow; i++) {
    week += d.days[dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i))] || 0;
  }
  return { today, week };
}

export function fmtTime(s) {
  const m = Math.floor(s / 60);
  if (m < 1) return s > 0 ? '<1 min' : '0 min';
  const h = Math.floor(m / 60);
  return h ? h + 'h ' + pad(m % 60) + 'm' : m + ' min';
}
