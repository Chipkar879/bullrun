'use client';

export function rankTier(rank) {
  const r = String(rank || '').toLowerCase();
  const n = parseInt((r.match(/\d+/) || [0])[0], 10);
  if (r.includes('radiant')) return 4;
  if (r.includes('immortal')) return 3;
  if (r.includes('ascendant')) return n >= 2 ? 2 : 1;
  if (r.includes('diamond')) return n >= 2 ? 1 : 0;
  return 0;
}

const T = {
  1: { ring: ['#f0f9ff', '#7dd3fc', '#0369a1'], leaf: ['#ffffff', '#94a3b8'], gem: '#22d3ee', glow: '#38bdf8', leaves: 3, spikes: [] },
  2: { ring: ['#d1fae5', '#34d399', '#047857'], leaf: ['#fef9c3', '#10b981'], gem: '#34d399', glow: '#10b981', leaves: 4, spikes: [] },
  3: { ring: ['#fecdd3', '#f43f5e', '#881337'], leaf: ['#fde68a', '#be123c'], gem: '#fb7185', glow: '#f43f5e', leaves: 5, spikes: [[-30, 7], [30, 7], [0, 12]] },
  4: { ring: ['#fffbeb', '#fde047', '#b45309'], leaf: ['#ffffff', '#f59e0b'], gem: '#fff7ad', glow: '#fbbf24', leaves: 6, spikes: [[-50, 6], [50, 6], [-25, 9], [25, 9], [0, 14]] },
};

const STAR = 'M0,-4 L1,-1 L4,0 L1,1 L0,4 L-1,1 L-4,0 L-1,-1 Z';
const rad = (d) => (d * Math.PI) / 180;

export default function RankFrame({ rank, size = 48, children }) {
  const tier = rankTier(rank);
  if (!tier) return children;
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
      leaves.push(
        <ellipse key={side + '-' + i} cx={x} cy={y} rx={rx} ry={ry} fill={'url(#lf' + tier + ')'} stroke={c.leaf[1]} strokeWidth="0.6" transform={'rotate(' + ang + ' ' + x + ' ' + y + ')'} />
      );
    }
  });

  const pt = (deg, r) => (50 + r * Math.sin(rad(deg))).toFixed(2) + ',' + (50 - r * Math.cos(rad(deg))).toFixed(2);
  const spikes = c.spikes.map(([a, h], i) => (
    <polygon key={i} points={pt(a - 6, 33) + ' ' + pt(a, 34 + h) + ' ' + pt(a + 6, 33)} fill={'url(#rg' + tier + ')'} stroke={c.ring[2]} strokeWidth="0.6" />
  ));

  const sparkles = tier === 4 ? [[8, 14, 0], [92, 20, 0.7], [14, 86, 1.4], [90, 84, 2.1]] : [];

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={rank}>
      <svg viewBox="-6 -6 112 112" width={size} height={size} className="absolute inset-0 pointer-events-none" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id={'rg' + tier} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={c.ring[0]} />
            <stop offset="0.5" stopColor={c.ring[1]} />
            <stop offset="1" stopColor={c.ring[2]} />
          </linearGradient>
          <linearGradient id={'lf' + tier} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={c.leaf[0]} />
            <stop offset="1" stopColor={c.leaf[1]} />
          </linearGradient>
          <radialGradient id={'gl' + tier}>
            <stop offset="0.6" stopColor={c.glow} stopOpacity="0" />
            <stop offset="1" stopColor={c.glow} stopOpacity="0.55" />
          </radialGradient>
        </defs>

        <circle cx="50" cy="50" r="48" fill={'url(#gl' + tier + ')'}>
          {tier >= 3 && <animate attributeName="opacity" values="0.5;1;0.5" dur="2.4s" repeatCount="indefinite" />}
        </circle>

        {tier === 4 && (
          <g>
            <animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="6s" repeatCount="indefinite" />
            <circle cx="50" cy="50" r="44" fill="none" stroke="#fde047" strokeWidth="1.6" strokeDasharray="14 22" strokeLinecap="round" opacity="0.9" />
          </g>
        )}

        {leaves}
        {spikes}
        <circle cx="50" cy="50" r="36" fill="none" stroke={'url(#rg' + tier + ')'} strokeWidth="5.5" />
        <circle cx="50" cy="50" r="33" fill="none" stroke={c.ring[2]} strokeWidth="0.6" opacity="0.5" />
        <circle cx="50" cy="87" r={3.4 + tier * 0.7} fill={c.gem} stroke={c.ring[2]} strokeWidth="0.8" />
        {tier >= 3 && <circle cx="50" cy="13" r="3" fill={c.gem} stroke={c.ring[2]} strokeWidth="0.6" />}
        {tier === 4 && <circle cx="14" cy="50" r="2.4" fill={c.gem} stroke={c.ring[2]} strokeWidth="0.5" />}
        {tier === 4 && <circle cx="86" cy="50" r="2.4" fill={c.gem} stroke={c.ring[2]} strokeWidth="0.5" />}

        {sparkles.map(([x, y, d], i) => (
          <path key={i} d={STAR} fill="#fff7ad" transform={'translate(' + x + ' ' + y + ')'}>
            <animate attributeName="opacity" values="0;1;0" dur="2.4s" begin={d + 's'} repeatCount="indefinite" />
          </path>
        ))}
      </svg>
      <div className="absolute rounded-full overflow-hidden flex items-center justify-center" style={{ width: size * 0.6, height: size * 0.6, left: size * 0.2, top: size * 0.2 }}>
        {children}
      </div>
    </div>
  );
}
