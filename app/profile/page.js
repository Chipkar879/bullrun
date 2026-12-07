'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Mascot from '@/components/Mascot';
import InstallApp from '@/components/InstallApp';
import RankBadge from '@/components/RankBadge';
import ReminderToggle from '@/components/ReminderToggle';
import { RANKS, getRank } from '@/lib/ranks';
import { supabase } from '@/lib/supabase';
import { getWorldRank } from '@/lib/netWorthRank';
import { fmtTime } from '@/lib/usageTime';
import { AVATARS, BADGES, LEVELS, RARITY, BB_TO_CASH, MIN_BB, avatarById } from '@/lib/gamification';

const inr = (n) => '\u20B9' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const announceAvatar = (id) => window.dispatchEvent(new CustomEvent('bullrun-avatar', { detail: id }));

const CSS = `
@keyframes pfSpin{to{transform:rotate(360deg)}}
@keyframes pfDrift{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(30px,-20px) scale(1.15)}}
@keyframes pfDrift2{0%,100%{transform:translate(0,0) scale(1.1)}50%{transform:translate(-36px,24px) scale(.95)}}
@keyframes pfTwinkle{0%,100%{opacity:0;transform:scale(0)}50%{opacity:1;transform:scale(1)}}
@keyframes pfGrad{0%{background-position:0% 50%}100%{background-position:200% 50%}}
@keyframes pfRise{from{opacity:0;transform:translateY(22px) scale(.98)}to{opacity:1;transform:none}}
@keyframes pfShine{0%{transform:translateX(-130%) skewX(-20deg)}55%,100%{transform:translateX(230%) skewX(-20deg)}}
@keyframes pfPulse{0%,100%{box-shadow:0 0 0 0 var(--pf-glow, rgba(183,243,74,.0))}50%{box-shadow:0 0 30px 4px var(--pf-glow, rgba(183,243,74,.45))}}
@keyframes pfTicker{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes pfRing{from{stroke-dashoffset:100}}
@keyframes pfFlame{0%,100%{transform:scale(1) rotate(-3deg)}50%{transform:scale(1.18) rotate(4deg)}}
@keyframes pfFall{0%{transform:translateY(-10vh) rotate(0);opacity:1}100%{transform:translateY(110vh) rotate(540deg);opacity:0}}
@keyframes pfFloatY{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.pf-spin{animation:pfSpin 5s linear infinite}
.pf-drift{animation:pfDrift 11s ease-in-out infinite}
.pf-drift2{animation:pfDrift2 14s ease-in-out infinite}
.pf-twinkle{animation:pfTwinkle 3.2s ease-in-out infinite}
.pf-gradtext{background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:pfGrad 6s linear infinite}
.pf-rise{animation:pfRise .6s cubic-bezier(.22,1,.36,1) both}
.pf-shine{position:relative;overflow:hidden}
.pf-shine::after{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:pfShine 3.8s ease-in-out infinite;pointer-events:none}
.pf-pulse{animation:pfPulse 2.4s ease-in-out infinite}
.pf-ticker{display:flex;width:max-content;animation:pfTicker 38s linear infinite}
.pf-ticker:hover{animation-play-state:paused}
.pf-ring{animation:pfRing 1.4s cubic-bezier(.22,1,.36,1) both}
.pf-flame{display:inline-block;animation:pfFlame 1.1s ease-in-out infinite}
.pf-float{animation:pfFloatY 3.4s ease-in-out infinite}
.pf-tilt{transition:transform .25s ease,box-shadow .25s ease,border-color .25s ease}
.pf-tilt:hover{transform:translateY(-5px) scale(1.02)}
.pf-fall{position:fixed;top:0;animation-name:pfFall;animation-timing-function:linear;animation-fill-mode:forwards}
.badge-pop{animation:badgePop 2.6s ease-in-out infinite}
@keyframes badgePop{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.07) rotate(-3deg)}}
@media (prefers-reduced-motion:reduce){
  .pf-spin,.pf-drift,.pf-drift2,.pf-twinkle,.pf-gradtext,.pf-rise,.pf-shine::after,.pf-pulse,.pf-ticker,.pf-ring,.pf-flame,.pf-float,.badge-pop{animation:none!important}
  .pf-tilt:hover{transform:none}
}
`;

