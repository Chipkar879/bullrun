'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { goToLanding } from '@/lib/landing';

// If the sign-in page opens while the user is still signed in, renew the session and send them on.
export default function ResumeSession() {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') !== 'login') return;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        // Try only once every 30 seconds, so a rejected session can never loop
        if (Date.now() - Number(sessionStorage.getItem('br-resume') || 0) < 30000) return;
        setBusy(true);
        const { data, error } = await supabase.auth.refreshSession();
        if (error || !data.session) { setBusy(false); return; }
        sessionStorage.setItem('br-resume', String(Date.now()));
        const next = params.get('next');
        if (next) {
          const url = new URL(next, window.location.origin);
          if (url.origin === window.location.origin && url.pathname !== '/signup') {
            window.location.replace(url.pathname);
            return;
          }
        }
        await goToLanding();
      } catch (e) {
        setBusy(false);
      }
    })();
  }, []);

  if (!busy) return null;
  return (
    <div role="status" className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-4 bg-bull-bg">
      <div className="h-12 w-12 rounded-full border-4 border-bull-lime/20 border-t-bull-lime animate-spin" />
      <p className="text-base font-black text-white">Welcome back! Opening Bull Run...</p>
    </div>
  );
}
