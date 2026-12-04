'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { supabase } from '@/lib/supabase';
import { goToLanding } from '@/lib/landing';
import ResumeSession from '@/components/ResumeSession';

/* ---------- visual effects ---------- */
const BX_CSS = [
  '@keyframes bxFloat{0%,100%{transform:translate(0,0)}50%{transform:translate(30px,-40px)}}',
  '@keyframes bxBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}',
  '@keyframes bxRise{0%{transform:translateY(60px);opacity:0}20%{opacity:.3}100%{transform:translateY(-120vh);opacity:0}}',
  '@keyframes bxShift{to{background-position:300% 50%}}',
  '@keyframes bxShine{0%{left:-60%}60%,100%{left:140%}}',
  '@keyframes bxFall{0%{transform:translateY(-10vh) rotate(0deg);opacity:1}100%{transform:translateY(110vh) rotate(720deg);opacity:0}}',
  '@keyframes bxMarq{to{transform:translateX(-50%)}}',
  '@keyframes bxDraw{0%{stroke-dashoffset:1}60%,100%{stroke-dashoffset:0}}',
  '.bx-grid{background-image:linear-gradient(rgba(163,230,53,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(163,230,53,.07) 1px,transparent 1px);background-size:48px 48px;-webkit-mask-image:radial-gradient(ellipse at 50% 40%,#000 20%,transparent 75%);mask-image:radial-gradient(ellipse at 50% 40%,#000 20%,transparent 75%)}',
  '.bx-orb{animation:bxFloat 12s ease-in-out infinite}',
  '.bx-candle{position:absolute;top:100%;width:8px;border-radius:2px;opacity:0;animation:bxRise 14s linear infinite}',
  '.bx-text{background:linear-gradient(90deg,#a3e635,#34d399,#fde047,#a3e635);background-size:300% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:bxShift 6s linear infinite}',
  '.bx-ring::before{content:"";position:absolute;inset:-2px;border-radius:inherit;padding:2px;background:linear-gradient(120deg,#a3e635,#34d399,#fde047,#f43f5e,#a3e635);background-size:300% 300%;animation:bxShift 5s linear infinite;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;pointer-events:none}',
  '.btn-shine{position:relative;overflow:hidden}',
  '.btn-shine:not(:disabled){box-shadow:0 0 30px rgba(163,230,53,.45)}',
  '.btn-shine::after{content:"";position:absolute;top:0;left:-60%;width:35%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.6),transparent);transform:skewX(-20deg);animation:bxShine 2.8s ease-in-out infinite;pointer-events:none}',
  '.bx-conf{position:absolute;top:0;border-radius:2px;animation:bxFall linear forwards}',
  '.bx-marq{display:flex;width:max-content;animation:bxMarq 18s linear infinite}',
  '.bx-draw{stroke-dasharray:1;animation:bxDraw 3.5s ease-in-out infinite}',
  '.bx-chip{position:absolute;padding:6px 12px;border-radius:999px;font:900 11px ui-monospace,monospace;letter-spacing:.06em;background:color-mix(in srgb,var(--color-bull-surface) 88%,transparent);border:1px solid rgba(132,204,22,.5);box-shadow:0 4px 14px rgba(0,0,0,.08);backdrop-filter:blur(6px);animation:bxBob 5s ease-in-out infinite}',
  '@media (prefers-reduced-motion:reduce){.bx-orb,.bx-candle,.bx-text,.bx-ring::before,.btn-shine::after,.bx-marq,.bx-conf,.bx-draw,.bx-chip{animation:none}.bx-draw{stroke-dashoffset:0}}',
].join(' ');

function BackgroundFX() {
  const glow = useRef(null);
  useEffect(() => {
    const move = (e) => {
      if (glow.current) glow.current.style.background = 'radial-gradient(500px circle at ' + e.clientX + 'px ' + e.clientY + 'px, rgba(163,230,53,.13), transparent 60%)';
    };
    window.addEventListener('mousemove', move);
    return () => window.removeEventListener('mousemove', move);
  }, []);
  const candles = [40, 70, 55, 90, 60, 110, 80, 130, 95, 150, 120, 170, 140, 190];
  return (
    <>
      <style>{BX_CSS}</style>
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="bx-grid absolute inset-0" />
        <div ref={glow} className="absolute inset-0" />
        <div className="bx-orb absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl" style={{ background: 'rgba(163,230,53,.18)' }} />
        <div className="bx-orb absolute top-1/2 -right-32 w-96 h-96 rounded-full blur-3xl" style={{ background: 'rgba(52,211,153,.14)', animationDelay: '-6s' }} />
        {candles.map((h, i) => (
          <div key={i} className="bx-candle" style={{ left: (3 + i * 7) + '%', height: h, background: i % 3 === 0 ? '#f43f5e' : '#a3e635', animationDelay: (-i * 1.9) + 's', animationDuration: (11 + (i % 5) * 2) + 's' }} />
        ))}
        <div className="bx-chip hidden xl:block" style={{ top: '16%', left: '2%', color: '#4d7c0f' }}>📈 RELIANCE +2.4%</div>
        <div className="bx-chip hidden xl:block" style={{ top: '82%', left: '3%', color: '#be123c', animationDelay: '-2s' }}>📉 NIFTY -0.8%</div>
        <div className="bx-chip hidden xl:block" style={{ top: '12%', right: '2%', color: '#a16207', animationDelay: '-3.5s' }}>🏆 RANK #1</div>
        <div className="bx-chip hidden xl:block" style={{ top: '86%', right: '4%', color: '#047857', animationDelay: '-1s' }}>🔥 7 DAY STREAK</div>
      </div>
    </>
  );
}

