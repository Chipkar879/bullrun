'use client';

import { useId } from 'react';

export function rankTier(rank) {
  const r = String(rank || '').toLowerCase();
  const n = parseInt((r.match(/\d+/) || [0])[0], 10);
  if (r.includes('radiant')) return 4;
  if (r.includes('immortal')) return 3;
  if (r.includes('ascendant')) return n >= 2 ? 2 : 1;
  if (r.includes('diamond')) return n >= 2 ? 1 : 0;
  return 0;
}

const rad = (d) => (d * Math.PI) / 180;
const P = (deg, r) => (50 + r * Math.sin(rad(deg))).toFixed(2) + ',' + (50 - r * Math.cos(rad(deg))).toFixed(2);
const XY = (deg, r) => [50 + r * Math.sin(rad(deg)), 50 - r * Math.cos(rad(deg))];
const STAR = 'M0,-4 L1,-1 L4,0 L1,1 L0,4 L-1,1 L-4,0 L-1,-1 Z';

/* ---------- tiers 1 and 2 (unchanged) ---------- */
const T = {
  1: { ring: ['#f0f9ff', '#7dd3fc', '#0369a1'], leaf: ['#ffffff', '#94a3b8'], gem: '#22d3ee', glow: '#38bdf8', leaves: 3 },
  2: { ring: ['#d1fae5', '#34d399', '#047857'], leaf: ['#fef9c3', '#10b981'], gem: '#34d399', glow: '#10b981', leaves: 4 },
};