// Counts up to a number. Starts from the last value, so refreshes glide instead of jumping.
function useCountUp(target, ms) {
  const duration = ms || 1100;
  const [v, setV] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const end = Number(target) || 0;
    const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) { prev.current = end; setV(end); return undefined; }
    const from = prev.current;
    const t0 = performance.now();
    let raf = 0;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      const cur = from + (end - from) * e;
      prev.current = cur;
      setV(cur);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return v;
}

function CountUp({ value, format }) {
  const v = useCountUp(value);
  return <>{format ? format(v) : Math.round(v).toLocaleString('en-IN')}</>;
}

function Confetti({ count = 40 }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        left: (i * 37) % 100,
        delay: (i % 8) * 0.12,
        dur: 2.4 + (i % 5) * 0.35,
        size: 16 + (i % 4) * 5,
        ch: ['\u{1F389}', '\u2728', '\u26A1', '\u{1F4B0}', '\u{1F525}', '\u{1F3C6}'][i % 6],
      })),
    [count]
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" aria-hidden="true">
      {bits.map((b, i) => (
        <span key={i} className="pf-fall" style={{ left: b.left + '%', animationDelay: b.delay + 's', animationDuration: b.dur + 's', fontSize: b.size }}>{b.ch}</span>
      ))}
    </div>
  );
}

const SPARKS = Array.from({ length: 14 }).map((_, i) => ({
  left: (i * 29 + 7) % 96,
  top: (i * 41 + 11) % 88,
  delay: (i % 7) * 0.45,
  size: 10 + (i % 3) * 5,
  ch: i % 3 === 0 ? '\u2728' : i % 3 === 1 ? '\u2B50' : '\u2726',
}));

function Avatar({ id, size = 'h-24 w-24', text = 'text-5xl' }) {
  const a = avatarById(id);
  return (
    <div
      className={size + ' ' + text + ' rounded-3xl grid place-items-center shadow-lg select-none'}
      style={{ background: 'linear-gradient(135deg, ' + a.from + ', ' + a.to + ')' }}
      role="img"
      aria-label={a.name}
    >
      {a.emoji}
    </div>
  );
}

function BadgeTile({ b, got, i }) {
  const r = RARITY[b.rarity] || RARITY.common;
  const legendary = got && b.rarity === 'legendary';
  return (
    <div
      className={'pf-rise pf-tilt rounded-2xl border p-3 text-center ' + (got ? 'pf-shine' : 'border-bull-line bg-bull-bg') + (legendary ? ' pf-pulse' : '')}
      style={{
        animationDelay: Math.min(i, 20) * 0.04 + 's',
        '--pf-glow': b.c[1] + '99',
        ...(got ? { borderColor: r.color, background: 'linear-gradient(160deg, ' + b.c[0] + '26, ' + b.c[1] + '40)', boxShadow: '0 0 20px ' + b.c[1] + '55' } : {}),
      }}
    >
      <div
        className={'mx-auto h-16 w-16 rounded-full grid place-items-center text-3xl ' + (got ? 'badge-pop' : 'bg-bull-raised border border-bull-line')}
        style={got ? { background: 'linear-gradient(135deg, ' + b.c[0] + ', ' + b.c[1] + ')', boxShadow: '0 0 0 3px ' + r.color + ', 0 6px 16px ' + b.c[1] + '99' } : undefined}
        aria-hidden="true"
      >
        <span className={got ? '' : 'grayscale opacity-40'}>{got ? b.icon : '\u{1F512}'}</span>
      </div>
      <p className={'text-sm font-black mt-2 ' + (got ? 'text-white' : 'text-slate-400')}>{b.name}</p>
      <span
        className="inline-block mt-1 rounded-full px-2 py-0.5 text-xs font-black"
        style={{ color: got ? '#0B1220' : r.color, background: got ? r.color : 'transparent', border: got ? 'none' : '1px solid ' + r.color + '66' }}
      >
        {r.label}
      </span>
      <p className="text-xs text-slate-400 mt-1">{got ? 'Earned' : b.hint}</p>
    </div>
  );
}