function MiniChart() {
  const d = 'M0 50 L20 42 L38 46 L58 28 L78 34 L100 16 L120 22 L160 4';
  return (
    <svg viewBox="0 0 160 60" className="w-full h-10">
      <defs>
        <linearGradient id="bxg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a3e635" stopOpacity=".35" />
          <stop offset="1" stopColor="#a3e635" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + ' L160 60 L0 60 Z'} fill="url(#bxg)" />
      <path className="bx-draw" d={d} pathLength="1" fill="none" stroke="#a3e635" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Hero({ isLogin }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min((t - t0) / 1800, 1);
      setN(Math.round(50000 * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const strip = '⚡ ZERO RISK ★ ₹50,000 VIRTUAL CASH ★ 14 MODULES ★ DAILY QUIZ ★ LEADERBOARDS ★ ';
  return (
    <div className="space-y-4 min-w-0 max-w-full w-full flex flex-col items-center text-center">
      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-bull-lime/40 bg-bull-lime/10 text-bull-lime text-[12px] font-black font-mono uppercase tracking-widest">
        <span className="w-1.5 h-1.5 rounded-full bg-bull-lime animate-ping" />
        Free sandbox · No real money
      </span>
      <h2 className="text-5xl font-black leading-[1.05] text-white">
        {isLogin ? (<>Markets are open.<br /><span className="bx-text">Get back in.</span></>) : (<>Trade like a pro.<br /><span className="bx-text">Risk ₹0.</span></>)}
      </h2>
      <div className="grid grid-cols-2 gap-3 w-full text-left">
        {!isLogin && (
          <div className="px-4 py-3 rounded-2xl border border-bull-lime/30 bg-bull-surface/70 backdrop-blur">
            <p className="text-[12px] font-mono font-black uppercase tracking-widest text-slate-400">Starting wallet</p>
            <p className="text-2xl font-black font-mono text-bull-lime">₹{n.toLocaleString('en-IN')}</p>
          </div>
        )}
        <div className={'px-4 py-2 rounded-2xl border border-bull-line bg-bull-surface/70 backdrop-blur ' + (isLogin ? 'col-span-2' : '')}>
          <div className="flex justify-between items-center">
            <p className="text-[12px] font-mono font-black uppercase tracking-widest text-slate-400">Demo portfolio</p>
            <p className="text-[12px] font-mono font-black text-emerald-400">+18.4% 🔥</p>
          </div>
          <MiniChart />
        </div>
      </div>
      <div className="overflow-hidden w-full max-w-full rounded-xl border border-bull-line bg-bull-surface/60 py-2">
        <div className="bx-marq text-[12px] font-mono font-black tracking-widest text-slate-300 whitespace-nowrap">
          <span>{strip}{strip}</span><span>{strip}{strip}</span>
        </div>
      </div>
    </div>
  );
}

function makeConfetti() {
  const colors = ['#a3e635', '#34d399', '#fde047', '#f43f5e', '#38bdf8'];
  return Array.from({ length: 70 }, (_, i) => ({ id: i, left: Math.random() * 100, delay: Math.random() * 0.5, dur: 2 + Math.random() * 1.8, size: 6 + Math.random() * 7, color: colors[i % colors.length] }));
}

function Confetti({ pieces }) {
  if (!pieces.length) return null;
  return (
    <div className="fixed inset-0 z-50 pointer-events-none overflow-hidden">
      {pieces.map((p) => (
        <span key={p.id} className="bx-conf" style={{ left: p.left + '%', width: p.size, height: p.size * 1.6, background: p.color, animationDelay: p.delay + 's', animationDuration: p.dur + 's' }} />
      ))}
    </div>
  );
}

// Scales and centres its content so the whole page always fits the window (no scrolling).
function FitScreen({ children }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const [fit, setFit] = useState({ s: 1, y: 0 });
  useEffect(() => {
    const run = () => {
      if (!outer.current || !inner.current) return;
      const h = inner.current.offsetHeight;
      const ah = outer.current.clientHeight;
      if (window.innerWidth < 1024) { setFit((p) => (p.s === 1 && p.y === 0 ? p : { s: 1, y: 0 })); return; }
      if (!h || !ah) return;
      const s = Math.max(0.5, Math.min(1, ah / h));
      const y = Math.max(0, (ah - h * s) / 2);
      setFit((p) => (Math.abs(p.s - s) < 0.002 && Math.abs(p.y - y) < 1 ? p : { s, y }));
    };
    run();
    const ro = new ResizeObserver(run);
    ro.observe(inner.current);
    ro.observe(outer.current);
    window.addEventListener('resize', run);
    return () => { ro.disconnect(); window.removeEventListener('resize', run); };
  }, []);
  return (
    <div ref={outer} className="lg:h-full w-full lg:overflow-hidden">
      <div ref={inner} className="w-full" style={{ transform: 'translateY(' + fit.y + 'px) scale(' + fit.s + ')', transformOrigin: 'top center' }}>
        {children}
      </div>
    </div>
  );
}

// INTERACTIVE PASSWORD BEAM INPUT COMPONENT
function PasswordBeamInput({
  value,
  onChange,
  onFocus,
  onBlur,
  placeholder = "••••••••",
  required = true,
  minLength = 6
}) {
  const [showPassword, setShowPassword] = useState(false);

  const togglePasswordVisibility = (e) => {
    e.preventDefault();
    setShowPassword((prev) => !prev);
  };

  return (
    <div className="relative w-full overflow-hidden rounded-xl">
      <div className="relative z-10 flex items-center">
        <input
          type={showPassword ? 'text' : 'password'}
          required={required}
          minLength={minLength}
          value={value}
          onChange={onChange}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={placeholder}
          className={`w-full px-4 py-2.5 pr-12 text-sm font-mono transition-all focus:outline-none relative z-10 ${
            showPassword
              ? 'bg-bull-raised text-white border-2 border-bull-lime shadow-[0_0_20px_color-mix(in_srgb,var(--color-bull-lime)_50%,transparent)]'
              : 'bg-bull-raised text-white border border-bull-line focus:border-bull-lime'
          }`}
        />

        {/* EYE TOGGLE BUTTON */}
        <button
          type="button"
          onClick={togglePasswordVisibility}
          className="absolute right-3.5 p-1 text-bull-lime hover:text-white transition-colors cursor-pointer select-none focus:outline-none z-30"
          aria-label="Toggle password visibility"
        >
          <div className="relative w-5 h-5 flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`w-5 h-5 transition-transform duration-200 ${showPassword ? 'scale-110 text-white' : 'text-bull-lime'}`}
            >
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" fill={showPassword ? "var(--color-bull-lime)" : "currentColor"} />
            </svg>
          </div>
        </button>

        {/* LIGHT BEAM SHOOTING DIRECTLY FROM THE EYE */}
        {showPassword && (
          <div
            className="absolute top-0 right-8 bottom-0 left-0 pointer-events-none z-20 transition-all duration-300"
            style={{
              background: 'linear-gradient(270deg, color-mix(in srgb, var(--color-bull-lime) 45%, transparent) 0%, color-mix(in srgb, var(--color-bull-lime) 15%, transparent) 70%, transparent 100%)',
              clipPath: 'polygon(100% 50%, 0 0, 0 100%)',
            }}
          />
        )}
      </div>
    </div>
  );
}

function SignupForm() {
  const searchParams = useSearchParams();
  const [isLogin, setIsLogin] = useState(false);

  // Step 1: Personal or School. Step 2 (School only): Student or Admin.
  // Admin is stored as the existing 'teacher' role so approvals and the admin queue keep working.
  const [accountGroup, setAccountGroup] = useState('personal');
  const [schoolRole, setSchoolRole] = useState('student');
  const accountType = accountGroup === 'personal' ? 'personal' : schoolRole;

  const [documentFile, setDocumentFile] = useState(null);
  const [availableClasses, setAvailableClasses] = useState([]);
  const [formData, setFormData] = useState({ name: '', email: '', password: '', schoolCode: '', specificClassId: '' });
  const [status, setStatus] = useState({ loading: false, message: '', success: false });
  const [agreed, setAgreed] = useState(false);
  const [confetti, setConfetti] = useState([]);

  // Robot Interactive States
  const [mood, setMood] = useState('idle');
  const [isTurned, setIsTurned] = useState(false);
  const [speechText, setSpeechText] = useState("Greetings trader. I am Volt, guardian of Bull Run.");
  const [eyePos, setEyePos] = useState({ x: 0, y: 0 });
  const [headTilt, setHeadTilt] = useState({ rx: 0, ry: 0 });
  const [passScore, setPassScore] = useState(0);

  // Forgot Password System States
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [confirmEmailInput, setConfirmEmailInput] = useState('');

  useEffect(() => {
    setIsLogin(searchParams.get('mode') === 'login');
    setIsForgotMode(false);
  }, [searchParams]);

  const say = (text) => setSpeechText(text);

  const chooseGroup = (group) => {
    setAccountGroup(group);

    if (group === 'personal') {
      setFormData((prev) => ({ ...prev, schoolCode: '', specificClassId: '' }));
      setAvailableClasses([]);
      setDocumentFile(null);
      say('Personal track selected. Just you and the market.');
    } else {
      say('School track! Are you a student or an admin?');
    }
  };

  const chooseSchoolRole = (role) => {
    setSchoolRole(role);
    setFormData((prev) => ({ ...prev, specificClassId: '' }));
    if (role !== 'teacher') setDocumentFile(null);
    say(role === 'student' ? 'Student track. Enter your school code.' : 'Admin track. I will need your appointment letter.');
  };

  const followInputLength = (valLength) => {
    const ratio = Math.min(valLength / 22, 1);
    setEyePos({ x: -6 + 12 * ratio, y: 5 });
    setHeadTilt({ rx: -8, ry: -5 + 10 * ratio });
  };

  const handlePasswordInput = (val) => {
    setFormData((prev) => ({ ...prev, password: val }));
    let score = 0;
    if (val.length >= 8) score++;
    if (/[a-z]/.test(val) && /[A-Z]/.test(val)) score++;
    if (/\d/.test(val)) score++;
    if (/[^a-zA-Z0-9]/.test(val)) score++;
    if (val.length > 0 && score === 0) score = 1;
    setPassScore(score);
  };

  const handleSchoolCodeBlur = async (code) => {
    if (!code) return;
    // Class list comes from our server, so the table itself can stay closed to visitors
    let data = null;
    let error = null;
    try {
      const res = await fetch('/api/school-classes?code=' + encodeURIComponent(code.toUpperCase()));
      const json = await res.json();
      if (res.ok) data = json.classes || []; else error = json.error || 'failed';
    } catch (e) { error = e; }

    if (!error && data) {
      setAvailableClasses(data);
      say(`Found ${data.length} classroom tracks for hub ${code.toUpperCase()}!`);
    }
  };

  const initForgotPasswordFlow = () => {
    const rawEmail = formData.email.trim();
    if (!rawEmail || !rawEmail.includes('@')) {
      setStatus({ loading: false, message: 'Please input your email address above first.', success: false });
      say("Type your email address above so I can compute the security mask.");
      return;
    }

    const [username, domain] = rawEmail.split('@');
    if (username.length <= 2) {
      setMaskedEmail(`${username[0]}***@${domain}`);
    } else {
      setMaskedEmail(`${username[0]}${'*'.repeat(username.length - 2)}${username[username.length - 1]}@${domain}`);
    }

    setTargetEmail(rawEmail.toLowerCase());
    setIsForgotMode(true);
    setStatus({ loading: false, message: '', success: false });
    say("Security override initialized. Type your full email to verify.");
  };

  // PASSWORD RESET REQUEST HANDLER (WITH ROBUST ERROR HANDLING & ORIGIN DETECTION)
  const handlePasswordResetRequest = async (e) => {
    e.preventDefault();
    setStatus({ loading: true, message: '', success: false });

    if (confirmEmailInput.trim().toLowerCase() !== targetEmail) {
      setStatus({ loading: false, message: 'The confirmation email handle does not match.', success: false });
      say("Access denied! Email handle mismatch detected.");
      return;
    }

    try {
      // Safely resolve redirect origin across environments
      const redirectOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://bullrun-arena.vercel.app';
      const redirectUrl = `${redirectOrigin}/auth/update-password`;

      const { data, error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: redirectUrl,
      });

      if (error) {
        console.error("Supabase Reset Password Error:", error);
        throw error;
      }

      setStatus({
        loading: false,
        message: 'Security link dispatched! Check your Gmail inbox to reset credentials.',
        success: true
      });
      setMood('success');
      say("Token dispatched! Open your email inbox to proceed.");
      setConfirmEmailInput('');
    } catch (err) {
      console.error("Password Reset Error Details:", err);
      setStatus({
        loading: false,
        message: err.message || 'Dispatch fault encountered. Please check your Supabase Auth configuration.',
        success: false
      });
      say(`Dispatch fault: ${err.message || 'Verification failed.'}`);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ loading: true, message: '', success: false });
    setMood('pressed');

    try {
      if (isLogin) {
        const { data: signedIn, error } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });
        if (error) throw error;

        setMood('success');
        let first = formData.email.split('@')[0];
        try {
          const { data: prof } = await supabase.from('profiles').select('name').eq('id', signedIn.user.id).maybeSingle();
          if (prof && prof.name) first = prof.name.trim().split(/\s+/)[0];
        } catch (e) {}
        say(`Credentials verified! Access granted, ${first}.`);
        setTimeout(() => {
          goToLanding();
        }, 800);
      } else {
        let uploadedUrl = null;

        if (accountType === 'teacher' && documentFile) {
          const fileExt = documentFile.name.split('.').pop();
          const fileName = `${Math.random()}.${fileExt}`;
          const { error: uploadError } = await supabase.storage
            .from('teacher-proofs')
            .upload(fileName, documentFile);

          if (uploadError) throw uploadError;

          const { data: publicUrlData } = supabase.storage
            .from('teacher-proofs')
            .getPublicUrl(fileName);

          uploadedUrl = publicUrlData.publicUrl;
        }

        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formData.name,
            email: formData.email,
            password: formData.password,
            role: accountType,
            schoolCode: accountType === 'personal' ? '' : formData.schoolCode.toUpperCase(),
            specificClassId: accountType === 'student' ? (formData.specificClassId || null) : null,
            documentUrl: uploadedUrl,
            acceptedTerms: agreed
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Fault in submission.');

        const { error: autoLoginError } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        });

        if (autoLoginError) throw autoLoginError;

        setConfetti(makeConfetti());
        setTimeout(() => setConfetti([]), 4500);

        setMood('success');
        say(`Account registered! Initializing ₹50,000 sandbox wallet.`);

        setStatus({
          loading: false,
          message: accountType === 'teacher'
            ? 'Account built! Coordinator approval pending.'
            : accountType === 'student'
            ? 'Success! Awaiting class manager approval to activate portfolio.'
            : 'Account active! Logging you into your sandbox portfolio...',
          success: true
        });

        setTimeout(() => {
          goToLanding();
        }, 1000);
      }
    } catch (err) {
      setStatus({ loading: false, message: err.message, success: false });
      setMood('watching');
      say("Access rejected! Please verify input credentials.");
    }
  };

  const passLabels = ['NOT LOOKING', 'WEAK SIGNAL', 'MODERATE', 'STRONG BULL', 'FORT KNOX'];

  const robot = (
    <div className="relative z-10 flex flex-col items-center select-none">
      {/* SPEECH BUBBLE */}
      <div className="mb-3 px-4 h-11 flex items-center justify-center bg-bull-surface border-2 border-bull-lime/50 text-slate-200 text-xs font-bold rounded-2xl shadow-xl max-w-[300px] text-center relative">
        <span className="line-clamp-2">{speechText}</span>
        <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-bull-lime/50" />
      </div>

      {/* ANTENNA */}
      <div className="flex flex-col items-center">
        <div className={`w-3.5 h-3.5 rounded-full border-2 border-bull-lime/50 transition-colors duration-300 ${mood === 'success' ? 'bg-emerald-500 animate-pulse' : mood === 'excited' ? 'bg-amber-400 animate-ping' : 'bg-bull-lime'}`} />
        <div className="w-1 h-4 bg-bull-lime rounded-full" />
      </div>

      {/* 3D ROBOT HEAD */}
      <div
        className="w-32 h-28 relative transition-transform duration-300 ease-out"
        style={{ transform: `perspective(700px) rotateX(${headTilt.rx}deg) rotateY(${headTilt.ry}deg)` }}
      >
        <div className="absolute top-8 -left-2.5 w-3.5 h-9 bg-bull-raised border-2 border-bull-lime/50 rounded-lg" />
        <div className="absolute top-8 -right-2.5 w-3.5 h-9 bg-bull-raised border-2 border-bull-lime/50 rounded-lg" />

        <div className={`w-full h-full bg-bull-surface border-2 border-bull-lime/50 rounded-[28px] shadow-2xl relative overflow-hidden transition-transform duration-700 ${isTurned ? '[transform:rotateY(180deg)]' : ''}`}>

          <div className={`absolute inset-0 p-3.5 flex flex-col items-center justify-center ${isTurned ? 'hidden' : 'block'}`}>
            <div className="w-full h-full bg-bull-bg border border-bull-line rounded-2xl flex flex-col items-center justify-center gap-2.5 relative overflow-hidden">
              <div className="absolute inset-x-0 h-[2px] bg-bull-lime/30 animate-pulse top-2" />

              <div className="flex gap-6 transition-transform duration-200" style={{ transform: `translate(${eyePos.x}px, ${eyePos.y}px)` }}>
                <div className={`w-4 h-6 rounded-lg transition-all duration-300 ${mood === 'happy' || mood === 'success' ? 'h-3 bg-emerald-400 rounded-t-full border-2 border-emerald-400' : mood === 'pressed' ? 'h-3 bg-bull-lime rounded-b-full' : 'bg-bull-lime shadow-[0_0_10px_var(--color-bull-lime)]'}`} />
                <div className={`w-4 h-6 rounded-lg transition-all duration-300 ${mood === 'happy' || mood === 'success' ? 'h-3 bg-emerald-400 rounded-t-full border-2 border-emerald-400' : mood === 'pressed' ? 'h-3 bg-bull-lime rounded-b-full' : 'bg-bull-lime shadow-[0_0_10px_var(--color-bull-lime)]'}`} />
              </div>

              <div className={`flex justify-between w-full px-4 absolute bottom-4 transition-opacity duration-300 ${mood === 'happy' || mood === 'success' ? 'opacity-100' : 'opacity-0'}`}>
                <div className="w-3 h-1.5 rounded-full bg-emerald-500/80" />
                <div className="w-3 h-1.5 rounded-full bg-emerald-500/80" />
              </div>

              <div className={`transition-all duration-300 ${mood === 'watching' ? 'w-2 h-2 rounded-full bg-bull-lime' : mood === 'happy' || mood === 'success' ? 'w-6 h-2 bg-emerald-400 rounded-b-full' : 'w-4 h-1 bg-bull-lime rounded-full'}`} />
            </div>
          </div>

          <div className={`absolute inset-0 p-3 bg-bull-bg flex flex-col items-center justify-center gap-2 text-center ${isTurned ? 'block [transform:rotateY(180deg)]' : 'hidden'}`}>
            <div className="flex gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-bull-lime animate-ping" />
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            </div>
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((lvl) => (
                <div key={lvl} className={`w-3.5 h-4 rounded-sm transition-colors duration-200 ${passScore >= lvl ? (passScore === 4 ? 'bg-emerald-500' : passScore >= 2 ? 'bg-amber-400' : 'bg-rose-600') : 'bg-bull-line'}`} />
              ))}
            </div>
            <p className="text-xs font-mono font-black text-slate-300 uppercase tracking-widest">{passLabels[passScore]}</p>
          </div>

        </div>
      </div>
    </div>
  );

  return (
    <FitScreen>
      <Confetti pieces={confetti} />
      <div className="relative font-sans w-full max-w-5xl mx-auto px-6 grid lg:grid-cols-[minmax(0,1fr)_28rem] gap-12 items-center">

        {/* LEFT: HERO + ROBOT (desktop only) */}
        <div className="hidden lg:flex flex-col items-center justify-center gap-5 min-w-0">
          <Hero isLogin={isLogin} />
          
        </div>

        {/* RIGHT: FORM CARD */}
        <div className="w-full max-w-md mx-auto">
          <div className="flex justify-center -mb-5 relative z-30 [zoom:0.65] lg:[zoom:1]">{robot}</div>
          <div className="lg:hidden text-center mb-3">
            <h2 className="text-2xl font-black text-white">
              {isLogin ? <>Markets are open. <span className="bx-text">Get back in.</span></> : <>Trade like a pro. <span className="bx-text">Risk ₹0.</span></>}
            </h2>
          </div>

          <div className="w-full bg-bull-surface border-2 border-bull-line rounded-3xl p-6 shadow-2xl space-y-4 relative z-20 bx-ring">
            <div className="absolute -top-4 left-10 w-10 h-6 bg-bull-raised border-2 border-bull-lime/50 rounded-xl z-30" />
            <div className="absolute -top-4 right-10 w-10 h-6 bg-bull-raised border-2 border-bull-lime/50 rounded-xl z-30" />

            {isLogin && isForgotMode ? (
              /* FORGOT PASSWORD FLOW */
              <div className="space-y-5">
                <div className="text-center space-y-1">
                  <h1 className="font-black text-2xl text-white">Security Reset Matrix</h1>
                  <p className="text-xs text-slate-400">Confirm identity for target payload: <span className="text-bull-lime font-mono font-bold">{maskedEmail}</span></p>
                </div>

                <form onSubmit={handlePasswordResetRequest} className="space-y-4">
                  <div>
                    <label className="block text-xs font-black uppercase text-slate-400 tracking-wider mb-1 font-mono">Verify Full Email Handle</label>
                    <input
                      type="email"
                      required
                      value={confirmEmailInput}
                      className="w-full px-4 py-2.5 bg-bull-raised border border-bull-line text-white rounded-xl text-sm font-mono focus:outline-none focus:border-bull-lime"
                      placeholder="Type your email exactly to unlock"
                      onChange={(e) => setConfirmEmailInput(e.target.value)}
                      onFocus={() => { setIsTurned(false); setMood('watching'); say("Verification input detected. Be precise."); }}
                    />
                  </div>

                  {status.message && (
                    <p className={`text-xs font-bold p-3 rounded-xl border ${status.success ? 'bg-emerald-950/40 border-emerald-900/40 text-emerald-400' : 'bg-rose-950/40 border-rose-900/40 text-rose-400'}`}>
                      {status.message}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => { setIsForgotMode(false); setStatus({ message: '', success: false, loading: false }); say("Returned to main terminal login."); }}
                      className="w-1/3 py-3 bg-bull-raised border border-bull-line hover:bg-bull-line text-slate-300 font-bold rounded-xl text-xs transition-all cursor-pointer font-mono"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={status.loading || !confirmEmailInput}
                      className="w-2/3 py-3 bg-bull-lime hover:bg-bull-lime-light text-bull-ink font-black rounded-xl text-xs uppercase tracking-wider transition-all disabled:opacity-50 shadow-md cursor-pointer font-mono"
                    >
                      {status.loading ? 'Dispatching...' : 'Dispatch Token Link'}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* LOGIN / SIGNUP FORM */
              <>
                <div className="text-center space-y-0.5">
                  <h1 className="font-black text-xl text-white">{isLogin ? 'Welcome Back' : 'Create Your Wallet'}</h1>
                  <p className="text-xs text-slate-400">{isLogin ? 'Access your trading workspace.' : 'Initialize your ₹50,000 sandbox portfolio.'}</p>
                </div>

                {!isLogin && (
                  <div className="space-y-2 font-mono">
                    {/* STEP 1: PERSONAL OR SCHOOL */}
                    <div className="grid grid-cols-2 gap-1 bg-bull-raised p-1 border border-bull-line rounded-xl">
                      {[
                        { key: 'personal', label: '👤 Personal' },
                        { key: 'school', label: '🏫 School' },
                      ].map((option) => (
                        <button
                          key={option.key}
                          type="button"
                          onClick={() => chooseGroup(option.key)}
                          className={`py-2 text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${accountGroup === option.key ? 'bg-bull-lime text-bull-ink shadow-md' : 'text-slate-400 hover:text-white'}`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>

                    {/* STEP 2: STUDENT OR ADMIN (SCHOOL ONLY) */}
                    {accountGroup === 'school' && (
                      <div className="grid grid-cols-2 gap-1 bg-bull-raised p-1 border border-bull-line rounded-xl animate-fadeInFast">
                        {[
                          { key: 'student', label: '🎓 Student' },
                          { key: 'teacher', label: '🛡️ Admin' },
                        ].map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            onClick={() => chooseSchoolRole(option.key)}
                            className={`py-1.5 text-xs font-black uppercase tracking-wider rounded-lg transition-all cursor-pointer ${schoolRole === option.key ? 'bg-bull-raised text-white border border-bull-lime/50' : 'text-slate-400 hover:text-white border border-transparent'}`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                  {!isLogin && (
                    <div>
                      <label className="block text-xs font-black uppercase text-slate-400 tracking-wider mb-1 font-mono">Full Name</label>
                      <input
                        type="text"
                        required
                        className="w-full px-4 py-2.5 bg-bull-raised border border-bull-line text-white rounded-xl text-sm focus:outline-none focus:border-bull-lime"
                        placeholder="Alex Mercer"
                        onChange={(e) => {
                          setFormData({ ...formData, name: e.target.value });
                          followInputLength(e.target.value.length);
                        }}
                        onFocus={() => { setIsTurned(false); setMood('watching'); say("A visitor! State your official trader name."); }}
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-black uppercase text-slate-400 tracking-wider mb-1 font-mono">Email Address</label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      className="w-full px-4 py-2.5 bg-bull-raised border border-bull-line text-white rounded-xl text-sm focus:outline-none focus:border-bull-lime font-mono"
                      placeholder="alex@campus.edu"
                      onChange={(e) => {
                        setFormData({ ...formData, email: e.target.value });
                        followInputLength(e.target.value.length);
                      }}
                      onFocus={() => { setIsTurned(false); setMood('watching'); say("Type your email address. I don't send spam!"); }}
                    />
                  </div>

                  {!isLogin && accountGroup === 'school' && (
                    <div className="animate-fadeInFast">
                      <label className="block text-xs font-black uppercase text-bull-lime tracking-wider mb-1 font-mono">Master School Hub Code</label>
                      <input type="text" required className="w-full px-4 py-2.5 bg-bull-raised border border-bull-line text-white rounded-xl text-sm font-mono uppercase focus:outline-none focus:border-bull-lime" placeholder="E.G. DPS-MUMBAI"
                        onChange={(e) => setFormData({ ...formData, schoolCode: e.target.value })}
                        onBlur={(e) => handleSchoolCodeBlur(e.target.value)}
                        onFocus={() => { setIsTurned(false); setMood('watching'); say("Enter your institutional school code."); }}
                      />
                    </div>
                  )}

                  {false && (
                    <div className="animate-fadeInFast">
                      <label className="block text-xs font-black uppercase text-emerald-400 tracking-wider mb-1 font-mono">Select Your Classroom</label>
                      <select required className="w-full px-4 py-2.5 bg-bull-raised border border-bull-line text-white rounded-xl text-sm focus:outline-none focus:border-bull-lime" onChange={(e) => setFormData({ ...formData, specificClassId: e.target.value })}>
                        <option value="">-- Choose Class --</option>
                        {availableClasses.map((c) => (
                          <option key={c.id} value={c.id} className="bg-bull-surface text-white">{c.class_name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!isLogin && accountType === 'teacher' && (
                    <div className="animate-fadeInFast">
                      <label className="block text-xs font-black uppercase text-amber-400 tracking-wider mb-1 font-mono">Upload Appointment Letter Proof (PDF/Image)</label>
                      <input type="file" required accept="image/*,application/pdf" className="w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-bull-raised file:text-amber-400" onChange={(e) => setDocumentFile(e.target.files[0])} />
                    </div>
                  )}

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-xs font-black uppercase text-slate-400 tracking-wider font-mono">Security Password</label>
                      {isLogin && (
                        <button
                          type="button"
                          onClick={initForgotPasswordFlow}
                          className="text-xs font-bold text-bull-lime hover:underline focus:outline-none font-mono cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      )}
                    </div>

                    <PasswordBeamInput
                      value={formData.password}
                      onChange={(e) => handlePasswordInput(e.target.value)}
                      onFocus={() => { setIsTurned(true); setMood('watching'); say("A secret key? Turning around so I don't peek!"); }}
                      onBlur={() => setIsTurned(false)}
                      required={!isForgotMode}
                      minLength={6}
                    />
                  </div>

                  {status.message && (
                    <p className={`text-xs font-bold p-2.5 rounded-xl border ${status.success ? 'bg-emerald-950/40 border-emerald-900/40 text-emerald-400' : 'bg-rose-950/40 border-rose-900/40 text-rose-400'}`}>
                      {status.message}
                    </p>
                  )}

                  {!isLogin && (
                    <label className="flex items-start gap-2.5 text-[12px] sm:text-xs text-slate-300 leading-snug cursor-pointer font-sans">
                      <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-lime-400" />
                      <span>
                        I agree to the <a href="/terms" target="_blank" rel="noopener noreferrer" className="text-bull-lime font-bold hover:underline">Terms</a> and the <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-bull-lime font-bold hover:underline">Privacy Policy</a>. If I am under 18, my parent or guardian knows I am using Bull Run and is happy for me to use it.
                      </span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={status.loading || (!isLogin && !agreed)}
                    onMouseEnter={() => { setMood('excited'); say("Ready to initialize execution?"); }}
                    onMouseLeave={() => setMood('idle')}
                    className="w-full py-3 bg-bull-lime hover:bg-bull-lime-light text-bull-ink font-black rounded-xl text-sm transition-all disabled:opacity-50 shadow-md uppercase tracking-wider cursor-pointer font-mono btn-shine"
                  >
                    {status.loading ? 'Syncing Workspace...' : isLogin ? 'Sign In' : 'Claim My ₹50,000 🚀'}
                  </button>
                </form>

                <div className="text-center text-xs text-slate-400 pt-2 border-t border-bull-line">
                  {isLogin ? (
                    <>Don&apos;t have an account? <button onClick={() => { window.history.replaceState(null, '', '/signup'); setIsLogin(false); say("Switched to signup mode."); }} className="text-bull-lime font-bold hover:underline cursor-pointer">Register here</button></>
                  ) : (
                    <>Already have an account? <button onClick={() => { window.history.replaceState(null, '', '/signup?mode=login'); setIsLogin(true); say("Switched to login terminal."); }} className="text-bull-lime font-bold hover:underline cursor-pointer">Login here</button></>
                  )}
                </div>
              </>
            )}

          </div>
        </div>
      </div>
    </FitScreen>
  );
}

export default function Signup() {
  return (
    <main className="relative min-h-[100dvh] lg:h-[100dvh] overflow-x-hidden lg:overflow-hidden bg-bull-bg text-slate-100 antialiased">
      <Navbar />
      <ResumeSession />
      <BackgroundFX />
      <section className="relative z-10 lg:h-full pt-[88px] lg:pt-[72px] pb-10 lg:pb-3">
        <Suspense fallback={<div className="w-full text-center py-12 text-xs font-bold text-slate-500 font-mono">Loading Terminal...</div>}>
          <SignupForm />
        </Suspense>
      </section>
    </main>
  );
}