function Basic({ tier, rank, size, uid, children }) {
  const c = T[tier];
  const leaves = [];
  [-1, 1].forEach((side) => {
    for (let i = 0; i < c.leaves; i++) {
      const t = 14 + i * (64 / c.leaves);
      const R = 39;
      const x = 50 + side * R * Math.sin(rad(t));
      const y = 50 + R * Math.cos(rad(t));
      const rx = 7 + tier * 1.6 - i * 0.5;
      const ry = 2.6 + tier * 0.45;
      const ang = -side * (t - 10);
      leaves.push(<ellipse key={side + '-' + i} cx={x} cy={y} rx={rx} ry={ry} fill={'url(#lf' + uid + ')'} stroke={c.leaf[1]} strokeWidth="0.6" transform={'rotate(' + ang + ' ' + x + ' ' + y + ')'} />);
    }
  });
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={rank}>
      <svg viewBox="-6 -6 112 112" width={size} height={size} className="absolute inset-0 pointer-events-none" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id={'rg' + uid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={c.ring[0]} /><stop offset="0.5" stopColor={c.ring[1]} /><stop offset="1" stopColor={c.ring[2]} />
          </linearGradient>
          <linearGradient id={'lf' + uid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={c.leaf[0]} /><stop offset="1" stopColor={c.leaf[1]} />
          </linearGradient>
          <radialGradient id={'gl' + uid}>
            <stop offset="0.6" stopColor={c.glow} stopOpacity="0" /><stop offset="1" stopColor={c.glow} stopOpacity="0.55" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill={'url(#gl' + uid + ')'} />
        {leaves}
        <circle cx="50" cy="50" r="36" fill="none" stroke={'url(#rg' + uid + ')'} strokeWidth="5.5" />
        <circle cx="50" cy="50" r="33" fill="none" stroke={c.ring[2]} strokeWidth="0.6" opacity="0.5" />
        <circle cx="50" cy="87" r={3.4 + tier * 0.7} fill={c.gem} stroke={c.ring[2]} strokeWidth="0.8" />
      </svg>
      <div className="absolute rounded-full overflow-hidden flex items-center justify-center" style={{ width: size * 0.6, height: size * 0.6, left: size * 0.2, top: size * 0.2 }}>
        {children}
      </div>
    </div>
  );
}

/* ---------- tiers 3 (Immortal) and 4 (Radiant): the crazy ones ---------- */
const E = {
  3: { ring: ['#fecdd3', '#f43f5e', '#fde68a', '#be123c'], wing: ['#fde68a', '#be123c'], back: ['#fca5a5', '#7f1d1d'], gem: '#ff2e63', hi: '#ffd1dc', glow: '#f43f5e', aura: '#ff3b30', dash: '#fbbf24', orb: '#fb923c', edge: '#7f1d1d' },
  4: { ring: ['#ffffff', '#fde047', '#f472b6', '#22d3ee'], wing: ['#ffffff', '#fbbf24'], back: ['#fef3c7', '#f59e0b'], gem: '#e0f7ff', hi: '#ffffff', glow: '#fbbf24', aura: '#fde047', dash: '#ffffff', orb: '#fff7ad', edge: '#b45309' },
};

function wingSet({ n, R, rx0, ry, spread, fill, stroke, op, tag }) {
  const out = [];
  [-1, 1].forEach((side) => {
    for (let i = 0; i < n; i++) {
      const t = 10 + i * (spread / n);
      const x = 50 + side * R * Math.sin(rad(t));
      const y = 50 + R * Math.cos(rad(t));
      const rx = rx0 - i * 0.55;
      const ang = -side * (t - 8);
      out.push(<ellipse key={tag + side + i} cx={x} cy={y} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth="0.6" opacity={op} transform={'rotate(' + ang + ' ' + x + ' ' + y + ')'} />);
    }
  });
  return out;
}

function Epic({ tier, rank, size, uid, children }) {
  const c = E[tier];
  const T4 = tier === 4;
  const u = (n) => 'url(#' + n + uid + ')';

  const rays = T4
    ? Array.from({ length: 20 }, (_, i) => {
        const a = i * 18;
        const len = i % 2 ? 9 : 17;
        return <polygon key={i} points={P(a - 4.5, 41) + ' ' + P(a, 41 + len) + ' ' + P(a + 4.5, 41)} fill={i % 2 ? '#fff7ad' : '#fde047'} opacity="0.85" />;
      })
    : null;

  const fl = (h) => 'M44,16 Q41,' + (15 - h * 0.45) + ' 50,' + (15 - h) + ' Q59,' + (15 - h * 0.45) + ' 56,16 Z';
  const flames = !T4
    ? [45, 75, 105, 135, 165, 195, 225, 255, 285, 315].map((a, i) => {
        const h1 = 13 + (i % 3) * 3;
        const h2 = 21 - (i % 4);
        return (
          <g key={i} transform={'rotate(' + a + ' 50 50)'}>
            <path d={fl(h1)} fill={i % 2 ? '#fbbf24' : '#f43f5e'} opacity="0.92">
              <animate attributeName="d" values={fl(h1) + ';' + fl(h2) + ';' + fl(h1)} dur={(0.8 + (i % 4) * 0.22) + 's'} begin={(i * 0.13) + 's'} repeatCount="indefinite" />
            </path>
            <path d={fl(h1 * 0.55)} fill="#fff7ad" opacity="0.85">
              <animate attributeName="d" values={fl(h1 * 0.55) + ';' + fl(h2 * 0.55) + ';' + fl(h1 * 0.55)} dur={(0.8 + (i % 4) * 0.22) + 's'} begin={(i * 0.13) + 's'} repeatCount="indefinite" />
            </path>
          </g>
        );
      })
    : null;

  const backWings = wingSet({ n: T4 ? 9 : 7, R: 45, rx0: T4 ? 14 : 12, ry: T4 ? 3.8 : 3.4, spread: T4 ? 118 : 100, fill: u('wb'), stroke: c.edge, op: 0.6, tag: 'b' });
  const frontWings = wingSet({ n: T4 ? 8 : 6, R: 39, rx0: T4 ? 12 : 10.5, ry: T4 ? 3.2 : 2.9, spread: T4 ? 104 : 88, fill: u('wf'), stroke: c.edge, op: 1, tag: 'f' });

  const spikes = (T4 ? [[-60, 5], [-40, 8], [-20, 12], [0, 18], [20, 12], [40, 8], [60, 5]] : [[-40, 7], [-20, 11], [0, 18], [20, 11], [40, 7]]).map(([a, h], i) => {
    const [tx, ty] = XY(a, 35 + h);
    return (
      <g key={i}>
        <polygon points={P(a - 7, 34) + ' ' + P(a, 35 + h) + ' ' + P(a + 7, 34)} fill={u('rg')} stroke={c.edge} strokeWidth="0.6" />
        <circle cx={tx} cy={ty} r={T4 ? 1.9 : 1.7} fill={T4 ? '#ffffff' : '#ff2e63'} stroke={c.edge} strokeWidth="0.4">
          <animate attributeName="opacity" values="1;0.35;1" dur="1.4s" begin={(i * 0.2) + 's'} repeatCount="indefinite" />
        </circle>
      </g>
    );
  });

  const sparkPts = T4
    ? [[6, 12, 0], [94, 14, 0.5], [2, 52, 1.0], [98, 56, 1.5], [10, 92, 0.3], [92, 94, 0.9], [50, -9, 1.2], [50, 109, 1.8]]
    : [[8, 18, 0], [92, 22, 0.8], [12, 90, 1.6], [90, 88, 2.2]];

  const sparkles = sparkPts.map(([x, y, d], i) => (
    <g key={i} transform={'translate(' + x + ' ' + y + ')'}>
      <path d={STAR} fill={c.orb}>
        <animateTransform attributeName="transform" type="scale" values="0;1.7;0" dur="2.2s" begin={d + 's'} repeatCount="indefinite" />
        <animate attributeName="opacity" values="0;1;0" dur="2.2s" begin={d + 's'} repeatCount="indefinite" />
      </path>
    </g>
  ));

  const orbit = (T4 ? [0, 120, 240] : [0, 72, 144, 216, 288]).map((a, i) => {
    const [x, y] = XY(a, T4 ? 50 : 47);
    return T4 ? (
      <path key={i} d={STAR} fill="#ffffff" transform={'translate(' + x + ' ' + y + ') scale(1.1)'} />
    ) : (
      <circle key={i} cx={x} cy={y} r="1.9" fill={c.orb}>
        <animate attributeName="opacity" values="1;0.2;1" dur="0.9s" begin={(i * 0.18) + 's'} repeatCount="indefinite" />
      </circle>
    );
  });

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={rank}>
      <svg
        viewBox="-15 -15 130 130"
        width={size * 1.3}
        height={size * 1.3}
        className="absolute pointer-events-none"
        style={{ overflow: 'visible', left: -size * 0.15, top: -size * 0.15, filter: 'drop-shadow(0 0 ' + (T4 ? 7 : 6) + 'px ' + c.glow + ')' }}
      >
        <defs>
          <linearGradient id={'rg' + uid} gradientUnits="userSpaceOnUse" x1="10" y1="50" x2="90" y2="50">
            <stop offset="0" stopColor={c.ring[0]} />
            <stop offset="0.25" stopColor={c.ring[1]} />
            <stop offset="0.5" stopColor={c.ring[2]} />
            <stop offset="0.75" stopColor={c.ring[3]} />
            <stop offset="1" stopColor={c.ring[0]} />
            <animateTransform attributeName="gradientTransform" type="rotate" from="0 50 50" to="360 50 50" dur={T4 ? '3.5s' : '5s'} repeatCount="indefinite" />
          </linearGradient>
          <linearGradient id={'wf' + uid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={c.wing[0]} /><stop offset="1" stopColor={c.wing[1]} />
          </linearGradient>
          <linearGradient id={'wb' + uid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={c.back[0]} /><stop offset="1" stopColor={c.back[1]} />
          </linearGradient>
          <radialGradient id={'au' + uid}>
            <stop offset="0.45" stopColor={c.aura} stopOpacity="0" />
            <stop offset="0.8" stopColor={c.aura} stopOpacity="0.45" />
            <stop offset="1" stopColor={c.aura} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={'gm' + uid}>
            <stop offset="0" stopColor={c.hi} /><stop offset="1" stopColor={c.gem} />
          </radialGradient>
        </defs>

        {/* aura */}
        <circle cx="50" cy="50" r="56" fill={u('au')}>
          <animate attributeName="r" values="52;58;52" dur="2s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.6;1;0.6" dur="2s" repeatCount="indefinite" />
        </circle>

        {/* sun rays (Radiant) spinning */}
        {T4 && (
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="22s" repeatCount="indefinite" />
            {rays}
          </g>
        )}

        {/* flames (Immortal) */}
        {flames}

        {/* wings, back layer then front layer */}
        {backWings}
        {frontWings}

        {/* spinning dashed rings */}
        <g>
          <animateTransform attributeName="transform" type="rotate" from="360 50 50" to="0 50 50" dur="9s" repeatCount="indefinite" />
          <circle cx="50" cy="50" r="44" fill="none" stroke={c.dash} strokeWidth="1.6" strokeDasharray="10 14" strokeLinecap="round" opacity="0.95" />
        </g>
        {T4 && (
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="5s" repeatCount="indefinite" />
            <circle cx="50" cy="50" r="41" fill="none" stroke="#f472b6" strokeWidth="1.2" strokeDasharray="4 9" strokeLinecap="round" opacity="0.9" />
          </g>
        )}

        {/* crown */}
        {spikes}

        {/* main ring */}
        <circle cx="50" cy="50" r="36" fill="none" stroke={u('rg')} strokeWidth="6" />
        <circle cx="50" cy="50" r="39.6" fill="none" stroke={c.edge} strokeWidth="0.7" opacity="0.6" />
        <circle cx="50" cy="50" r="32.6" fill="none" stroke={c.edge} strokeWidth="0.7" opacity="0.6" />
        <circle cx="50" cy="50" r="33.8" fill="none" stroke="#ffffff" strokeWidth="0.8" opacity="0.5">
          <animate attributeName="opacity" values="0.15;0.7;0.15" dur="1.8s" repeatCount="indefinite" />
        </circle>

        {/* gems */}
        <polygon points="50,6 56.5,14 50,23 43.5,14" fill={u('gm')} stroke={c.edge} strokeWidth="0.7">
          <animate attributeName="opacity" values="1;0.65;1" dur="1.6s" repeatCount="indefinite" />
        </polygon>
        <circle cx="50" cy="86" r="5" fill={u('gm')} stroke={c.edge} strokeWidth="0.8">
          <animate attributeName="r" values="4.4;5.8;4.4" dur="1.6s" repeatCount="indefinite" />
        </circle>
        <circle cx="48.5" cy="84.5" r="1.4" fill="#ffffff" opacity="0.9" />
        <circle cx="14" cy="50" r="2.9" fill={u('gm')} stroke={c.edge} strokeWidth="0.6" />
        <circle cx="86" cy="50" r="2.9" fill={u('gm')} stroke={c.edge} strokeWidth="0.6" />

        {/* orbiting bits */}
        <g>
          <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur={T4 ? '7s' : '8s'} repeatCount="indefinite" />
          {orbit}
        </g>

        {sparkles}
      </svg>
      <div className="absolute rounded-full overflow-hidden flex items-center justify-center" style={{ width: size * 0.64, height: size * 0.64, left: size * 0.18, top: size * 0.18 }}>
        {children}
      </div>
    </div>
  );
}

export default function RankFrame({ rank, size = 48, children }) {
  const uid = useId().replace(/:/g, '');
  const tier = rankTier(rank);
  if (!tier) return children;
  if (tier >= 3) return <Epic tier={tier} rank={rank} size={size} uid={uid}>{children}</Epic>;
  return <Basic tier={tier} rank={rank} size={size} uid={uid}>{children}</Basic>;
}
