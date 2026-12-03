'use client';

import { useEffect, useState } from 'react';

const STEPS = [
  ['android', 'Android (Chrome)', 'Tap the three dots menu at the top right, then "Add to Home screen" or "Install app".'],
  ['ios', 'iPhone / iPad (Safari)', 'Tap the Share icon (square with an arrow pointing up), scroll down and tap "Add to Home Screen".'],
  ['desktop', 'Computer (Chrome / Edge)', 'Click the Install icon on the right of the address bar. In Chrome you can also use Menu, then "Cast, save, and share", then "Install page as app".'],
];

export default function InstallApp({ className = '' }) {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [device, setDevice] = useState('desktop');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    setDevice(ios ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop');
    setInstalled(window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
    const ready = () => setPrompt(window.__brInstall || null);
    const done = () => { window.__brInstall = null; setPrompt(null); setInstalled(true); };
    ready();
    window.addEventListener('br-install', ready);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('br-install', ready);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  const install = async () => {
    if (!prompt) return;
    prompt.prompt();
    await prompt.userChoice;
    window.__brInstall = null;
    setPrompt(null);
  };

  const steps = showAll ? STEPS : STEPS.filter(([key]) => key === device);

  return (
    <section className={className + ' p-6 space-y-4'}>
      <div className="flex items-center gap-3">
        <img src="/icon-192.png" alt="" width="48" height="48" className="rounded-xl" />
        <div className="min-w-0">
          <h2 className="text-lg font-black text-white">Install the Bull Run app</h2>
          <p className="text-sm text-slate-400">Home screen icon, full screen and quick access. No coding needed.</p>
        </div>
      </div>
      {installed ? (
        <p className="text-sm font-bold text-bull-lime">You are using the installed app.</p>
      ) : (
        <>
          {prompt && (
            <button type="button" onClick={install} className="w-full sm:w-auto px-6 py-3 rounded-xl bg-bull-lime text-bull-ink text-sm font-black cursor-pointer">
              Install app
            </button>
          )}
          <ul className="space-y-2">
            {steps.map(([key, title, text]) => (
              <li key={key} className="rounded-xl border border-bull-line bg-bull-raised p-3">
                <p className="text-sm font-bold text-white">{title}</p>
                <p className="text-sm text-slate-300">{text}</p>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="text-sm font-bold text-bull-lime underline cursor-pointer">
            {showAll ? 'Show only my device' : 'Using another device?'}
          </button>
        </>
      )}
    </section>
  );
}
