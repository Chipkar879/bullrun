'use client';

import { useState } from 'react';

const CSS = [
  '.br-splash{display:none}',
  '@media (display-mode:standalone){.br-splash{display:flex;animation:brOut .35s ease 1.5s forwards}}',
  'html[data-nosplash] .br-splash{display:none}',
  '.br-splash path{stroke-dasharray:1;stroke-dashoffset:1;animation:brDraw .9s ease-out forwards}',
  '.br-splash circle,.br-splash p{opacity:0;animation:brIn .4s ease .8s forwards}',
  '@keyframes brDraw{to{stroke-dashoffset:0}}',
  '@keyframes brIn{to{opacity:1}}',
  '@keyframes brOut{to{opacity:0;visibility:hidden}}',
  '@media (prefers-reduced-motion:reduce){.br-splash path{animation:none;stroke-dashoffset:0}.br-splash circle,.br-splash p{animation:none;opacity:1}}',
].join('');

// Runs before the page is drawn: the splash plays once per app launch, not on every page load
const ONCE = "try{if(sessionStorage.getItem('br-splash'))document.documentElement.setAttribute('data-nosplash','');sessionStorage.setItem('br-splash','1')}catch(e){}";

export default function AppSplash() {
  const [skipped, setSkipped] = useState(false);
  if (skipped) return null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <script dangerouslySetInnerHTML={{ __html: ONCE }} />
      <div className="br-splash fixed inset-0 z-[100] flex-col items-center justify-center gap-4" style={{ background: '#0A1226' }} onClick={() => setSkipped(true)} aria-hidden="true">
        <svg viewBox="0 0 120 120" width="140" height="140">
          <path pathLength="1" d="M60.2 59.0 L60.5 59.0 L60.9 59.0 L61.2 59.1 L61.6 59.1 L61.9 59.3 L62.3 59.5 L62.6 59.7 L62.9 59.9 L63.2 60.2 L63.4 60.6 L63.6 60.9 L63.8 61.3 L63.9 61.7 L64.0 62.2 L64.1 62.6 L64.1 63.1 L64.0 63.5 L63.9 64.0 L63.7 64.5 L63.5 64.9 L63.2 65.4 L62.9 65.8 L62.5 66.2 L62.1 66.5 L61.6 66.8 L61.1 67.1 L60.5 67.3 L60.0 67.4 L59.4 67.5 L58.7 67.5 L58.1 67.5 L57.4 67.3 L56.8 67.1 L56.2 66.8 L55.6 66.5 L55.0 66.1 L54.5 65.6 L54.0 65.0 L53.6 64.4 L53.2 63.7 L52.9 63.0 L52.7 62.2 L52.6 61.4 L52.5 60.5 L52.6 59.7 L52.7 58.8 L53.0 57.9 L53.3 57.1 L53.8 56.3 L54.3 55.5 L55.0 54.7 L55.7 54.1 L56.5 53.5 L57.4 53.0 L58.4 52.5 L59.5 52.2 L60.5 52.0 L61.7 51.9 L62.8 51.9 L64.0 52.1 L65.2 52.4 L66.3 52.8 L67.4 53.4 L68.5 54.1 L69.5 54.9 L70.5 55.9 L71.3 57.0 L72.1 58.2 L72.7 59.5 L73.1 60.9 L73.5 62.3 L73.6 63.8 L73.6 65.4 L73.5 67.0 L73.1 68.5 L72.6 70.1 L71.9 71.6 L71.0 73.1 L69.9 74.5 L68.6 75.8 L67.2 77.0 L65.6 78.0 L63.9 78.9 L62.1 79.6 L60.2 80.1 L58.1 80.4 L56.0 80.5 L53.9 80.3 L51.8 79.9 L49.6 79.3 L47.5 78.4 L45.5 77.2 L43.6 75.8 L41.8 74.2 L40.1 72.3 L38.7 70.3 L37.4 68.0 L36.4 65.6 L35.7 63.0 L35.2 60.3 L35.0 57.5 L35.1 54.6 L35.6 51.7 L36.4 48.8 L37.5 45.9 L38.9 43.2 L40.7 40.5 L42.8 38.0 L45.3 35.7 L48.0 33.7 L51.0 31.9 L54.2 30.4 L57.7 29.3 L61.3 28.6 L65.1 28.2 L68.9 28.2 L72.8 28.7 L76.8 29.7 L80.6 31.0 L84.4 32.9" fill="none" stroke="#B7F34A" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="84.4" cy="32.9" r="7" fill="#19C6B4" />
        </svg>
        <p style={{ color: '#fff', fontWeight: 900, fontSize: 28 }}>Bull Run</p>
      </div>
    </>
  );
}
