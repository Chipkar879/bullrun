'use client';

import { useEffect } from 'react';
import ThemeCustomizer from '@/components/ThemeCustomizer';
import { useBasicMode } from '@/lib/basicMode';

// In basic mode there is no theme or font editor, and everyone gets the default look.
export default function ThemeGate() {
  const basic = useBasicMode();
  useEffect(() => {
    const t = window.BullRunTheme;
    if (!t) return;
    if (basic) {
      const f = document.getElementById('bullrun-font-style');
      if (f) f.remove();
      t.apply(t.DEFAULTS);
    } else {
      t.apply(t.load() || t.DEFAULTS);
    }
  }, [basic]);
  if (basic) return null;
  return <ThemeCustomizer />;
}
