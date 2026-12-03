'use client';

// The chart: line or candles, volume, EMA 20, RSI 14, support and resistance,
// your buy and sell dots, and news markers.

import { useState, useEffect, useRef, useMemo } from 'react';
import { ema, rsi, supportResistance } from '@/lib/indicators';

const RANGE_LABELS = [['15m', '15 min'], ['1h', '1 hour'], ['day', 'Day'], ['1w', '1 week'], ['1m', '1 month']];
const PREFS = 'bullrun_chart_tools';
const TEAL = 'var(--color-bull-teal)';
const CORAL = 'var(--color-bull-coral)';
const GRID = 'var(--color-bull-line)';
const EMA_COLOR = '#fbbf24';
const RSI_COLOR = '#a78bfa';

const money = (value) =>
  `\u{20B9}${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const IST = { timeZone: 'Asia/Kolkata' };
const clock = (sec) => new Date(sec * 1000).toLocaleTimeString('en-IN', { ...IST, hour: '2-digit', minute: '2-digit', hour12: false });
const dayLabel = (sec) => new Date(sec * 1000).toLocaleDateString('en-IN', { ...IST, day: '2-digit', month: 'short' });
const isLong = (range) => range === '1w' || range === '1m';
const stamp = (sec, range) => (isLong(range) ? dayLabel(sec) + ', ' + clock(sec) : clock(sec));
const compact = (n) => Number(n).toLocaleString('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

const pill = (on) =>
  'text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap border transition-colors cursor-pointer ' +
  (on ? 'border-bull-lime bg-bull-lime/20 text-white' : 'border-bull-line text-slate-400 hover:text-white');
const tab = (on) =>
  'text-xs font-bold px-2 sm:px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer ' +
  (on ? 'bg-bull-lime text-bull-ink shadow-sm' : 'text-slate-400 hover:text-white');
const segment = 'inline-flex gap-0.5 rounded-xl border border-bull-line bg-bull-raised p-1 max-w-full overflow-x-auto';

function NewsCard({ item, range, onClose }) {
  const up = item.direction > 0;
  const change = item.after !== null && item.before > 0 ? ((item.after - item.before) / item.before) * 100 : null;
  const agreed = change !== null && (up ? change > 0 : change < 0);
  return (
    <div className="mt-3 rounded-xl border border-bull-lime/60 bg-bull-raised p-3 text-xs" role="status">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-slate-400">
            {'\u{1F4F0}'} {stamp(item.time, range)} {'\u{B7}'} {item.scope === 'asset' ? 'Company news' : item.scope === 'sector' ? 'Sector news' : 'Market news'}
          </div>
          <div className="text-sm font-bold text-white mt-1">{item.headline}</div>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white font-bold cursor-pointer" aria-label="Close news">{'\u{2715}'}</button>
      </div>
      {change === null ? (
        <p className="mt-2 text-slate-300">Price at the headline: {money(item.before)}. It is too soon to see the reaction.</p>
      ) : (
        <>
          <p className="mt-2 font-mono text-slate-200">
            {money(item.before)} {'\u{2192}'} {money(item.after)}{' '}
            <b className={change >= 0 ? 'text-bull-teal' : 'text-bull-coral'}>{(change >= 0 ? '+' : '') + change.toFixed(2) + '%'}</b>
            <span className="text-slate-400"> in the 6 minutes after</span>
          </p>
          <p className="mt-1 text-slate-300 leading-relaxed">
            {up ? 'Good' : 'Bad'} news like this pushes the price {up ? 'up' : 'down'} over about 5 minutes.{' '}
            {agreed
              ? 'The price did move that way, although market moves and everyday ups and downs are part of this change too.'
              : 'This time the price did not move that way: other forces were stronger than this headline.'}
          </p>
        </>
      )}
    </div>
  );
}

export function ChartView({ data, style, show, trades, symbol, openNews, onNews }) {
  const [hover, setHover] = useState(null);
  const [box, setBox] = useState(null);
  const [boxWidth, setBoxWidth] = useState(0);

  useEffect(() => {
    if (!box) return undefined;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(Math.round(entry.contentRect.width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const { start, end, candleSeconds, range } = data;
  const candleMode = style === 'candle';

  const studies = useMemo(() => {
    const closes = data.candles.map((c) => c.close);
    const e = ema(closes, 20);
    const r = rsi(closes, 14);
    const all = data.candles.map((c, i) => ({ ...c, ema: e[i], rsi: r[i] }));
    const visible = all.filter((c) => c.time + data.candleSeconds > data.start);
    return { visible, levels: supportResistance(visible) };
  }, [data]);

  const { visible, levels } = studies;
  const width = Math.max(320, boxWidth || 960);
  const small = width < 560;
  const pad = { left: 10, right: small ? 62 : 86 };
  const plotW = width - pad.left - pad.right;
  const priceTop = 28;
  const priceH = small ? 210 : 290;
  const volTop = priceTop + priceH + 12;
  const volH = candleMode ? 56 : 0;
  const rsiTop = volTop + (candleMode ? volH + 14 : 0);
  const rsiH = show.rsi ? 72 : 0;
  const height = rsiTop + (show.rsi ? rsiH + 8 : 0) + 22;

  const x = (t) => pad.left + Math.max(0, Math.min(1, (t - start) / (end - start))) * plotW;
  const now = data.line.length ? data.line[data.line.length - 1].time : end;
  // Where a candle sits: in the middle of its time slot.
  const cx = (c) => x(Math.max(start, c.time + candleSeconds / 2));
  // Indicator points: candle middle in candle view, candle closing time on the line.
  const sx = (c) => (candleMode ? cx(c) : x(Math.min(now, c.time + candleSeconds)));

  const priceValues = candleMode
    ? visible.flatMap((c) => [c.high, c.low])
    : data.line.map((p) => p.close);
  if (show.ema) visible.forEach((c) => { if (c.ema !== null) priceValues.push(c.ema); });
  if (show.sr) [levels.support, levels.resistance].forEach((v) => { if (v !== null) priceValues.push(v); });
  const rawMin = Math.min(...priceValues);
  const rawMax = Math.max(...priceValues);
  const room = rawMax > rawMin ? (rawMax - rawMin) * 0.1 : Math.max(rawMax * 0.005, 0.05);
  const min = Math.max(0, rawMin - room);
  const max = rawMax + room;
  const y = (v) => priceTop + ((max - Math.max(min, Math.min(max, v))) / (max - min || 1)) * priceH;
  const maxVolume = Math.max(1, ...visible.map((c) => c.volume));
  const slot = (candleSeconds / (end - start)) * plotW;
  const body = Math.max(1.5, Math.min(14, slot * 0.68));

  const shown = candleMode ? data.candles.filter((c) => c.time + candleSeconds > start) : data.line;
  const first = candleMode ? shown[0]?.open : shown[0]?.close;
  const last = shown[shown.length - 1]?.close;
  const rising = last >= first;
  const color = rising ? TEAL : CORAL;

  const path = (points) => points.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const linePoints = data.line.map((p) => [x(p.time), y(p.close)]);

  const pointer = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    let best = null;
    let dist = Infinity;
    (candleMode ? visible : data.line).forEach((item, i) => {
      const d = Math.abs((candleMode ? cx(item) : x(item.time)) - px);
      if (d < dist) { dist = d; best = i; }
    });
    setHover(best);
  };

  const list = candleMode ? visible : data.line;
  const active = list[hover ?? list.length - 1] || list[list.length - 1];
  const activeX = active ? (candleMode ? cx(active) : x(active.time)) : 0;
  const activeCandle = candleMode
    ? active
    : [...visible].reverse().find((c) => c.time <= (active?.time ?? 0)) || visible[0];

  const marks = (trades || [])
    .filter((m) => m.time >= start && m.time <= end)
    .map((m) => {
      if (candleMode) return { ...m, x: x(m.time), y: y(m.price) };
      let best = data.line[0];
      data.line.forEach((p) => { if (Math.abs(p.time - m.time) < Math.abs(best.time - m.time)) best = p; });
      return { ...m, x: x(m.time), y: y(best.close) };
    });

  // News icons sit in a strip above the prices. Icons that would overlap move apart.
  // When there are too many to fit, company news is kept first, then sector, then market, newest first.
  const rank = { asset: 0, sector: 1, market: 2 };
  const inView = show.news ? (data.news || []).filter((n) => n.time >= start) : [];
  // A month has too many headlines for every kind, so company news is shown alone when there is some.
  const company = inView.filter((n) => n.scope === 'asset');
  const pool = range === '1m' && company.length ? company : inView;
  const room4News = Math.max(1, Math.floor(plotW / 40));
  const newsMarks = [...pool]
    .sort((a, b) => rank[a.scope] - rank[b.scope] || b.time - a.time)
    .slice(0, room4News)
    .sort((a, b) => a.time - b.time)
    .map((n) => ({ ...n, at: x(n.time), iconX: x(n.time) }));
  newsMarks.forEach((n, i) => { n.iconX = Math.max(n.iconX, i ? newsMarks[i - 1].iconX + 20 : pad.left + 9); });
  for (let i = newsMarks.length - 1; i >= 0; i -= 1) {
    const limit = i === newsMarks.length - 1 ? width - pad.right - 6 : newsMarks[i + 1].iconX - 20;
    newsMarks[i].iconX = Math.min(newsMarks[i].iconX, limit);
  }
  const hiddenNews = inView.length - newsMarks.length;

  return (
    <div>
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <div className={'text-lg sm:text-xl font-black font-mono ' + (rising ? 'text-bull-teal' : 'text-bull-coral')}>
            {money(last)}
            <span className="ml-2 text-xs font-bold tracking-wide text-slate-500">{rising ? '\u{2197} UPTREND' : '\u{2198} DOWNTREND'}</span>
          </div>
          <div className="text-xs font-mono text-slate-300 mt-1" aria-live="off">
            {active && (candleMode
              ? `${stamp(active.time, range)}  O ${active.open.toFixed(2)}  H ${active.high.toFixed(2)}  L ${active.low.toFixed(2)}  C ${active.close.toFixed(2)}  Vol ${compact(active.volume)}`
              : `${stamp(active.time, range)}  ${money(active.close)}`)}
            {show.ema && activeCandle?.ema != null && <span style={{ color: EMA_COLOR }}>{'  EMA ' + activeCandle.ema.toFixed(2)}</span>}
            {show.rsi && activeCandle?.rsi != null && <span style={{ color: RSI_COLOR }}>{'  RSI ' + activeCandle.rsi.toFixed(0)}</span>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className={'text-sm font-black font-mono ' + (rising ? 'text-bull-teal' : 'text-bull-coral')}>
            {(rising ? '+' : '') + (first ? (((last - first) / first) * 100).toFixed(2) : '0.00') + '%'}
            <span className="ml-1 text-xs font-bold text-slate-500">in this view</span>
          </div>
          <div className="text-xs font-mono text-slate-400 mt-1">
            {money(Math.min(...(candleMode ? visible.map((c) => c.low) : data.line.map((p) => p.close))))} {'\u{2013}'} {money(Math.max(...(candleMode ? visible.map((c) => c.high) : data.line.map((p) => p.close))))}
          </div>
        </div>
      </div>

      <div ref={setBox} className="rounded-xl border border-bull-line bg-bull-bg overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label={`${symbol} simulated ${candleMode ? 'candlestick' : 'line'} chart`}
          className="block w-full h-auto touch-pan-y"
          onPointerMove={pointer}
          onPointerLeave={() => setHover(null)}
        >
          {Array.from({ length: 5 }, (_, i) => {
            const value = max - ((max - min) / 4) * i;
            return (
              <g key={'g' + i}>
                <line x1={pad.left} x2={width - pad.right + 4} y1={y(value)} y2={y(value)} stroke={GRID} strokeDasharray={i === 4 ? '0' : '3 6'} />
                <text x={width - pad.right + 9} y={y(value) + 4} fill="#64748b" fontSize="11" fontFamily="monospace">{value.toLocaleString('en-IN', { maximumFractionDigits: value < 1000 ? 2 : 0 })}</text>
              </g>
            );
          })}
          {Array.from({ length: 5 }, (_, i) => {
            const t = start + ((end - start) * i) / 4;
            return (
              <g key={'t' + i}>
                <line x1={x(t)} x2={x(t)} y1={priceTop} y2={height - 22} stroke={GRID} strokeOpacity="0.5" />
                <text x={x(t)} y={height - 7} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} fill="#64748b" fontSize="11" fontFamily="monospace">
                  {isLong(range) ? dayLabel(t) : range === 'day' && i === 4 ? '24:00' : clock(t)}
                </text>
              </g>
            );
          })}

          {candleMode ? (
            visible.map((c) => {
              const up = c.close >= c.open;
              const fill = up ? TEAL : CORAL;
              return (
                <g key={c.time}>
                  <line x1={cx(c)} x2={cx(c)} y1={y(c.high)} y2={y(c.low)} stroke={fill} strokeWidth="1.2" />
                  <rect x={cx(c) - body / 2} y={y(Math.max(c.open, c.close))} width={body} height={Math.max(1, Math.abs(y(c.open) - y(c.close)))} fill={fill} />
                  <rect x={cx(c) - body / 2} y={volTop + volH - (c.volume / maxVolume) * volH} width={body} height={(c.volume / maxVolume) * volH} fill={fill} fillOpacity="0.45" />
                </g>
              );
            })
          ) : linePoints.length > 1 && (
            <>
              <path d={`${path(linePoints)} L ${linePoints[linePoints.length - 1][0]} ${priceTop + priceH} L ${linePoints[0][0]} ${priceTop + priceH} Z`} fill={color} fillOpacity="0.1" />
              <path d={path(linePoints)} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
            </>
          )}
          {candleMode && <text x={pad.left + 4} y={volTop + 10} fill="#64748b" fontSize="10" fontFamily="monospace">Volume (simulated)</text>}

          {show.ema && <path d={path(visible.filter((c) => c.ema !== null).map((c) => [sx(c), y(c.ema)]))} fill="none" stroke={EMA_COLOR} strokeWidth="1.6" />}

          {show.sr && [['Support', levels.support, TEAL], ['Resistance', levels.resistance, CORAL]].map(([label, value, stroke]) => value !== null && (
            <g key={label}>
              <line x1={pad.left} x2={width - pad.right + 4} y1={y(value)} y2={y(value)} stroke={stroke} strokeWidth="1.4" strokeDasharray="7 4" />
              <text x={pad.left + 4} y={y(value) - 4} fill={stroke} stroke="var(--color-bull-bg)" strokeWidth="3" paintOrder="stroke" fontSize="11" fontWeight="700" fontFamily="monospace">{label + ' ' + value.toFixed(2)}</text>
            </g>
          ))}

          {show.rsi && (
            <g>
              {[70, 30].map((level) => (
                <g key={level}>
                  <line x1={pad.left} x2={width - pad.right + 4} y1={rsiTop + (1 - level / 100) * rsiH} y2={rsiTop + (1 - level / 100) * rsiH} stroke={GRID} strokeDasharray="3 4" />
                  <text x={width - pad.right + 9} y={rsiTop + (1 - level / 100) * rsiH + 4} fill="#64748b" fontSize="10" fontFamily="monospace">{level}</text>
                </g>
              ))}
              <text x={pad.left + 4} y={rsiTop + 9} fill={RSI_COLOR} fontSize="10" fontFamily="monospace">RSI 14</text>
              <path d={path(visible.filter((c) => c.rsi !== null).map((c) => [sx(c), rsiTop + (1 - c.rsi / 100) * rsiH]))} fill="none" stroke={RSI_COLOR} strokeWidth="1.5" />
            </g>
          )}

          {active && (
            <line x1={activeX} x2={activeX} y1={priceTop} y2={height - 22} stroke="#94a3b8" strokeOpacity="0.5" strokeDasharray="4 5" />
          )}

          {marks.map((m, i) => (
            <g key={'m' + i}>
              <title>{(m.side === 'BUY' ? 'Bought ' : 'Sold ') + m.qty + ' at ' + money(m.price) + ' (' + stamp(m.time, range) + ')'}</title>
              {m.side === 'BUY' ? (
                <circle cx={m.x} cy={m.y} r="5" fill={TEAL} stroke="var(--color-bull-bg)" strokeWidth="1.6" />
              ) : (
                <path d={`M ${m.x - 4} ${m.y - 4} L ${m.x + 4} ${m.y + 4} M ${m.x + 4} ${m.y - 4} L ${m.x - 4} ${m.y + 4}`} stroke={CORAL} strokeWidth="2.6" strokeLinecap="round" />
              )}
            </g>
          ))}

          {newsMarks.map((n) => {
            const open = openNews === n.id;
            return (
              <g
                key={n.id}
                role="button"
                tabIndex={0}
                aria-label={'News at ' + stamp(n.time, range) + ': ' + n.headline}
                aria-pressed={open}
                className="outline-none focus-visible:opacity-60"
                style={{ cursor: 'pointer' }}
                onClick={() => onNews(open ? null : n.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNews(open ? null : n.id); } }}
              >
                <title>{stamp(n.time, range) + ' ' + n.headline}</title>
                <line x1={n.iconX} x2={n.at} y1={23} y2={priceTop} stroke={n.direction > 0 ? TEAL : CORAL} />
                {open && <line x1={n.at} x2={n.at} y1={priceTop} y2={priceTop + priceH} stroke={n.direction > 0 ? TEAL : CORAL} strokeWidth="1.5" />}
                <rect x={n.iconX - 9} y={3} width="18" height="20" rx="5" fill={open ? 'var(--color-bull-line)' : 'transparent'} stroke={n.direction > 0 ? TEAL : CORAL} strokeOpacity={open ? 1 : 0.55} />
                <text x={n.iconX} y={18} textAnchor="middle" fontSize="12">{'\u{1F4F0}'}</text>
              </g>
            );
          })}
        </svg>
      </div>
      {hiddenNews > 0 && <p className="mt-1 text-xs text-slate-500">Showing {newsMarks.length} of {inView.length} headlines, company news first. A shorter time range shows more.</p>}
    </div>
  );
}

export default function ChartWorkspace({ symbol, range, onRange, trades }) {
  const [style, setStyle] = useState('line');
  const [show, setShow] = useState({ ema: false, rsi: false, sr: false, news: true });
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [openNews, setOpenNews] = useState(null);
  const loadedPrefs = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS) || 'null');
      if (saved?.style === 'candle' || saved?.style === 'line') setStyle(saved.style);
      if (saved?.show) setShow((current) => ({ ...current, ...saved.show }));
    } catch (e) {}
    loadedPrefs.current = true;
  }, []);

  const remember = (nextStyle, nextShow) => {
    if (!loadedPrefs.current) return;
    try { localStorage.setItem(PREFS, JSON.stringify({ style: nextStyle, show: nextShow })); } catch (e) {}
  };
  const pickStyle = (next) => { setStyle(next); remember(next, show); };
  const toggle = (key) => {
    const next = { ...show, [key]: !show[key] };
    setShow(next);
    remember(style, next);
  };

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setOpenNews(null);
    const load = async () => {
      try {
        const ctl = new AbortController();
        const stop = setTimeout(() => ctl.abort(), 15000);
        let res;
        try { res = await fetch(`/api/historical-prices?candles=${encodeURIComponent(symbol)}&range=${range}`, { cache: 'no-store', signal: ctl.signal }); } finally { clearTimeout(stop); }
        if (!res.ok) throw new Error('chart');
        const json = await res.json();
        if (!cancelled) {
          if (json.symbol !== symbol || json.range !== range) console.warn('Chart API replied for', json.symbol, json.range, 'but we asked for', symbol, range);
          setData({ ...json, reqSymbol: symbol, reqRange: range });
          setFailed(false);
        }
      } catch (e) {
        if (!cancelled) setFailed(true);
      }
    };
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, isLong(range) ? 60000 : 15000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [symbol, range]);

  const ready = data && data.reqSymbol === symbol && data.reqRange === range;
  const selected = ready ? (data.news || []).find((n) => n.id === openNews) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className={segment}>
          {RANGE_LABELS.map(([key, label]) => (
            <button key={key} onClick={() => onRange(key)} aria-pressed={range === key} className={tab(range === key)}>{label}</button>
          ))}
        </div>
        <div className={segment}>
          {[['line', 'Line'], ['candle', 'Candles']].map(([key, label]) => (
            <button key={key} onClick={() => pickStyle(key)} aria-pressed={style === key} className={tab(style === key)}>{label}</button>
          ))}
        </div>
        {[['ema', '20 EMA'], ['rsi', 'RSI 14'], ['sr', 'Support / Resistance'], ['news', '\u{1F4F0} News']].map(([key, label]) => (
          <button key={key} onClick={() => toggle(key)} aria-pressed={show[key]} className={pill(show[key])}>{label}</button>
        ))}
      </div>

      {ready ? (
        <ChartView key={symbol + range + style} data={data} style={style} show={show} trades={trades} symbol={symbol} openNews={openNews} onNews={setOpenNews} />
      ) : (
        <div className="h-[320px] flex items-center justify-center text-sm text-slate-500">
          {failed ? 'Could not load the chart. It will try again.' : 'Loading chart\u{2026}'}
        </div>
      )}

      {show.news && selected && <NewsCard item={selected} range={range} onClose={() => setOpenNews(null)} />}

      <div className="mt-3 space-y-1 text-xs text-slate-500">
        {style === 'candle' && ready && <p>Each candle covers {data.candleSeconds < 3600 ? data.candleSeconds / 60 + ' min' : data.candleSeconds / 3600 + ' hours'}: open, high, low and close. Green closed higher than it opened.</p>}
        {show.ema && <p><b style={{ color: EMA_COLOR }}>20 EMA</b> is a moving average of the last 20 candles that gives recent prices more weight.</p>}
        {show.rsi && <p><b style={{ color: RSI_COLOR }}>RSI 14</b> runs from 0 to 100. Above 70 means prices rose strongly of late, below 30 that they fell strongly. Neither guarantees a turn.</p>}
        {show.sr && <p><b>Support and resistance</b> are nearby levels where the price turned around before in this view. They can break.</p>}
        <p>A green dot marks your buy and a red x your sale. {show.news ? 'Select a news icon to see what happened to the price.' : ''} Prices and volume are simulated, not exchange history.</p>
      </div>
    </div>
  );
}
