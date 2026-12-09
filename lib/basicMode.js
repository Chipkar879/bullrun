'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { SUPER_ADMIN_EMAIL } from '@/lib/admin';

// Reads the admin switch (app_settings key basic_mode). Cached for 30 seconds.
// If it cannot be read, the site behaves normally. Your own account always sees the full site.
let cache = { at: 0, on: null, pending: null };

async function readBasicMode() {
  const now = Date.now();
  if (cache.on !== null && now - cache.at < 30000) return cache.on;
  if (cache.pending) return cache.pending;
  cache.pending = (async () => {
    let on = false;
    try {
      const { data } = await supabase.from('app_settings').select('value').eq('key', 'basic_mode').maybeSingle();
      on = !!data && data.value === 'true';
    } catch (e) {
      on = false;
    }
    cache = { at: Date.now(), on, pending: null };
    return on;
  })();
  return cache.pending;
}

export function useBasicMode() {
  const [on, setOn] = useState(cache.on === true);
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let alive = true;
    const run = async () => {
      const v = await readBasicMode();
      let isAdmin = false;
      try {
        const { data } = await supabase.auth.getSession();
        isAdmin = !!(data && data.session && data.session.user && data.session.user.email === SUPER_ADMIN_EMAIL);
      } catch (e) { /* ignore */ }
      if (alive) { setOn(v); setAdmin(isAdmin); }
    };
    run();
    const t = setInterval(run, 30000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return on && !admin;
}