function ProgressRing({ pct, size = 112, children }) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="pfRingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#B7F34A" />
            <stop offset="55%" stopColor="#19C6B4" />
            <stop offset="100%" stopColor="#B28DFF" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(148,163,184,.18)" strokeWidth="11" />
        <circle
          className="pf-ring"
          cx="60" cy="60" r="50" fill="none" stroke="url(#pfRingGrad)" strokeWidth="11" strokeLinecap="round"
          pathLength="100" strokeDasharray="100" strokeDashoffset={100 - p}
          style={{ filter: 'drop-shadow(0 0 6px rgba(183,243,74,.55))', transition: 'stroke-dashoffset 1s ease' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState(null);
  const [data, setData] = useState(null);
  const [rank, setRank] = useState(null);
  const [toast, setToast] = useState('');
  const [party, setParty] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [status, setStatus] = useState({ message: '', ok: false, busy: false });
  const [picker, setPicker] = useState(false);
  const [bbInput, setBbInput] = useState('');
  const [conv, setConv] = useState({ message: '', ok: false, busy: false });
  const [times, setTimes] = useState({ today: 0, week: 0 });
  useEffect(() => {
    // Account totals from the server, so every device shows the same time
    const up = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const res = await fetch('/api/my-time', { headers: { Authorization: 'Bearer ' + session.access_token }, cache: 'no-store' });
        if (res.ok) setTimes(await res.json());
      } catch (e) {}
    };
    up();
    const t = setInterval(up, 30000);
    document.addEventListener('visibilitychange', up);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', up); };
  }, []);

  const api = useCallback(async (url, body) => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '') },
      body: JSON.stringify(body || {}),
    });
    const out = await res.json().catch(() => ({}));
    return { ok: res.ok, out };
  }, []);

  const loadAll = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { router.push('/signup?mode=login'); return; }
    const { data: p } = await supabase
      .from('profiles')
      .select('name, created_at, quiz_points, role, wallet_balance, net_worth, avatar')
      .eq('id', session.user.id)
      .maybeSingle();
    const staff = p?.role === 'school_admin' || p?.role === 'teacher';
    const next = {
      id: session.user.id,
      name: p?.name || 'Bull Run trader',
      email: session.user.email,
      joined: new Date(p?.created_at || session.user.created_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' }),
      role: p?.role || 'student',
      staff,
      bb: Number(p?.quiz_points || 0),
      cash: Number(p?.wallet_balance || 0),
      netWorth: Number(p?.net_worth || 0),
      avatar: p?.avatar || 'calf',
    };
    setMe(next);
    setEditName(next.name);
    if (!staff) {
      const { ok, out } = await api('/api/badges');
      if (ok) {
        setData(out);
        if (out.newlyEarned && out.newlyEarned.length) {
          setToast('New badge: ' + out.newlyEarned.map((id) => BADGES.find((x) => x.id === id)?.name).filter(Boolean).join(', '));
        }
      }
    }
  }, [api, router]);

  useEffect(() => {
    loadAll().catch((e) => console.error('Profile load error', e)).finally(() => setLoading(false));
  }, [loadAll]);

  // Confetti burst for a new badge
  useEffect(() => {
    if (!String(toast).startsWith('New badge')) return undefined;
    setParty(true);
    const t = setTimeout(() => setParty(false), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Same number as the World tab on the leaderboard, refreshed every 10 seconds
  const rankedId = me && !me.staff ? me.id : null;
  useEffect(() => {
    if (!rankedId) return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const mine = await getWorldRank(supabase, rankedId);
        if (!active || !mine) return;
        setRank(mine.rank);
        setMe((m) => ({ ...m, netWorth: mine.netWorth }));
      } catch (e) {
        console.warn('Rank refresh failed', e);
      }
    };
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [rankedId]);

  const saveName = async (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setStatus({ message: '', ok: false, busy: true });
    const { data: { session } } = await supabase.auth.getSession();
    const { error } = await supabase.from('profiles').update({ name: editName.trim() }).eq('id', session.user.id);
    if (error) { setStatus({ message: error.message, ok: false, busy: false }); return; }
    setMe((m) => ({ ...m, name: editName.trim() }));
    setStatus({ message: 'Name updated.', ok: true, busy: false });
    setTimeout(() => { setEditing(false); setStatus({ message: '', ok: false, busy: false }); }, 1200);
  };

  // Instant switch: update the screen and the header first, save in the background, roll back if refused
  const chooseAvatar = async (id) => {
    const prev = me.avatar;
    if (id === prev) { setPicker(false); return; }
    setMe((m) => ({ ...m, avatar: id }));
    announceAvatar(id);
    setPicker(false);
    const { ok, out } = await api('/api/badges', { action: 'avatar', id });
    if (!ok) {
      setMe((m) => ({ ...m, avatar: prev }));
      announceAvatar(prev);
      setToast(out.error || 'Could not change avatar');
    }
  };

  const convert = async () => {
    const bb = Math.floor(Number(bbInput));
    setConv({ message: '', ok: false, busy: true });
    const { ok, out } = await api('/api/convert-bb', { bb });
    if (!ok) { setConv({ message: out.error || 'Conversion failed', ok: false, busy: false }); return; }
    setConv({ message: 'Converted ' + out.bb_spent + ' BB into ' + inr(out.cash_added) + ' of practice cash.', ok: true, busy: false });
    setBbInput('');
    await loadAll();
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
      const keepTime = window.localStorage.getItem('bullrun_time');
      window.localStorage.clear();
      if (keepTime) window.localStorage.setItem('bullrun_time', keepTime);
      window.sessionStorage.clear();
    } catch (err) {
      console.error('Sign out error', err);
    } finally {
      window.location.href = '/signup';
    }
  };

  if (loading || !me) {
    return (
      <main className="min-h-screen bg-bull-bg text-slate-100 antialiased font-sans">
        <style>{CSS}</style>
        <Navbar />
        <div className="max-w-5xl mx-auto px-6 pt-32 pb-24 flex justify-center">
          <div className="text-center space-y-3">
            <div className="w-12 h-12 border-4 border-bull-lime border-t-transparent rounded-full animate-spin mx-auto" />
            <Mascot mood="thinking" size={96} eager className="mx-auto" />
            <p className="text-slate-400 text-sm">Loading your profile...</p>
          </div>
        </div>
      </main>
    );
  }

  const lvl = data ? data.level : null;
  const rk = data ? getRank(data.xp) : null;
  const earnedCount = data ? data.badges.filter((x) => x.earned).length : 0;
  const bbNum = Math.floor(Number(bbInput)) || 0;
  const capLeft = data ? Math.max(0, data.bb.cap - data.bb.used30) : 0;
  const card = 'bg-bull-surface border border-bull-line rounded-3xl';

  const c0 = rk ? rk.rank.c[0] : '#B7F34A';
  const c1 = rk ? rk.rank.c[1] : '#19C6B4';
  const c2 = rk ? rk.rank.c[2] : '#B28DFF';
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Burning the midnight oil' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : hour < 22 ? 'Good evening' : 'Late night grind';
  const lessonPct = data && data.stats.totalLessons ? (data.stats.lessons / data.stats.totalLessons) * 100 : 0;

  const tickerItems = data ? [
    '\u{1F525} ' + data.xp.toLocaleString('en-IN') + ' XP earned',
    '\u{1F3C5} Rank: ' + (rk ? rk.rank.name : ''),
    '\u{1F396}\uFE0F ' + earnedCount + ' badges collected',
    '\u{1F4DA} ' + data.stats.lessons + ' lessons passed',
    '\u{1F4C8} ' + data.stats.trades + ' trades made',
    '\u26A1 ' + data.streak + ' day quiz streak',
    '\u{1F402} Keep the bull running',
  ] : [];

  const statCards = [
    ['Net worth', me.netWorth, inr, 'text-white', '\u{1F4B8}', '#19C6B4'],
    ['Practice cash', me.cash, inr, 'text-white', '\u{1F4B5}', '#B7F34A'],
    ['Bazaar Bucks', me.bb, (v) => Math.round(v).toLocaleString('en-IN') + ' BB', 'text-bull-lime', '\u{1FA99}', '#F5C542'],
    ['Quiz streak', data ? data.streak : 0, (v) => Math.round(v) + ' days', 'text-amber-300', 'flame', '#FF8A3D'],
    ['World place', rank || null, (v) => '#' + Math.round(v), 'text-emerald-400', '\u{1F30D}', '#B28DFF'],
  ];

  return (
    <main className="min-h-screen bg-bull-bg text-slate-100 antialiased font-sans relative max-w-full overflow-x-hidden pt-24 pb-20">
      <style>{CSS}</style>
      <Navbar />
      {party && <Confetti />}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-5 animate-fadeInFast">

        {toast && (
          <div className="pf-rise flex items-center justify-between gap-3 rounded-2xl border border-bull-lime/50 bg-bull-raised px-4 py-3 text-sm font-bold text-white pf-pulse" style={{ '--pf-glow': 'rgba(183,243,74,.45)' }} role="status">
            <span className="flex items-center gap-3"><Mascot mood={String(toast).startsWith('New badge') ? 'celebrating' : 'oops'} size={48} eager />{toast}</span>
            <button onClick={() => setToast('')} className="text-xs text-slate-400 hover:text-white" aria-label="Dismiss">Close</button>
          </div>
        )}

        {data && data.penalty && (data.penalty.lost > 0 || data.penalty.warnings.length > 0) && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-100 space-y-1" role="status">
            <div className="flex items-center gap-3"><Mascot mood={data.penalty.lost > 0 ? 'encouraging' : 'curious'} size={56} /><div className="space-y-1">
            {data.penalty.warnings.map((w) => <p key={w} className="font-bold">{w}</p>)}
            {data.penalty.lost > 0 && <p className="text-amber-200/80">You have lost {data.penalty.lost} XP to missed days. You can never drop below your current rank, and new XP brings you back up.</p>}
            </div></div>
          </div>
        )}

        {/* Header */}
        <section className={card + ' p-6 sm:p-8 relative overflow-hidden pf-rise'} style={{ borderColor: c1 + '66', boxShadow: '0 0 60px ' + c1 + '22' }}>
          <div className="pf-drift absolute -top-24 -right-16 w-72 h-72 rounded-full blur-3xl pointer-events-none" style={{ background: c1 + '33' }} />
          <div className="pf-drift2 absolute -bottom-28 -left-20 w-72 h-72 rounded-full blur-3xl pointer-events-none" style={{ background: c2 + '26' }} />
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            {SPARKS.map((s, i) => (
              <span key={i} className="pf-twinkle absolute" style={{ left: s.left + '%', top: s.top + '%', animationDelay: s.delay + 's', fontSize: s.size, color: c0 }}>{s.ch}</span>
            ))}
          </div>
          <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="relative self-center sm:self-auto">
              <div className="relative rounded-[28px] overflow-hidden p-1" style={{ boxShadow: '0 0 36px ' + c1 + '77' }}>
                <div className="pf-spin absolute -inset-1/2" style={{ background: 'conic-gradient(' + c0 + ', ' + c1 + ', ' + c2 + ', ' + c0 + ')' }} />
                <div className="relative pf-float"><Avatar id={me.avatar} /></div>
              </div>
              {!me.staff && (
                <button onClick={() => setPicker(true)} aria-label="Edit avatar" className="absolute -bottom-2 -right-2 h-9 w-9 rounded-full bg-bull-lime text-bull-ink font-black text-xs shadow-lg grid place-items-center hover:scale-110 transition-transform">
                  Edit
                </button>
              )}
            </div>
            <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
              <p className="text-xs font-black uppercase tracking-widest font-mono text-slate-400">{greeting}</p>
              {rk && (
                <div className="flex items-center gap-2.5 justify-center sm:justify-start">
                  <span className="pf-float"><RankBadge rank={rk.rank} size={44} /></span>
                  <span className="text-lg font-black text-white" style={{ textShadow: '0 0 18px ' + c1 + '88' }}>{rk.rank.name}</span>
                </div>
              )}
              <h1 className="text-3xl sm:text-4xl font-black text-white break-words">{me.name}</h1>
              {lvl && (
                <div className="max-w-sm mx-auto sm:mx-0">
                  <div className="h-3.5 rounded-full bg-bull-raised border border-bull-line overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rk.pct} aria-label="XP progress">
                    <div className="pf-shine h-full rounded-full transition-all duration-1000" style={{ width: rk.pct + '%', background: 'linear-gradient(90deg, ' + c2 + ', ' + c1 + ', ' + c0 + ')', boxShadow: '0 0 14px ' + c1 + 'aa' }} />
                  </div>
                  <p className="text-sm text-slate-400 mt-1.5"><b className="font-black text-white"><CountUp value={data.xp} /> XP</b>{rk.next ? ' (' + rk.toNext.toLocaleString('en-IN') + ' XP left to ' + rk.next.name + ')' : ' (top rank reached)'}</p>
                </div>
              )}
            </div>
            <div className="flex gap-2 justify-center">
              <button onClick={() => setEditing(!editing)} className="text-sm font-bold text-slate-200 border border-bull-line bg-bull-raised hover:border-bull-lime/50 px-4 py-2 rounded-xl transition">{editing ? 'Cancel' : 'Edit name'}</button>
              <button onClick={signOut} className="text-sm font-bold text-rose-400 border border-rose-900/40 bg-rose-950/20 hover:bg-rose-950/50 px-4 py-2 rounded-xl transition">Sign out</button>
            </div>
          </div>
        </section>

        {/* Ticker */}
        {!me.staff && tickerItems.length > 0 && (
          <div className="pf-rise overflow-hidden rounded-2xl border border-bull-line bg-bull-surface/70 py-2.5" style={{ animationDelay: '.1s' }} aria-label="Your highlights">
            <div className="pf-ticker">
              {[0, 1].map((k) => (
                <div key={k} className="flex shrink-0 items-center" aria-hidden={k === 1}>
                  {tickerItems.map((t, i) => (
                    <span key={i} className="px-6 text-sm font-black font-mono whitespace-nowrap text-slate-200">
                      {t}<span className="ml-6 text-bull-lime">{'\u2022'}</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {editing && (
          <form onSubmit={saveName} className={card + ' p-6 space-y-3 animate-scaleUp border-bull-lime/50'}>
            <label htmlFor="dn" className="text-sm font-bold text-slate-300">Display name</label>
            <input id="dn" value={editName} onChange={(e) => setEditName(e.target.value)} required maxLength={40} className="w-full px-4 py-3 bg-bull-raised border border-bull-line text-white rounded-xl text-sm font-bold focus:outline-none focus:border-bull-lime" />
            {status.message && <p className={'text-sm font-bold ' + (status.ok ? 'text-emerald-400' : 'text-rose-400')}>{status.message}</p>}
            <button type="submit" disabled={status.busy} className="px-5 py-2.5 bg-bull-lime hover:bg-bull-lime-light text-bull-ink text-sm font-black rounded-xl disabled:opacity-50">{status.busy ? 'Saving...' : 'Save name'}</button>
          </form>
        )}

        {me.staff ? (
          <section className={card + ' p-6 space-y-2'}>
            <h2 className="text-lg font-black text-white">Your account</h2>
            <p className="text-sm text-slate-300">Email: <span className="font-mono">{me.email}</span></p>
            <p className="text-sm text-slate-300">Role: {me.role === 'teacher' ? 'Teacher' : 'School admin'}</p>
            <p className="text-sm text-slate-300">Joined: {me.joined}</p>
          </section>
        ) : (
          <>
            {/* Time spent */}
            <section className="grid grid-cols-2 gap-3">
              {[['Today', times.today, '\u23F1\uFE0F', '#19C6B4'], ['This week', times.week, '\u{1F4C5}', '#B28DFF']].map(([l, v, ic, accent]) => (
                <div key={l} className={card + ' pf-rise pf-tilt p-4 relative overflow-hidden'} style={{ borderColor: accent + '55' }}>
                  <div className="absolute inset-x-0 top-0 h-1" style={{ background: 'linear-gradient(90deg, transparent, ' + accent + ', transparent)' }} />
                  <p className="text-xs font-bold text-slate-400 flex items-center gap-1.5"><span className="text-base" aria-hidden="true">{ic}</span>Time on Bull Run, {l.toLowerCase()}</p>
                  <p className="text-2xl font-black font-mono tabular-nums mt-1 text-white">{fmtTime(v)}</p>
                </div>
              ))}
            </section>
            
            {/* Stats */}
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {statCards.map(([l, v, fmt, c, icon, accent], i) => (
                <div
                  key={l}
                  className={card + ' pf-rise pf-tilt p-4 relative overflow-hidden'}
                  style={{ animationDelay: 0.15 + i * 0.07 + 's', borderColor: accent + '55' }}
                >
                  <div className="absolute inset-x-0 top-0 h-1" style={{ background: 'linear-gradient(90deg, transparent, ' + accent + ', transparent)' }} />
                  <div className="absolute -top-8 -right-8 h-24 w-24 rounded-full blur-2xl pointer-events-none" style={{ background: accent + '30' }} />
                  <p className="relative text-xs font-bold text-slate-400 flex items-center gap-1.5">
                    <span className="text-base" aria-hidden="true">{icon === 'flame' ? <span className={data && data.streak > 0 ? 'pf-flame' : ''}>{'\u{1F525}'}</span> : icon}</span>
                    {l}
                  </p>
                  <p className={'relative text-xl font-black font-mono tabular-nums mt-1 break-words ' + c}>
                    {v === null ? '-' : <CountUp value={v} format={fmt} />}
                  </p>
                </div>
              ))}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Learning and trading */}
              <section className={card + ' pf-rise p-6 space-y-4'} style={{ animationDelay: '.3s' }}>
                <h2 className="text-lg font-black text-white">Your progress</h2>
                {data && (
                  <>
                    <div className="flex items-center gap-5">
                      <ProgressRing pct={lessonPct}>
                        <div>
                          <p className="text-2xl font-black font-mono text-white leading-none">{Math.round(lessonPct)}%</p>
                          <p className="text-[12px] font-bold text-slate-400 mt-0.5">LESSONS</p>
                        </div>
                      </ProgressRing>
                      <div>
                        <p className="text-sm text-slate-300">Lessons passed</p>
                        <p className="text-2xl font-black font-mono text-white"><CountUp value={data.stats.lessons} /> <span className="text-slate-500 text-base">/ {data.stats.totalLessons}</span></p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      {[['Trades', data.stats.trades, '\u{1F4C8}'], ['Sectors', data.stats.sectors, '\u{1F9E9}'], ['Quiz days', data.stats.quizDays, '\u{1F9E0}']].map(([l, v, ic]) => (
                        <div key={l} className="pf-tilt bg-bull-raised border border-bull-line rounded-2xl py-3">
                          <p className="text-lg" aria-hidden="true">{ic}</p>
                          <p className="text-xl font-black font-mono"><CountUp value={v} /></p>
                          <p className="text-xs text-slate-400">{l}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <a href="/modules" className="pf-shine px-4 py-2 rounded-xl bg-bull-lime text-bull-ink text-sm font-black hover:bg-bull-lime-light">Continue learning</a>
                  <a href="/simulator" className="px-4 py-2 rounded-xl border border-bull-line bg-bull-raised text-sm font-bold hover:border-bull-lime/50">Open simulator</a>
                </div>
              </section>

              {/* BB wallet */}
              <section className={card + ' pf-rise p-6 space-y-3'} style={{ animationDelay: '.38s' }}>
                <h2 className="text-lg font-black text-white">Bazaar Bucks wallet</h2>
                <p className="text-sm text-slate-300">1 BB = {inr(BB_TO_CASH)} of practice cash. You have <span className="font-mono font-bold text-bull-lime">{me.bb} BB</span>.</p>
                <div className="flex gap-2">
                  <input type="number" min={MIN_BB} step="1" value={bbInput} onChange={(e) => setBbInput(e.target.value)} placeholder={'Min ' + MIN_BB + ' BB'} aria-label="BB to convert" className="flex-1 min-w-0 px-4 py-2.5 bg-bull-raised border border-bull-line rounded-xl text-sm font-bold focus:outline-none focus:border-bull-lime" />
                  <button onClick={convert} disabled={conv.busy || bbNum < MIN_BB || bbNum > me.bb} className="px-4 py-2.5 rounded-xl bg-bull-lime text-bull-ink text-sm font-black disabled:opacity-40">{conv.busy ? 'Converting...' : 'Convert'}</button>
                </div>
                {bbNum >= MIN_BB && <p className="text-sm text-slate-300">You will get {inr(bbNum * BB_TO_CASH)} of practice cash.</p>}
                {conv.message && <p className={'text-sm font-bold ' + (conv.ok ? 'text-emerald-400' : 'text-rose-400')}>{conv.message}</p>}
                {data && <p className="text-xs text-slate-400">You can still convert {capLeft} BB in the next 30 days.</p>}
                {data && data.bb.history.length > 0 && (
                  <ul className="divide-y divide-bull-line border border-bull-line rounded-2xl overflow-hidden text-sm">
                    {data.bb.history.map((h, i) => (
                      <li key={i} className="flex justify-between px-3 py-2 bg-bull-raised/50">
                        <span className="text-slate-300">{new Date(h.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                        <span className="font-mono">-{h.bb_spent} BB, +{inr(h.cash_added)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Rank ladder */}
            {rk && (
              <section className={card + ' pf-rise p-4 sm:p-6 space-y-4'} style={{ animationDelay: '.45s' }}>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-black text-white">Rank ladder</h2>
                  
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3">
                  {RANKS.map((r, i) => {
                    const here = i === rk.index;
                    const reached = i < rk.index;
                    return (
                      <div
                        key={r.id}
                        className={'pf-tilt min-w-0 rounded-2xl border px-1 py-3 sm:px-3 text-center ' + (here ? 'pf-pulse bg-bull-raised' : reached ? 'bg-bull-raised/60' : 'border-bull-line bg-bull-bg')}
                        style={{ '--pf-glow': r.c[1] + '99', ...(here ? { borderColor: r.c[1], boxShadow: '0 0 24px ' + r.c[1] + '66' } : reached ? { borderColor: r.c[1] + '55' } : {}) }}
                      >
                        <div className={'flex justify-center ' + (here ? 'pf-float' : '')}><RankBadge rank={r} size={52} locked={i > rk.index} /></div>
                        <p className={'text-[13px] sm:text-sm font-black mt-1.5 leading-tight break-words ' + (i > rk.index ? 'text-slate-400' : 'text-white')}>{r.name}</p>
                        <p className="text-xs mt-1">
                          <span className={here ? 'font-black text-white' : 'text-slate-400'}>{here ? '\u2B50 You are here' : reached ? '\u2713 Reached' : r.min.toLocaleString('en-IN') + ' XP'}</span>
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Badges */}
            <section className={card + ' pf-rise p-6 space-y-4'} style={{ animationDelay: '.5s' }}>
              <div className="flex items-baseline justify-between">
                <h2 className="text-lg font-black text-white">Badges</h2>
                <span className="text-sm font-bold text-bull-lime">{earnedCount} of {BADGES.length} earned</span>
              </div>
              <div className="h-3 rounded-full bg-bull-raised border border-bull-line overflow-hidden">
                <div className="pf-shine h-full rounded-full transition-all duration-1000" style={{ width: Math.round((earnedCount / BADGES.length) * 100) + '%', background: 'linear-gradient(90deg, #B7F34A, #19C6B4, #B28DFF)', boxShadow: '0 0 12px rgba(25,198,180,.6)' }} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {BADGES
                  .map((x) => ({ b: x, got: !!(data && data.badges.find((y) => y.id === x.id)?.earned) }))
                  .sort((p, q) => Number(q.got) - Number(p.got))
                  .map(({ b, got }, i) => <BadgeTile key={b.id} b={b} got={got} i={i} />)}
              </div>
            </section>
          </>
        )}

        <InstallApp className={card} />

        <section className={card + ' p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm'}>
          <div><p className="text-xs font-bold text-slate-400">Email</p><p className="font-mono [overflow-wrap:anywhere]">{me.email.split('@')[0]}<wbr />@{me.email.split('@')[1]}</p></div>
          <div><p className="text-xs font-bold text-slate-400">Joined</p><p>{me.joined}</p></div>
          <div><p className="text-xs font-bold text-slate-400">About the money</p><p className="text-slate-300">All cash here is practice money. Nothing is bought with real money.</p></div>
        </section>
      </div>

      {picker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bull-bg/80 backdrop-blur-md p-4" role="dialog" aria-modal="true" aria-label="Choose your avatar" onClick={() => setPicker(false)}>
          <div className={card + ' pf-rise w-full max-w-lg max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-2xl'} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-white">Choose your avatar</h2>
              <button onClick={() => setPicker(false)} className="text-sm text-slate-400 hover:text-white" aria-label="Close">Close</button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {AVATARS.map((a) => {
                const locked = a.minLevel > 0 && (!lvl || lvl.index < a.minLevel);
                return (
                  <button key={a.id} disabled={locked} onClick={() => chooseAvatar(a.id)} className={'pf-tilt rounded-2xl border p-2 text-center ' + (me.avatar === a.id ? 'border-bull-lime bg-bull-raised' : 'border-bull-line bg-bull-bg hover:border-bull-lime/50') + (locked ? ' opacity-50 cursor-not-allowed' : '')}>
                    <Avatar id={a.id} size="h-16 w-16 mx-auto" text="text-3xl" />
                    <p className="text-xs font-bold mt-1.5">{a.name}</p>
                    <p className="text-xs text-slate-400">{locked ? 'Level ' + (a.minLevel + 1) : a.minLevel > 0 ? 'Unlocked' : 'Free'}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400">Earn XP from lessons, quizzes, trades and badges to level up and unlock more avatars.</p>
          </div>
        </div>
      )}
    </main>
  );
}
