'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

// True while the admin "Basic mode" switch is on. Add ?full=1 to the address to see the full layout.
// If the setting cannot be read, the full layout is shown.
let cache = { at: 0, value: false };

export default function useBasicLayout() {
  const [basic, setBasic] = useState(cache.value);

  useEffect(() => {
    let off = false;
    if (new URLSearchParams(window.location.search).get('full') === '1') {
      setBasic(false);
      return undefined;
    }
    const run = async () => {
      if (Date.now() - cache.at < 30000) {
        if (!off) setBasic(cache.value);
        return;
      }
      try {
        const { data, error } = await supabase.from('app_settings').select('value').eq('key', 'basic_mode').maybeSingle();
        if (error) return;
        cache = { at: Date.now(), value: String(data?.value) === 'true' };
        if (!off) setBasic(cache.value);
      } catch (e) {}
    };
    run();
    const timer = setInterval(run, 30000);
    return () => { off = true; clearInterval(timer); };
  }, []);

  return basic;
}
