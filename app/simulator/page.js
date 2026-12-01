'use client';

import { useState, useEffect, useRef, useCallback, useMemo, Fragment } from 'react';
import Navbar from '@/components/Navbar';
import Mascot from '@/components/Mascot';
import { supabase } from '@/lib/supabase';
import { ASSETS, ASSET_BY_SYM, CATEGORIES } from '@/lib/catalog';
import OrderCharges, { NetPnl } from '@/components/OrderCharges';
import { buildReport } from '@/lib/tax';
import { reserveFor } from '@/lib/reservations';
import { STREAK_TARGET } from '@/lib/discipline';

const START_BALANCE = 50000;
const PRICE_REFRESH_MS = 15000;
const SAVE_DEBOUNCE_MS = 1000;

const money = (value) =>
  `\u{20B9}${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function getIndiaClock(date = new Date()) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

function isIndianMarketOpen(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  const weekday = part('weekday');
  const hour = Number(part('hour'));
  const minute = Number(part('minute'));
  const totalMinutes = hour * 60 + minute;

  return (
    !['Sat', 'Sun'].includes(weekday) &&
    totalMinutes >= 9 * 60 + 15 &&
    totalMinutes < 15 * 60 + 30
  );
}

// The first screen is exactly one laptop window tall; long lists scroll inside their own boxes.
const SIM_CSS = `
.sim-scroll { scrollbar-width: thin; scrollbar-color: var(--color-bull-line) transparent; }
.sim-watch { position: relative; height: 384px; }
.sim-watch-list { position: absolute; inset: 0; overflow-y: auto; scroll-snap-type: y proximity; }
.sim-watch-row { height: calc(100% / 6); padding: 2px 4px 2px 0; scroll-snap-align: start; }
.sim-head { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--color-bull-line); }
.sim-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 12px 16px; max-height: 60vh; }
.sim-foot { flex-shrink: 0; padding: 12px 16px; border-top: 1px solid var(--color-bull-line); }
@media (min-width: 1024px) {
  .sim-desk { height: calc(100vh - 4rem); height: calc(100dvh - 4rem); min-height: 580px; max-height: 920px; }
  .sim-watch { flex: 1 1 0; height: auto; min-height: 0; }
  .sim-body { max-height: none; }
}
`;

function PriceChart({ history, symbol, session, markers }) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const svgRef = useRef(null);
  const [box, setBox] = useState(null);
  const [boxWidth, setBoxWidth] = useState(0);

  useEffect(() => {
    if (!box) return undefined;
    const observer = new ResizeObserver(([entry]) => setBoxWidth(Math.round(entry.contentRect.width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const width = Math.max(320, boxWidth || 960);
  const height = width < 560 ? 240 : 360;
  const pad = { top: 22, right: 96, bottom: 32, left: 12 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;

  const points = useMemo(
    () =>
      (history || [])
        .map((point, index) => ({
          value: Number(point.close ?? point.price),
          time: point.time ?? point.timestamp ?? point.date,
          index,
        }))
        .filter((point) => Number.isFinite(point.value)),
    [history]
  );

  const values = points.map((point) => point.value);
  const first = values[0] ?? 0;
  const last = values[values.length - 1] ?? 0;
  const rising = last >= first;
  const lineColor = rising ? 'var(--color-bull-teal)' : 'var(--color-bull-coral)';
  const gradientId = `chart-gradient-${symbol.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const rawMin = values.length ? Math.min(...values) : 0;
  const rawMax = values.length ? Math.max(...values) : 1;
  const spread = rawMax - rawMin;
  const padding = spread > 0 ? spread * 0.16 : Math.max(rawMax * 0.005, 1);
  const min = Math.max(0, rawMin - padding);
  const max = rawMax + padding;
  const range = max - min || 1;

  const sessionStart = Number(session?.start);
  const sessionSpan = session && Number(session.end) > sessionStart ? Number(session.end) - sessionStart : 0;

  const coordinates = points.map((point, index) => ({
    ...point,
    x:
      sessionSpan && Number.isFinite(Number(point.time))
        ? pad.left + Math.max(0, Math.min(1, (Number(point.time) - sessionStart) / sessionSpan)) * plotWidth
        : pad.left + (points.length <= 1 ? 0 : (index / (points.length - 1)) * plotWidth),
    y: pad.top + ((max - point.value) / range) * plotHeight,
  }));

  // Your orders: O = buy, X = sell. Each sits on the line at the time of the order.
  const markerPoints = (markers || [])
    .map((m) => {
      if (!coordinates.length) return null;
      if (sessionSpan && (m.time < sessionStart || m.time > sessionStart + sessionSpan)) return null;
      let best = null;
      let bestDist = Infinity;
      coordinates.forEach((c) => {
        const d = Math.abs(Number(c.time) - m.time);
        if (d < bestDist) { bestDist = d; best = c; }
      });
      if (!best) return null;
      const x = sessionSpan
        ? pad.left + ((m.time - sessionStart) / sessionSpan) * plotWidth
        : best.x;
      return { ...m, x, y: best.y };
    })
    .filter(Boolean);

  const smoothPath = coordinates.reduce((path, point, index, array) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = array[index - 1];
    const middleX = (previous.x + point.x) / 2;
    return `${path} C ${middleX} ${previous.y}, ${middleX} ${point.y}, ${point.x} ${point.y}`;
  }, '');

  const areaPath = coordinates.length
    ? `${smoothPath} L ${coordinates[coordinates.length - 1].x} ${pad.top + plotHeight} L ${coordinates[0].x} ${pad.top + plotHeight} Z`
    : '';

  const activePoint =
    hoverIndex !== null ? coordinates[hoverIndex] : coordinates[coordinates.length - 1];

  const handlePointerMove = (event) => {
    const svg = svgRef.current;
    if (!svg || !coordinates.length) return;

    const rect = svg.getBoundingClientRect();
    const relativeX = ((event.clientX - rect.left) / rect.width) * width;
    const plotX = Math.max(pad.left, Math.min(width - pad.right, relativeX));
    let index = 0;
    let best = Infinity;
    coordinates.forEach((c, i) => {
      const d = Math.abs(c.x - plotX);
      if (d < best) { best = d; index = i; }
    });

    setHoverIndex(index);
  };

  const formatTime = (time, index) => {
    if (time !== undefined && time !== null && time !== '') {
      const date =
        typeof time === 'number'
          ? new Date(time < 1e12 ? time * 1000 : time)
          : new Date(time);

      if (!Number.isNaN(date.getTime())) {
        return date.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
      }

      return String(time);
    }

    return `Point ${index + 1}`;
  };

  if (!points.length) {
    return (
      <div className="h-[260px] flex items-center justify-center text-sm text-slate-500">
        No chart data available.
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <div className="text-xs uppercase tracking-[0.18em] text-slate-500 font-bold">
            Generated price series
          </div>
          <div className={`text-lg sm:text-xl font-black font-mono mt-1 ${rising ? 'text-emerald-300' : 'text-rose-300'}`}>
            {money(last)}
            <span className="ml-2 text-xs font-bold tracking-wide text-slate-500">
              {rising ? '\u{2197} UPTREND' : '\u{2198} DOWNTREND'}
            </span>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className={'text-sm font-black font-mono mb-1 ' + (rising ? 'text-emerald-300' : 'text-rose-300')}>
            {(rising ? '+' : '') + (first ? (((last - first) / first) * 100).toFixed(2) : '0.00') + '%'}
            <span className="ml-1 text-xs font-bold text-slate-500">in this view</span>
          </div>
          <div className="text-xs text-slate-500 uppercase tracking-wider">Range</div>
          <div className="text-xs font-mono text-slate-300 mt-1">
            {money(rawMin)} {'\u{2013}'} {money(rawMax)}
          </div>
        </div>
      </div>

      <div ref={setBox} className="rounded-xl border border-bull-line bg-bull-bg overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${symbol} simulated price chart`}
          className="block w-full h-auto touch-pan-y"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIndex(null)}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.28" />
              <stop offset="65%" stopColor={lineColor} stopOpacity="0.07" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${gradientId}-clip`}>
              <rect x={pad.left} y={pad.top} width={plotWidth} height={plotHeight} />
            </clipPath>
          </defs>

          {Array.from({ length: 5 }, (_, index) => {
            const y = pad.top + (plotHeight / 4) * index;
            const value = max - (range / 4) * index;

            return (
              <g key={`grid-${index}`}>
                <line
                  x1={pad.left}
                  x2={width - pad.right + 5}
                  y1={y}
                  y2={y}
                  stroke="var(--color-bull-line)"
                  strokeOpacity="0.9"
                  strokeDasharray={index === 4 ? '0' : '3 6'}
                />
                <text
                  x={width - pad.right + 12}
                  y={y + 4}
                  fill="#64748b"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  {value.toLocaleString('en-IN', {
                    maximumFractionDigits: 2,
                    notation: 'compact',
                  })}
                </text>
              </g>
            );
          })}

          {Array.from({ length: 5 }, (_, index) => {
            const x = pad.left + (plotWidth / 4) * index;
            const pointIndex = Math.round(((points.length - 1) * index) / 4);
            const point = points[pointIndex];

            return (
              <g key={`time-${index}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={pad.top}
                  y2={pad.top + plotHeight}
                  stroke="var(--color-bull-line)"
                  strokeOpacity="0.5"
                />
                <text
                  x={x}
                  y={height - 8}
                  textAnchor={index === 0 ? 'start' : index === 4 ? 'end' : 'middle'}
                  fill="#64748b"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  {sessionSpan
                    ? session.range && session.range !== 'day'
                      ? formatTime(sessionStart + (sessionSpan * index) / 4, pointIndex)
                      : index === 0 ? '00:00' : index === 4 ? '24:00' : formatTime(sessionStart + (sessionSpan * index) / 4, pointIndex)
                    : formatTime(point?.time, pointIndex)}
                </text>
              </g>
            );
          })}

          <g clipPath={`url(#${gradientId}-clip)`}>
            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={smoothPath}
              fill="none"
              stroke={lineColor}
              strokeOpacity="0.13"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={smoothPath}
              fill="none"
              stroke={lineColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {activePoint && (
              <>
                <line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={pad.top}
                  y2={pad.top + plotHeight}
                  stroke={lineColor}
                  strokeOpacity="0.45"
                  strokeDasharray="4 5"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="8"
                  fill={lineColor}
                  fillOpacity="0.14"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="3.5"
                  fill={lineColor}
                  stroke="var(--color-bull-bg)"
                  strokeWidth="1.5"
                />
              </>
            )}
          </g>

          {markerPoints.map((m, i) => (
            <g key={'mk-' + i}>
              <title>
                {(m.side === 'BUY' ? 'Bought ' : 'Sold ') + m.qty + ' at ' + money(m.price) + ' (' + formatTime(m.time, i) + ')'}
              </title>
              {m.side === 'BUY' ? (
                <>
                  <circle className="mk-halo" cx={m.x} cy={m.y} r="10" fill="var(--color-bull-teal)" fillOpacity="0.16" />
                  <circle cx={m.x} cy={m.y} r="4.6" fill="var(--color-bull-teal)" stroke="var(--color-bull-bg)" strokeWidth="1.6" />
                </>
              ) : (
                <>
                  <circle className="mk-halo" cx={m.x} cy={m.y} r="9" fill="var(--color-bull-coral)" fillOpacity="0.14" />
                  <path
                    d={'M ' + (m.x - 3.2) + ' ' + (m.y - 3.2) + ' L ' + (m.x + 3.2) + ' ' + (m.y + 3.2) + ' M ' + (m.x + 3.2) + ' ' + (m.y - 3.2) + ' L ' + (m.x - 3.2) + ' ' + (m.y + 3.2)}
                    stroke="var(--color-bull-coral)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                </>
              )}
            </g>
          ))}

          {activePoint && (
            <g>
              <rect
                x={width - pad.right + 5}
                y={Math.max(pad.top, Math.min(pad.top + plotHeight - 23, activePoint.y - 11))}
                width={pad.right - 7}
                height="22"
                rx="5"
                fill={lineColor}
                fillOpacity="0.13"
              />
              <text
                x={width - pad.right + 10}
                y={Math.max(pad.top + 14, Math.min(pad.top + plotHeight - 7, activePoint.y + 4))}
                fill={lineColor}
                fontSize="11"
                fontWeight="700"
                fontFamily="monospace"
              >
                {Number(activePoint.value).toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                })}
              </text>
            </g>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: lineColor }} />
          <span>{symbol} {'\u{B7}'} {points.length} generated points</span>
        </div>
        <span>{activePoint ? formatTime(activePoint.time, activePoint.index) : 'Hover to inspect'}</span>
      </div>
    </div>
  );
}
export default function RealSimulatorPage() {
  const [user, setUser] = useState(null);
  const [realBalance, setRealBalance] = useState(START_BALANCE);
  const [realHoldings, setRealHoldings] = useState({});
  const [selectedRealStock, setSelectedRealStock] = useState('GOLDVLT');
  const [selectedCategory, setSelectedCategory] = useState('Commodities');
  const [realQtyInput, setRealQtyInput] = useState('1');
  const [prices, setPrices] = useState({});
  const [session, setSession] = useState(null);
  const [news, setNews] = useState([]);
  const [chartRange, setChartRange] = useState('day');

  // Remember the chart range this browser chose last.
  useEffect(() => {
    try {
      const saved = localStorage.getItem('bullrun_chart_range');
      if (saved === '15m' || saved === '1h' || saved === 'day') setChartRange(saved);
    } catch (e) {}
  }, []);

  const chooseRange = (key) => {
    setChartRange(key);
    try { localStorage.setItem('bullrun_chart_range', key); } catch (e) {}
  };
  const [marketMessage, setMarketMessage] = useState('');
  const [loadingPrices, setLoadingPrices] = useState(true);
  const [marketOpen, setMarketOpen] = useState(false);
  const [indiaTime, setIndiaTime] = useState('--:--:--');
  const [orderStage, setOrderStage] = useState('IDLE');
  const [pendingOrder, setPendingOrder] = useState(null);
  const [processingStatusText, setProcessingStatusText] = useState('Preparing simulated order...');
  const [executedReceipt, setExecutedReceipt] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [activePanel, setActivePanel] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [portfolioReady, setPortfolioReady] = useState(false);
  const [portfolioError, setPortfolioError] = useState('');
  const saveTimerRef = useRef(null);
  const busyRef = useRef(false);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setIndiaTime(getIndiaClock(now));
      setMarketOpen(true);
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // Opening bell: rings once at 9:15 AM IST on weekdays (real NSE open time).
  useEffect(() => {
    const audio = new Audio('/sounds/bull_run_bell.mp3');
    audio.preload = 'auto';
    let unlocked = false;
    let lastRung = '';

    // Browsers block sound until the user has interacted with the page once.
    const unlock = () => {
      if (unlocked) return;
      unlocked = true;
      audio.muted = true;
      audio.play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = false;
        })
        .catch(() => {
          audio.muted = false;
          unlocked = false;
        });
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    const check = () => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        weekday: 'short',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date());
      const get = (type) => parts.find((p) => p.type === type)?.value;

      const weekday = get('weekday');
      const minutes = Number(get('hour')) * 60 + Number(get('minute'));
      const seconds = Number(get('second'));
      const dayKey = `${get('year')}-${get('month')}-${get('day')}`;

      const isWeekday = weekday !== 'Sat' && weekday !== 'Sun';
      if (isWeekday && minutes === 9 * 60 + 15 && seconds < 10 && lastRung !== dayKey) {
        lastRung = dayKey;
        audio.currentTime = 0;
        audio.play().catch((error) => console.error('Bell blocked:', error));
      }
    };

    const timer = setInterval(check, 1000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      audio.pause();
    };
  }, []);

  const calculateHoldingsValue = useCallback((holdings, priceMap) => (
    Object.values(holdings || {}).reduce((sum, holding) => {
      const price = Number(priceMap?.[holding.sym]?.price || holding.avgPrice || 0);
      const shares = Number(holding.shares || 0);
      return sum + price * shares;
    }, 0)
  ), []);

  // Net worth is calculated and saved on the server. The browser never writes money.
  const persistNetWorth = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return false;
      const res = await fetch('/api/sync-networth', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.ok;
    } catch (error) {
      console.error('Net worth sync failed:', error);
      return false;
    }
  }, []);

  // The database is the single source of truth, so every device sees the same portfolio.
  const loadPortfolio = useCallback(async (userId) => {
    const [
      { data: profile, error: profileError },
      { data: rows, error: holdingsError },
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('wallet_balance')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('user_holdings')
        .select('sym, shares, avg_price')
        .eq('user_id', userId),
    ]);

    const describe = (e) =>
      [e?.message, e?.code, e?.details, e?.hint].filter(Boolean).join(' | ') ||
      JSON.stringify(e, Object.getOwnPropertyNames(e || {}));

    if (profileError) console.error('Profile restore failed:', describe(profileError));
    if (holdingsError) console.error('Holdings restore failed:', describe(holdingsError));

    if (profileError || holdingsError) {
      setPortfolioError(
        profileError
          ? 'profiles: ' + describe(profileError)
          : 'user_holdings: ' + describe(holdingsError)
      );
      return null;
    }

    const holdings = {};
    (rows || []).forEach((row) => {
      holdings[row.sym] = {
        sym: row.sym,
        shares: Number(row.shares),
        avgPrice: Number(row.avg_price),
      };
    });

    const savedBalance = profile?.wallet_balance;
    const balance = Number(savedBalance);
    const hasBalance =
      savedBalance !== null && savedBalance !== undefined && Number.isFinite(balance);

    return { balance: hasBalance ? balance : null, holdings };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const syncUserSession = async () => {
      if (busyRef.current) return;

      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;
        if (cancelled) return;

        if (session?.user) {
          const currentUser = session.user;
          setUser(currentUser);

          const restored = await loadPortfolio(currentUser.id);
          if (cancelled || busyRef.current) return;

          if (!restored) {
            setPortfolioReady(false);
            setMarketMessage(
              'Could not load your saved portfolio. Refresh the page; trading is paused to protect your data.'
            );
            return;
          }

          const balance = restored.balance;

          if (balance === null) {
            setPortfolioReady(false);
            setMarketMessage(
              'Your practice wallet is not set up yet. Please log out and back in, or contact support.'
            );
            return;
          }

          if (!cancelled) {
            setRealHoldings(restored.holdings);
            setRealBalance(balance);
            setPortfolioReady(true);
            setPortfolioError('');
            setMarketMessage('');

            localStorage.setItem(`bullrun_wallet_${currentUser.id}`, String(balance));
            localStorage.setItem(
              `bullrun_holdings_${currentUser.id}`,
              JSON.stringify(restored.holdings)
            );
          }
        } else {
          setUser(null);
          setPortfolioReady(false);

          let guestHoldings = {};

          try {
            guestHoldings = JSON.parse(
              localStorage.getItem('bullrun_guest_holdings') || '{}'
            );
          } catch {
            guestHoldings = {};
          }

          const cachedBalance = localStorage.getItem('bullrun_guest_wallet');
          const guestBalance =
            cachedBalance === null ? START_BALANCE : Number(cachedBalance);

          if (!cancelled) {
            setRealHoldings(guestHoldings);
            setRealBalance(
              Number.isFinite(guestBalance) ? guestBalance : START_BALANCE
            );
          }
        }
      } catch (error) {
        console.error('Wallet/session restore failed:', error);
      }
    };

    syncUserSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      if (!cancelled) syncUserSession();
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [loadPortfolio]);

  // Pull in trades made on other devices (every 20s and when the tab regains focus).
  useEffect(() => {
    if (!user || !portfolioReady) return undefined;

    let cancelled = false;

    const resync = async () => {
      if (busyRef.current || document.hidden) return;

      const latest = await loadPortfolio(user.id);
      if (cancelled || busyRef.current || !latest) return;

      if (latest.balance !== null) setRealBalance(latest.balance);
      setRealHoldings(latest.holdings);
    };

    const timer = setInterval(resync, 20000);
    document.addEventListener('visibilitychange', resync);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', resync);
    };
  }, [user, portfolioReady, loadPortfolio]);
  const fetchSimulatedPrices = useCallback(async () => {
    try {
      const response = await fetch('/api/historical-prices?range=' + chartRange, {
        cache: 'no-store',
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Price API error:', response.status, errorText);
        throw new Error(`Price API returned ${response.status}`);
      }

      const json = await response.json();
      const next = {};

      (json.prices || []).forEach((item) => {
        const price = Number(item.price);

        if (item.symbol && Number.isFinite(price) && price > 0) {
          next[item.symbol] = {
            price,
            changePct: String(item.changePct ?? '0.00%'),
            history: Array.isArray(item.history) ? item.history : [],
            prototype: true,
          };
        }
      });

      if (Object.keys(next).length) {
        setPrices(next);
        setSession(json.session || null);
        setNews(Array.isArray(json.news) ? json.news : []);
        setMarketMessage('');
      } else {
        setMarketMessage('The price service returned no usable simulated prices.');
      }
    } catch (error) {
      console.error('Could not load simulated prices:', error);
      setMarketMessage(
        'Could not load simulated prices. Check that the development server and price API are running.'
      );
    } finally {
      setLoadingPrices(false);
    }
  }, [chartRange]);

  // Refresh on shared wall-clock boundaries (e.g. :00, :15, :30, :45 seconds),
  // so every device asks for the same price tick at the same moment.
  useEffect(() => {
    let cancelled = false;
    let timer;

    fetchSimulatedPrices();

    const schedule = () => {
      const now = Date.now();
      const next = Math.ceil((now + 1) / PRICE_REFRESH_MS) * PRICE_REFRESH_MS + 1000;

      timer = setTimeout(async () => {
        await fetchSimulatedPrices();
        if (!cancelled) schedule();
      }, next - now);
    };

    schedule();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fetchSimulatedPrices]);
  const getHoldingsValue = useCallback(
    () => calculateHoldingsValue(realHoldings, prices),
    [realHoldings, prices, calculateHoldingsValue]
  );

  // Keeps the leaderboard value (cash + holdings at the shared price) up to date.
  useEffect(() => {
    if (!user || !portfolioReady || !Object.keys(prices).length) return undefined;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      if (!busyRef.current) {
        persistNetWorth(user.id, realBalance, realHoldings, prices);
      }
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [realBalance, realHoldings, prices, user, portfolioReady, persistNetWorth]);
  const loadHistory = useCallback(async () => {
    if (!user) return;
    setHistoryLoading(true);
    const { data, error } = await supabase
      .from('trade_history')
      .select('id, sym, side, qty, price, gross, fees_total, fees, asset_class, trade_type, realized_gross, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) {
      setHistoryError('Could not load your order history.');
    } else {
      setHistoryError('');
      setHistoryRows(data || []);
    }
    setHistoryLoading(false);
  }, [user]);

  useEffect(() => {
    if (activePanel === 'history') loadHistory();
  }, [activePanel, executedReceipt, loadHistory]);

  const [chartTrades, setChartTrades] = useState([]);
  const [chartRefresh, setChartRefresh] = useState(0);

  useEffect(() => {
    if (!user) {
      setChartTrades([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const since = new Date(Date.now() - 86400000).toISOString();
      const { data } = await supabase
        .from('trade_history')
        .select('side, qty, price, created_at')
        .eq('user_id', user.id)
        .eq('sym', selectedRealStock)
        .gte('created_at', since)
        .order('created_at', { ascending: true });
      if (!cancelled) setChartTrades(data || []);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, selectedRealStock, executedReceipt, chartRefresh]);

  const chartMarkers = useMemo(
    () =>
      chartTrades.map((r) => ({
        time: Math.floor(new Date(r.created_at).getTime() / 1000),
        price: Number(r.price),
        qty: Number(r.qty),
        side: r.side,
      })),
    [chartTrades]
  );

  const [report, setReport] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  const loadReport = useCallback(async () => {
    if (!user) return;
    setReportLoading(true);
    try {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      const res = await fetch('/api/report-card', {
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + (authSession?.access_token || '') },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not build your report card.');
      setReport(json);
      setReportError('');
    } catch (e) {
      setReportError(e.message || 'Could not build your report card.');
    }
    setReportLoading(false);
  }, [user]);

  useEffect(() => {
    if (activePanel === 'report') loadReport();
  }, [activePanel, executedReceipt, loadReport]);

  // ---- pending orders (limit, stop-loss, take-profit): filled by the server ----
  const [orderRows, setOrderRows] = useState([]);
  const [orderKind, setOrderKind] = useState('LIMIT_BUY');
  const [orderQty, setOrderQty] = useState('1');
  const [orderTrigger, setOrderTrigger] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [orderBusy, setOrderBusy] = useState(false);
  const [blockedAmount, setBlockedAmount] = useState(0);
  const [streak, setStreak] = useState(null);
  const [openRow, setOpenRow] = useState(null);
  const toggleRow = (key) => setOpenRow((current) => (current === key ? null : key));

  const callOrdersApi = useCallback(async (body) => {
    const { data: { session: s } } = await supabase.auth.getSession();
    const token = s?.access_token;
    if (!token) throw new Error('Please log in again.');
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Order request failed.');
    return json;
  }, []);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    try {
      const json = await callOrdersApi({ action: 'list' });
      setOrderRows(json.orders || []);
      setBlockedAmount(Number(json.blocked) || 0);
      setStreak(json.streak || null);
    } catch (e) {}
  }, [user, callOrdersApi]);

  const checkOrdersNow = useCallback(async () => {
    if (!user || busyRef.current) return;
    try {
      const json = await callOrdersApi({ action: 'check' });
      const n = (json.filled || []).length;
      if (n > 0 || (json.failed || []).length > 0 || (json.expired || []).length > 0) {
        if (n > 0) {
          const restored = await loadPortfolio(user.id);
          if (restored && restored.balance !== null && !busyRef.current) {
            setRealHoldings(restored.holdings);
            setRealBalance(restored.balance);
          }
          setChartRefresh((v) => v + 1);
          setOrderNote(n + (n === 1 ? ' pending order was filled.' : ' pending orders were filled.') + ' See Order history.');
        }
        loadOrders();
      }
    } catch (e) {}
  }, [user, callOrdersApi, loadOrders, loadPortfolio]);

  useEffect(() => {
    if (!user || !portfolioReady) return undefined;
    checkOrdersNow();
    loadOrders();
    const timer = setInterval(checkOrdersNow, 60000);
    return () => clearInterval(timer);
  }, [user, portfolioReady, checkOrdersNow, loadOrders]);

  const openOrders = orderRows.filter((o) => o.status === 'OPEN');
  const blockedCash = user ? blockedAmount : 0;
  const availableCash = Math.max(0, Number((realBalance - blockedCash).toFixed(2)));

  useEffect(() => { loadOrders(); }, [loadOrders, executedReceipt, activePanel]);

  const placePendingOrder = async () => {
    if (orderBusy) return;
    setOrderBusy(true);
    setOrderNote('');
    try {
      await callOrdersApi({ action: 'create', sym: selectedRealStock, kind: orderKind, qty: Number(orderQty), trigger: Number(orderTrigger) });
      setOrderTrigger('');
      setOrderNote('Order placed. It stays open for 24 hours.');
      await loadOrders();
    } catch (e) {
      setOrderNote(e.message || 'Could not place the order.');
    }
    setOrderBusy(false);
  };

  const cancelPendingOrder = async (id) => {
    try {
      await callOrdersApi({ action: 'cancel', id });
      await loadOrders();
    } catch (e) {
      setOrderNote(e.message || 'Could not cancel.');
    }
  };

  const ownedRows = useMemo(
    () =>
      Object.values(realHoldings || {})
        .filter((h) => Number(h.shares) > 0)
        .map((h) => {
          const meta = ASSET_BY_SYM[h.sym];
          const price = Number(prices[h.sym]?.price || h.avgPrice || 0);
          const shares = Number(h.shares);
          const avg = Number(h.avgPrice || 0);
          const value = price * shares;
          const pnl = (price - avg) * shares;
          const pnlPct = avg > 0 ? ((price - avg) / avg) * 100 : 0;
          return {
            sym: h.sym,
            name: meta ? meta.name : h.sym,
            category: meta ? meta.category : null,
            tradable: meta ? meta.tradable : true,
            shares,
            avg,
            price,
            value,
            pnl,
            pnlPct,
          };
        })
        .sort((a, b) => b.value - a.value),
    [realHoldings, prices]
  );

  const filteredAssets = useMemo(
    () => ASSETS.filter((asset) => asset.category === selectedCategory),
    [selectedCategory]
  );

  const activeAsset =
    ASSETS.find((asset) => asset.sym === selectedRealStock) || ASSETS[0];

  const activeQuote = prices[selectedRealStock] || {
    price: 0,
    changePct: 'Loading\u{2026}',
    history: [],
  };

  const callTradeApi = async (body) => {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) throw new Error('Please log in again to place orders.');

    const res = await fetch('/api/trade', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Order request failed.');
    return json;
  };

  const resetOrderDesk = () => {
    setOrderStage('IDLE');
    setPendingOrder(null);
    setExecutedReceipt(null);
  };

  const initiateOrderReview = async (type, symOverride, qtyOverride) => {
    if (quoteLoading) return;
    if (user && !portfolioReady) {
      alert('Your saved portfolio is still loading. Please try again in a moment.');
      return;
    }

    const sym = symOverride || selectedRealStock;
    const asset = ASSET_BY_SYM[sym] || activeAsset;

    if (!asset.tradable) {
      alert('This is a view-only index. Buy a fund that tracks it instead.');
      return;
    }

    const price = Number(prices[sym]?.price);
    const qty = Number(qtyOverride !== undefined ? qtyOverride : realQtyInput);

    if (!Number.isFinite(qty) || qty <= 0) {
      alert('Enter a valid quantity greater than zero.');
      return;
    }

    if (!Number.isFinite(price) || price <= 0) {
      alert('Price is not available yet.');
      return;
    }

    const total = Number((price * qty).toFixed(2));
    const holding = realHoldings[sym];

    if (type === 'BUY' && total > availableCash) {
      alert(blockedCash > 0 ? 'Not enough available cash. Some cash is blocked for pending buy orders.' : 'Insufficient cash balance.');
      return;
    }

    if (type === 'SELL' && (!holding || qty > holding.shares)) {
      alert('Insufficient shares to sell.');
      return;
    }

    if (!user) {
      alert('Please log in to place simulated orders.');
      return;
    }

    setQuoteLoading(true);
    try {
      const quote = await callTradeApi({
        action: 'quote',
        sym,
        side: type,
        qty,
      });

      if (quote.error) {
        alert(quote.error);
        return;
      }

      setPendingOrder({
        sym,
        name: asset.name,
        type,
        qty,
        price: quote.price,
        marketPrice: quote.marketPrice,
        slippageAmount: quote.slippageAmount,
        slippageBps: quote.slippageBps,
        totalCost: quote.gross,
        costs: quote.fees,
        cashEffect: quote.cashEffect,
        intradayQty: quote.intradayQty,
        deliveryQty: quote.deliveryQty,
      });

      setExecutedReceipt(null);
      setOrderStage('REVIEW');
    } catch (error) {
      alert(error.message || 'Could not prepare this order.');
    } finally {
      setQuoteLoading(false);
    }
  };

  const executeOrder = async () => {
    if (!pendingOrder || orderStage === 'PROCESSING') return;

    setOrderStage('PROCESSING');
    setProcessingStatusText('Sending your order to the simulated market...');

    const { sym, type, qty } = pendingOrder;

    try {
      const result = await callTradeApi({ action: 'execute', sym, side: type, qty });

      setRealBalance(Number(result.balance));
      const latest = await loadPortfolio(user.id);
      if (latest) setRealHoldings(latest.holdings);

      setExecutedReceipt({
        orderId: `SIM-${String(result.historyId || '').slice(0, 8).toUpperCase()}`,
        timestamp: getIndiaClock(),
        sym,
        type,
        qty,
        price: Number(result.price),
        totalCost: Number(result.gross),
        feesTotal: Number(result.fees?.total || 0),
        cashEffect: Number(result.cashEffect),
        newBalance: Number(result.balance),
        xpNote: result.xpNote || null,
        xpEarned: Number(result.xpEarned) || 0,
      });

      setOrderStage('SUCCESS');
    } catch (error) {
      alert(error.message || 'Order failed. Nothing was changed.');
      resetOrderDesk();
    }
  };

  const scrollToOrderDesk = () => {
    setTimeout(() => {
      const el = document.getElementById('order-desk');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const openOwnedAsset = (row) => {
    setSelectedRealStock(row.sym);
    if (row.category) setSelectedCategory(row.category);
    setActivePanel(null);
    if (orderStage !== 'IDLE') resetOrderDesk();
    scrollToOrderDesk();
  };

  const quickSell = (row) => {
    setSelectedRealStock(row.sym);
    if (row.category) setSelectedCategory(row.category);
    setRealQtyInput(String(row.shares));
    setActivePanel(null);
    if (orderStage !== 'IDLE') resetOrderDesk();
    scrollToOrderDesk();
    initiateOrderReview('SELL', row.sym, row.shares);
  };

  const processAndExecuteOrder = async () => {
    if (busyRef.current) return;
    busyRef.current = true;

    try {
      await executeOrder();
    } finally {
      busyRef.current = false;
    }
  };

  const holdingsValue = getHoldingsValue();
  const netWorth = Number((realBalance + holdingsValue).toFixed(2));
  const netReturn = netWorth - START_BALANCE;

  const priceUp = !activeQuote.changePct?.startsWith('-');
  const returnPct = START_BALANCE > 0 ? (netReturn / START_BALANCE) * 100 : 0;

  // ---------- layout helpers ----------
  const card = 'bg-bull-surface border border-bull-line rounded-2xl shadow-sm';
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const [profileName, setProfileName] = useState('');
  useEffect(() => {
    if (!user) { setProfileName(''); return undefined; }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (cancelled || !data) return;
      setProfileName(String(data.full_name || data.name || data.display_name || data.username || ''));
    })();
    return () => { cancelled = true; };
  }, [user]);
  const meta = user?.user_metadata || {};
  const rawName = profileName || meta.full_name || meta.name || meta.display_name || meta.username || '';
  const firstName = String(rawName).trim().split(/\s+/)[0] || '';

  const [orderSearch, setOrderSearch] = useState('');
  const [assetSearch, setAssetSearch] = useState('');
  const [watchSort, setWatchSort] = useState('ALL');
  useEffect(() => { loadHistory(); }, [loadHistory, executedReceipt, chartRefresh]);
  // Net P/L of each sale, matched the same way as the report card (earliest buys first).
  const netById = useMemo(() => buildReport([...historyRows].reverse()).netById, [historyRows]);
  const recentRows = historyRows
    .filter((r) => (historyFilter === 'ALL' || r.side === historyFilter) && String(r.sym).toLowerCase().includes(orderSearch.trim().toLowerCase()))
    .slice(0, 8);

  const pctOf = (sym) => parseFloat(String(prices[sym]?.changePct ?? '0').replace('%', '')) || 0;
  const searchText = assetSearch.trim().toLowerCase();
  let listAssets = searchText
    ? ASSETS.filter((a) => a.sym.toLowerCase().includes(searchText) || a.name.toLowerCase().includes(searchText))
    : filteredAssets;
  if (watchSort === 'GAIN') listAssets = [...listAssets].filter((a) => pctOf(a.sym) >= 0).sort((a, b) => pctOf(b.sym) - pctOf(a.sym));
  if (watchSort === 'LOSE') listAssets = [...listAssets].filter((a) => pctOf(a.sym) < 0).sort((a, b) => pctOf(a.sym) - pctOf(b.sym));

  const spark = (h) => {
    const v = (h || []).map((p) => Number(p.close ?? p.price)).filter(Number.isFinite);
    if (v.length < 2) return '';
    const mn = Math.min(...v);
    const mx = Math.max(...v);
    return v.map((x, i) => (i ? 'L' : 'M') + ((i / (v.length - 1)) * 60).toFixed(1) + ' ' + (20 - ((x - mn) / (mx - mn || 1)) * 20).toFixed(1)).join(' ');
  };
  // Segmented controls: a quiet track with one highlighted choice
  const segment = 'inline-flex gap-0.5 rounded-xl border border-bull-line bg-bull-raised p-1';
  const tabBtn = (active) =>
    'text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors cursor-pointer ' +
    (active ? 'bg-bull-lime text-bull-ink shadow-sm' : 'text-slate-400 hover:text-white');
  const chip = (active) =>
    'text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap border transition-colors cursor-pointer ' +
    (active ? 'border-bull-lime bg-bull-lime/20 text-white' : 'border-bull-line text-slate-400 hover:text-white hover:border-bull-lime/60');
  const delta = (up) =>
    'px-2 py-0.5 rounded-md text-xs font-bold font-mono tabular-nums ' + (up ? 'bg-emerald-900/40 text-bull-teal' : 'bg-rose-900/40 text-bull-coral');
  const heading = 'text-sm font-bold text-white';
  const buyButton = 'bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold py-3 rounded-xl transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';
  const sellButton = 'bg-rose-700 hover:bg-rose-600 text-white text-sm font-bold py-3 rounded-xl transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer';

  const portfolioRef = useRef(null);
  const scrollPortfolio = (direction) =>
    portfolioRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });

  // A new search, filter or category starts the watchlist from the top
  const watchRef = useRef(null);
  useEffect(() => {
    if (watchRef.current) watchRef.current.scrollTop = 0;
  }, [assetSearch, selectedCategory, watchSort]);

  // Escape closes the pop-up panel
  useEffect(() => {
    if (!activePanel) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setActivePanel(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePanel]);

  const heldUnits = Number(realHoldings[selectedRealStock]?.shares || 0);

  // Headlines about the picked asset come first, then the rest of the market
  const isRelated = (n) => n.scope === 'market' || n.sym === selectedRealStock || (n.scope === 'sector' && n.category === activeAsset.category);
  const newsItems = [...(news || []).filter(isRelated), ...(news || []).filter((n) => !isRelated(n))].slice(0, 12);

  return (
    <>
      <main className="min-h-screen bg-bull-bg text-slate-100 antialiased font-sans relative max-w-full overflow-x-hidden pt-16 pb-16">
        <style>{SIM_CSS}</style>
        <Navbar />
        <div className="relative max-w-[1560px] mx-auto px-3 sm:px-5 space-y-4">
          {/* First screen: everything except the graph */}
          <div className="sim-desk flex flex-col gap-3 py-3">
            <header className="shrink-0 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white leading-tight">
                  {greeting}{firstName ? ', ' : ''}<span className="text-bull-lime">{firstName}</span>
                </h1>
                <p className="text-xs text-slate-400">Practice portfolio. Generated prices, no live exchange execution.</p>
              </div>

              <div data-top-actions className={segment + ' max-w-full overflow-x-auto'}>
                {[['owned', 'Owned assets', ownedRows.length], ['history', 'Order history', null], ['report', 'Report card', null], ['pending', 'Pending orders', openOrders.length]].map(([key, label, count]) => (
                  <button key={key} onClick={() => setActivePanel(activePanel === key ? null : key)} className={tabBtn(activePanel === key)}>
                    {label}
                    {count !== null && <span className="ml-1.5 rounded-md border border-bull-line bg-bull-surface px-1.5 py-0.5 font-mono text-slate-300">{count}</span>}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <span className="inline-flex items-center gap-2 h-9 px-3 rounded-xl border border-bull-line bg-bull-surface text-xs font-bold text-slate-300">
                  <span className="h-2 w-2 rounded-full bg-bull-teal" />
                  Market open 24/7
                  <span className="border-l border-bull-line pl-2 font-mono tabular-nums">{indiaTime}</span>
                </span>
                <input
                  value={assetSearch}
                  onChange={(e) => setAssetSearch(e.target.value)}
                  placeholder="Search any asset"
                  aria-label="Search any asset"
                  className="h-9 min-w-0 flex-1 sm:w-56 lg:w-40 2xl:w-56 bg-bull-surface border border-bull-line rounded-xl px-3 text-sm focus:outline-none focus:border-bull-lime"
                />
              </div>
            </header>

            {portfolioError && <div className="shrink-0 px-3 py-2 rounded-xl text-xs bg-rose-950/40 border border-rose-900/60 text-rose-300 break-words">Portfolio load error: {portfolioError}</div>}
            {marketMessage && <div className="shrink-0 px-3 py-2 rounded-xl text-xs bg-rose-950/40 border border-rose-900/60 text-rose-300">{marketMessage}</div>}

            <section className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-1 gap-3 lg:flex-1 lg:min-h-0">
              {/* Column 1: money summary and news */}
              <div className="lg:col-span-3 flex flex-col gap-3 min-w-0 lg:min-h-0">
                <div className={card + ' shrink-0 p-4'}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Net worth</span>
                    <span className={delta(netReturn >= 0)}>{(returnPct >= 0 ? '\u{2191} ' : '\u{2193} ') + Math.abs(returnPct).toFixed(2) + '%'}</span>
                  </div>
                  <div className="text-2xl xl:text-3xl font-semibold font-mono tabular-nums text-white mt-1 break-words">{money(netWorth)}</div>
                  <p className="text-xs text-slate-500">Started with {money(START_BALANCE)}</p>
                  <dl className="mt-3 divide-y divide-bull-line border-t border-bull-line text-sm">
                    <div className="flex items-center justify-between gap-2 py-2">
                      <dt className="text-slate-400">Holdings value</dt>
                      <dd className="font-bold font-mono tabular-nums">{money(holdingsValue)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-2 py-2">
                      <dt className="text-slate-400">Profit / loss</dt>
                      <dd className={'font-bold font-mono tabular-nums ' + (netReturn >= 0 ? 'text-bull-teal' : 'text-bull-coral')}>
                        {(netReturn >= 0 ? '+' : '-') + money(Math.abs(netReturn))}
                      </dd>
                    </div>
                    {blockedCash > 0 && (
                      <div className="flex items-center justify-between gap-2 py-2">
                        <dt className="text-slate-400">Blocked for pending orders</dt>
                        <dd className="font-bold font-mono tabular-nums text-amber-300">{money(blockedCash)}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-bull-lime/50 bg-bull-lime/20 px-3 py-2.5 text-sm">
                    <span className="font-bold text-white">Available cash</span>
                    <span className="font-bold font-mono tabular-nums text-white break-words text-right">{money(availableCash)}</span>
                  </div>
                  {user && streak && (
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs" title="Sales in a row closed by a stop-loss or take-profit order, counted back from your latest sale.">
                      <span className="text-slate-400">{streak.current >= STREAK_TARGET ? '\u{1F3C5}' : '\u{1F3AF}'} Discipline Streak</span>
                      <span className={'font-bold font-mono ' + (streak.current >= STREAK_TARGET ? 'text-bull-lime' : 'text-slate-200')}>
                        {streak.current >= STREAK_TARGET ? streak.current + ' in a row' : streak.current + ' / ' + STREAK_TARGET}
                        {streak.best >= STREAK_TARGET && streak.current < STREAK_TARGET ? ' (best ' + streak.best + ')' : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className={card + ' p-4 flex flex-col max-h-80 lg:max-h-none lg:flex-1 lg:min-h-0'}>
                  <div className="shrink-0 flex items-baseline justify-between gap-2">
                    <h3 className={heading}>Market news</h3>
                    <span className="text-xs text-slate-500">Simulated</span>
                  </div>
                  <div className="sim-scroll mt-1 flex-1 min-h-0 overflow-y-auto pr-1">
                    {newsItems.length === 0 ? (
                      <p className="text-sm text-slate-400 py-2">No news in the last 24 hours.</p>
                    ) : (
                      newsItems.map((n) => (
                        <div key={n.id} className="flex gap-2.5 text-xs py-2.5 border-b border-bull-line last:border-0">
                          <span className={'font-black ' + (n.direction > 0 ? 'text-bull-teal' : 'text-bull-coral')}>{n.direction > 0 ? '\u{25B2}' : '\u{25BC}'}</span>
                          <span className="flex-1 leading-relaxed text-slate-200">{n.headline}</span>
                          <span className="text-slate-500 font-mono shrink-0">{new Date(n.time * 1000).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <p className="shrink-0 pt-2 text-xs text-slate-500">Invented headlines. Not advice, and they do not predict prices.</p>
                </div>
              </div>

              {/* Column 2: watchlist, six rows on screen and the rest by scrolling */}
              <aside className={card + ' lg:col-span-5 flex flex-col min-w-0 lg:min-h-0 p-4'}>
                <div className="shrink-0 flex flex-wrap justify-between items-center gap-2">
                  <div className="flex items-baseline gap-2">
                    <h3 className={heading}>Watchlist</h3>
                    <span className="text-xs text-slate-500">{listAssets.length} assets</span>
                  </div>
                  <div className={segment}>
                    {[['ALL', 'All'], ['GAIN', 'Gain'], ['LOSE', 'Lose']].map(([key, label]) => (
                      <button key={key} onClick={() => setWatchSort(key)} className={tabBtn(watchSort === key)}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="sim-scroll shrink-0 flex gap-1.5 overflow-x-auto py-2">
                  {CATEGORIES.map((category) => (
                    <button key={category} onClick={() => { setAssetSearch(''); setSelectedCategory(category); }} className={chip(!searchText && selectedCategory === category)}>{category}</button>
                  ))}
                </div>
                <div className="sim-watch">
                  <div ref={watchRef} className="sim-scroll sim-watch-list">
                    {listAssets.length === 0 && <p className="text-sm text-slate-400 py-6 text-center">No assets match.</p>}
                    {listAssets.map((asset) => {
                      const quote = prices[asset.sym];
                      const holding = realHoldings[asset.sym];
                      const selected = selectedRealStock === asset.sym;
                      const down = quote?.changePct?.startsWith('-');
                      const path = spark(quote?.history);
                      return (
                        <div key={asset.sym} className="sim-watch-row">
                          <button
                            onClick={() => { setSelectedRealStock(asset.sym); if (asset.category) setSelectedCategory(asset.category); if (orderStage !== 'IDLE') resetOrderDesk(); }}
                            aria-pressed={selected}
                            className={'h-full w-full px-3 text-left flex items-center gap-3 rounded-xl border transition-colors cursor-pointer ' + (selected ? 'bg-bull-raised border-bull-lime' : 'border-transparent hover:bg-bull-raised')}
                          >
                            <span className={'h-9 w-9 shrink-0 rounded-lg border grid place-items-center text-xs font-black ' + (selected ? 'bg-bull-lime border-bull-lime text-bull-ink' : 'bg-bull-raised border-bull-line text-slate-300')}>{asset.sym.slice(0, 2)}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-bold text-sm text-white truncate">{asset.sym}</span>
                              <span className="block text-xs text-slate-400 truncate">{asset.name}{holding ? ' \u{B7} owned ' + holding.shares : ''}</span>
                            </span>
                            {path && (
                              <svg width="72" height="22" viewBox="0 0 60 22" preserveAspectRatio="none" className="shrink-0 hidden sm:block lg:hidden xl:block" aria-hidden="true">
                                <path d={path} fill="none" stroke={down ? 'var(--color-bull-coral)' : 'var(--color-bull-teal)'} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 1)" />
                              </svg>
                            )}
                            <span className="text-right shrink-0 min-w-24">
                              <span className="block font-mono font-bold text-sm tabular-nums text-white">{quote ? money(quote.price) : loadingPrices ? 'Loading\u{2026}' : 'Unavailable'}</span>
                              <span className={'block text-xs font-bold font-mono tabular-nums ' + (down ? 'text-bull-coral' : 'text-bull-teal')}>{quote?.changePct || '\u{2014}'}</span>
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <p className="shrink-0 pt-2 text-center text-xs text-slate-500">
                  {listAssets.length > 6 ? 'Scroll for ' + (listAssets.length - 6) + ' more' : 'All assets shown'}
                </p>
              </aside>

              {/* Column 3: portfolio and order ticket */}
              <div className="lg:col-span-4 flex flex-col gap-3 min-w-0 lg:min-h-0">
                <div className={card + ' shrink-0 p-4 min-w-0'}>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-baseline gap-2">
                      <h3 className={heading}>My portfolio</h3>
                      {ownedRows.length > 0 && <span className="text-xs text-slate-500">{ownedRows.length} assets</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      {ownedRows.length > 2 && [[-1, '\u{2039}', 'Scroll portfolio left'], [1, '\u{203A}', 'Scroll portfolio right']].map(([direction, icon, label]) => (
                        <button key={label} onClick={() => scrollPortfolio(direction)} aria-label={label} className="h-7 w-7 rounded-lg border border-bull-line bg-bull-raised text-slate-300 hover:border-bull-lime cursor-pointer">{icon}</button>
                      ))}
                      {ownedRows.length > 0 && <button onClick={() => setActivePanel('owned')} className={chip(false)}>See all</button>}
                    </div>
                  </div>
                  {ownedRows.length === 0 ? (
                    <div className="flex items-center gap-3">
                      <Mascot mood="curious" size={64} eager />
                      <p className="text-sm text-slate-400">Nothing owned yet. Pick an asset and place a practice order.</p>
                    </div>
                  ) : (
                    <div ref={portfolioRef} className="sim-scroll flex gap-2 overflow-x-auto snap-x pb-1.5">
                      {ownedRows.map((row) => (
                        <button key={row.sym} onClick={() => openOwnedAsset(row)} className="snap-start shrink-0 w-40 text-left bg-bull-raised border border-bull-line rounded-xl p-3 hover:border-bull-lime transition-colors cursor-pointer">
                          <span className="flex items-center justify-between gap-1">
                            <span className="text-xs font-black text-white truncate">{row.sym}</span>
                            <span className={delta(row.pnl >= 0)}>{(row.pnlPct >= 0 ? '+' : '') + row.pnlPct.toFixed(2) + '%'}</span>
                          </span>
                          <span className="block text-sm font-bold font-mono tabular-nums mt-1.5 truncate text-white">{money(row.value)}</span>
                          <span className="block text-xs text-slate-400">Units {row.shares}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <aside id="order-desk" className={card + ' scroll-mt-20 flex flex-col overflow-hidden lg:flex-1 lg:min-h-0'}>
                  {orderStage === 'IDLE' && (
                    <>
                      <div className="sim-head">
                        <h3 className={heading}>Order ticket</h3>
                        <span className="rounded-md bg-bull-lime px-2 py-0.5 text-xs font-black text-bull-ink">{selectedRealStock}</span>
                      </div>
                      <div className="sim-body space-y-3">
                        <div>
                          <p className="text-xs text-slate-400 truncate">{activeAsset.name}</p>
                          <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-semibold font-mono tabular-nums text-white">{activeQuote.price ? money(activeQuote.price) : 'Loading price\u{2026}'}</span>
                            <span className={'text-xs font-bold font-mono ' + (priceUp ? 'text-bull-teal' : 'text-bull-coral')}>{activeQuote.changePct}</span>
                          </div>
                        </div>
                        <div>
                          <label htmlFor="order-quantity" className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">Units</label>
                          <div className="flex gap-1.5">
                            <input
                              id="order-quantity"
                              type="number"
                              min="0.001"
                              step="any"
                              value={realQtyInput}
                              onChange={(event) => setRealQtyInput(event.target.value)}
                              className="min-w-0 flex-1 border border-bull-line rounded-xl px-3 py-2 text-base font-mono font-bold bg-bull-raised focus:outline-none focus:border-bull-lime"
                            />
                            {[1, 10, 50].map((n) => (
                              <button key={n} onClick={() => setRealQtyInput(String(n))} className={chip(Number(realQtyInput) === n)}>{n}</button>
                            ))}
                          </div>
                        </div>
                        <dl className="space-y-1 text-sm">
                          {[
                            ['Approx. value', activeQuote.price && Number(realQtyInput) > 0 ? money(Number(realQtyInput) * activeQuote.price) : '-'],
                            ['Cash available', money(availableCash)],
                            ['You own', heldUnits + ' units'],
                          ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-2">
                              <dt className="text-slate-400">{label}</dt>
                              <dd className="font-mono font-bold tabular-nums text-slate-200">{value}</dd>
                            </div>
                          ))}
                        </dl>
                        {!activeAsset.tradable && (
                          <p className="text-xs text-amber-300">View-only index. To invest in it, buy the fund that tracks it (see the ETFs tab).</p>
                        )}
                      </div>
                      <div className="sim-foot grid grid-cols-2 gap-2">
                        <button onClick={() => initiateOrderReview('BUY')} disabled={!activeAsset.tradable || quoteLoading} className={buyButton}>Buy</button>
                        <button onClick={() => initiateOrderReview('SELL')} disabled={!activeAsset.tradable || quoteLoading} className={sellButton}>Sell</button>
                      </div>
                    </>
                  )}

                  {orderStage === 'REVIEW' && pendingOrder && (
                    <>
                      <div className="sim-head">
                        <h3 className={heading + ' truncate'}>Review: {pendingOrder.name}</h3>
                        <span className={delta(pendingOrder.type === 'BUY')}>{pendingOrder.type}</span>
                      </div>
                      <div className="sim-scroll sim-body space-y-3">
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div className="rounded-xl border border-bull-line bg-bull-raised px-3 py-2"><span className="block text-xs text-slate-400">Units</span><b className="font-mono">{pendingOrder.qty}</b></div>
                          <div className="rounded-xl border border-bull-line bg-bull-raised px-3 py-2"><span className="block text-xs text-slate-400">Price per unit</span><b className="font-mono">{money(pendingOrder.price)}</b></div>
                        </div>

                        <div className="text-sm divide-y divide-bull-line">
                          <div className="flex justify-between gap-3 py-1.5 font-bold text-slate-200">
                            <span>Order value</span>
                            <span className="font-mono tabular-nums">{money(pendingOrder.totalCost)}</span>
                          </div>
                          {(pendingOrder.costs?.lines || []).map((line) => (
                            <div key={line.key} className="flex justify-between gap-3 py-1.5 text-slate-400">
                              <span>{line.label}</span>
                              <span className={'font-mono tabular-nums shrink-0 ' + (line.amount < 0 ? 'text-bull-teal' : '')}>
                                {line.amount < 0 ? '-' : ''}{money(Math.abs(line.amount))}
                              </span>
                            </div>
                          ))}
                        </div>

                        {pendingOrder.marketPrice !== undefined && (
                          <p className="text-xs text-slate-400">
                            Screen price {money(pendingOrder.marketPrice)}. Your fill price is {money(pendingOrder.price)} because of slippage ({Number(pendingOrder.slippageBps || 0).toFixed(2)}%, about {money(pendingOrder.slippageAmount)} in total). Thin assets and big orders slip more.
                          </p>
                        )}
                        {pendingOrder.intradayQty > 0 && (
                          <p className="text-xs text-slate-400">{pendingOrder.intradayQty} of these units were bought today, so they are treated as an intraday trade.</p>
                        )}
                        <p className="text-xs text-slate-500">Practice charges for a fictional market. All names and rates are invented. This is a simulated order, not one sent to an exchange.</p>
                      </div>
                      <div className="sim-foot space-y-2">
                        <div className="flex justify-between items-baseline gap-3">
                          <span className="text-sm font-bold text-slate-300">{pendingOrder.type === 'BUY' ? 'You pay in total' : 'You receive after charges'}</span>
                          <span className="text-lg font-bold font-mono tabular-nums text-white">{money(pendingOrder.cashEffect)}</span>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={processAndExecuteOrder} className={'flex-1 ' + (pendingOrder.type === 'BUY' ? buyButton : sellButton)}>Confirm {pendingOrder.type === 'BUY' ? 'buy' : 'sale'}</button>
                          <button onClick={resetOrderDesk} className="px-5 rounded-xl border border-bull-line bg-bull-raised text-sm font-bold cursor-pointer">Cancel</button>
                        </div>
                      </div>
                    </>
                  )}

                  {orderStage === 'PROCESSING' && (
                    <div className="flex-1 grid place-items-center p-6 py-12 text-center">
                      <div>
                        <div className="animate-spin h-10 w-10 border-4 border-bull-lime/20 border-t-bull-lime rounded-full mx-auto mb-4" />
                        <b className="text-sm">{processingStatusText}</b>
                        <p className="text-xs text-slate-400 mt-2">Updating the practice portfolio{'\u{2026}'}</p>
                      </div>
                    </div>
                  )}

                  {orderStage === 'SUCCESS' && executedReceipt && (
                    <>
                      <div className="sim-head">
                        <h3 className={heading}>Order completed</h3>
                        <span className="text-xs font-mono text-slate-400">{executedReceipt.orderId}</span>
                      </div>
                      <div className="sim-scroll sim-body space-y-3">
                        <div className="flex items-center gap-3">
                          <Mascot mood={executedReceipt.xpNote || executedReceipt.xpEarned === 10 ? 'encouraging' : executedReceipt.xpEarned === 70 ? 'trophy' : 'celebrating'} size={56} eager />
                          <p className="text-sm font-bold text-emerald-300">Your simulated order went through.</p>
                        </div>
                        {executedReceipt.xpEarned > 0 && (
                          <p className="animate-scaleUp text-sm font-black text-bull-lime">
                            +{executedReceipt.xpEarned} XP{executedReceipt.xpEarned >= 70 ? ' - Big win, over 2% profit!' : executedReceipt.xpEarned >= 30 ? ' - Profitable trade!' : ' - Every trade teaches you something.'}
                          </p>
                        )}
                        {executedReceipt.xpNote && <p className="text-xs font-bold text-amber-200">{executedReceipt.xpNote}</p>}
                        <dl className="text-sm divide-y divide-bull-line">
                          {[
                            ['Asset / side', `${executedReceipt.sym} / ${executedReceipt.type}`],
                            ['Units', executedReceipt.qty],
                            ['Execution price', money(executedReceipt.price)],
                            ['Order value', money(executedReceipt.totalCost)],
                            ['Total charges', (executedReceipt.feesTotal < 0 ? '-' : '') + money(Math.abs(executedReceipt.feesTotal))],
                            [executedReceipt.type === 'BUY' ? 'Cash paid' : 'Cash received', money(executedReceipt.cashEffect)],
                            ['Cash remaining', money(executedReceipt.newBalance)],
                            ['India time', executedReceipt.timestamp],
                          ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3 py-1.5">
                              <dt className="text-slate-400">{label}</dt>
                              <dd className="font-mono font-bold tabular-nums text-right">{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                      <div className="sim-foot">
                        <button onClick={resetOrderDesk} className="w-full bg-bull-lime hover:bg-bull-lime-light text-bull-ink py-3 rounded-xl text-sm font-bold cursor-pointer">Done, new order</button>
                      </div>
                    </>
                  )}
                </aside>
              </div>
            </section>
          </div>

          {/* Price graph */}
          <section className={card + ' p-4 sm:p-5 min-w-0'}>
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-4">
              <div className="min-w-0">
                <div className="text-xs uppercase font-bold tracking-wider text-slate-500">{activeAsset.sector}</div>
                <h2 className="text-lg sm:text-xl font-semibold text-white truncate">{activeAsset.name} <span className="text-slate-400 font-bold text-sm">{'\u{B7}'} {selectedRealStock}</span></h2>
                <div className="flex items-baseline gap-3 mt-1 flex-wrap">
                  <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-white">{activeQuote.price ? money(activeQuote.price) : 'Loading price\u{2026}'}</span>
                  <span className={delta(priceUp)}>{activeQuote.changePct}</span>
                </div>
              </div>
              <div className={segment + ' self-start shrink-0'}>
                {[['15m', '15 min'], ['1h', '1 hour'], ['day', 'Day']].map(([key, label]) => (
                  <button key={key} onClick={() => chooseRange(key)} className={tabBtn(chartRange === key)}>{label}</button>
                ))}
              </div>
            </div>
            <PriceChart key={selectedRealStock} history={activeQuote.history} symbol={selectedRealStock} session={session} markers={chartMarkers} />
            <div className="mt-3 text-xs text-slate-500">
              {session?.range === '15m' ? 'Last 15 minutes of the simulated market.' : session?.range === '1h' ? 'Last hour of the simulated market.' : "Today's simulated day in India time, 00:00 to 24:00."} A green dot marks a buy and a red x marks a sale. Generated series, not exchange history.
            </div>
          </section>

          {/* Row 3: recent orders */}
          <section className={card + ' p-4 sm:p-5'}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
              <div>
                <h3 className={heading}>Recent orders</h3>
                <p className="text-xs text-slate-500">Select a row to see its charges. Net P/L is after buy and sell charges.</p>
              </div>
              <div className="flex gap-2">
                <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="Search asset" aria-label="Search orders" className="bg-bull-raised border border-bull-line rounded-xl px-3 py-2 text-sm w-full sm:w-48 focus:outline-none focus:border-bull-lime" />
                <select value={historyFilter} onChange={(e) => setHistoryFilter(e.target.value)} aria-label="Filter orders" className="bg-bull-raised border border-bull-line rounded-xl px-3 py-2 text-sm">
                  <option value="ALL">All</option>
                  <option value="BUY">Buys</option>
                  <option value="SELL">Sells</option>
                </select>
              </div>
            </div>
            {!user ? (
              <p className="text-sm text-slate-400 py-6 text-center">Log in to see your orders.</p>
            ) : recentRows.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">{historyLoading ? 'Loading\u{2026}' : 'No orders yet. Your buys and sells will be listed here.'}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-bull-line">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-bull-raised text-slate-400 text-xs">
                    <tr>{['Asset', 'Side', 'Units', 'Price', 'Order value', 'Net P/L', 'Status', 'Date'].map((h) => <th key={h} className="text-left font-bold px-4 py-3">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {recentRows.map((row) => (
                      <Fragment key={row.id}>
                      <tr onClick={() => toggleRow('t:' + row.id)} className="border-t border-bull-line cursor-pointer hover:bg-bull-raised">
                        <td className="px-4 py-3 font-bold">
                          <button type="button" aria-expanded={openRow === 't:' + row.id} className="font-bold cursor-pointer">
                            {row.sym} <span className="text-slate-500">{openRow === 't:' + row.id ? '\u{25BE}' : '\u{25B8}'}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3"><span className={'text-xs font-black px-2 py-0.5 rounded-full ' + (row.side === 'BUY' ? 'bg-emerald-900/50 text-bull-teal' : 'bg-rose-900/50 text-bull-coral')}>{row.side === 'BUY' ? 'Bought' : 'Sold'}</span></td>
                        <td className="px-4 py-3 font-mono">{Number(row.qty)}</td>
                        <td className="px-4 py-3 font-mono">{money(row.price)}</td>
                        <td className="px-4 py-3 font-mono">{money(row.gross)}</td>
                        <td className="px-4 py-3"><NetPnl row={row} net={netById[row.id]} /></td>
                        <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-bull-teal" />Completed</span></td>
                        <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{new Date(row.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}</td>
                      </tr>
                      {openRow === 't:' + row.id && (
                        <tr className="border-t border-bull-line">
                          <td colSpan={8} className="px-4 py-3"><OrderCharges row={row} net={netById[row.id]} /></td>
                        </tr>
                      )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-center text-xs text-slate-500">
            These are illustrative simulated prices and generated chart points, not verified historical exchange data or investment advice. Every company, currency, fund and index here is fictional.
          </p>
        </div>

        {activePanel && (
          <div
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-6"
            onClick={() => setActivePanel(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="sim-scroll relative w-full max-w-[900px] max-h-[82vh] overflow-y-auto bg-bull-surface border border-bull-line rounded-t-2xl sm:rounded-2xl shadow-2xl px-4 sm:px-5 pb-5"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="sticky top-0 z-10 -mx-4 sm:-mx-5 mb-3 flex items-center justify-between gap-3 border-b border-bull-line bg-bull-surface px-4 sm:px-5 py-3">
                <h3 className="text-base font-bold text-white">{{ owned: 'Owned assets', history: 'Order history', report: 'Report card', pending: 'Pending orders' }[activePanel]}</h3>
                <button onClick={() => setActivePanel(null)} className={chip(false)}>Close</button>
              </div>
              {activePanel === 'owned' && (
                <div>
                  <div className="flex justify-end items-center pb-2">
                    <span className="text-xs text-slate-400">
                      Holdings value {money(holdingsValue)}
                    </span>
                  </div>

                  {ownedRows.length === 0 && (
                    <p className="text-xs text-slate-400 py-8 text-center">
                      You do not own anything yet. Pick an asset and place a practice order.
                    </p>
                  )}

                  <div className="divide-y divide-bull-line">
                    {ownedRows.map((row) => (
                      <div key={row.sym} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                        <button
                          onClick={() => openOwnedAsset(row)}
                          className="text-left min-w-0 sm:w-1/3"
                        >
                          <div className="font-black text-sm">{row.sym}</div>
                          <div className="text-xs text-slate-400 truncate">{row.name}</div>
                        </button>

                        <div className="grid grid-cols-3 gap-2 text-xs flex-1">
                          <div>
                            <span className="block text-xs text-slate-500">Units / avg</span>
                            <b className="font-mono">{row.shares}</b>
                            <span className="block text-xs text-slate-400 font-mono">{money(row.avg)}</span>
                          </div>
                          <div>
                            <span className="block text-xs text-slate-500">Price / value</span>
                            <b className="font-mono">{money(row.price)}</b>
                            <span className="block text-xs text-slate-400 font-mono">{money(row.value)}</span>
                          </div>
                          <div>
                            <span className="block text-xs text-slate-500">Profit / loss</span>
                            <b className={'font-mono ' + (row.pnl >= 0 ? 'text-bull-teal' : 'text-bull-coral')}>
                              {(row.pnl >= 0 ? '+' : '-') + money(Math.abs(row.pnl))}
                            </b>
                            <span className={'block text-xs font-mono ' + (row.pnl >= 0 ? 'text-bull-teal' : 'text-bull-coral')}>
                              {(row.pnlPct >= 0 ? '+' : '') + row.pnlPct.toFixed(2) + '%'}
                            </span>
                          </div>
                        </div>

                        <button
                          onClick={() => quickSell(row)}
                          disabled={quoteLoading}
                          className="bg-rose-700 hover:bg-rose-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl disabled:opacity-50 cursor-pointer"
                        >
                          Sell all
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 pt-3">
                    Profit and loss here is before selling charges. Sell all opens the order review so you can see the exact charges first.
                  </p>
                </div>
              )}

              {activePanel === 'pending' && (
                <div data-pending-panel>
                  <div className="pb-1">
                    <span className="text-xs text-slate-400">Practice money only</span>
                  </div>

                  <div className="mt-3 bg-bull-raised border border-bull-line rounded-xl p-3 space-y-3">
                    <div className="text-xs text-slate-300">
                      <b>{activeAsset.name}</b> now {money(activeQuote.price)}. Change the asset from the market list above.
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={orderKind}
                        onChange={(e) => setOrderKind(e.target.value)}
                        className="bg-bull-bg border border-bull-line rounded-xl px-3 py-2 text-xs text-slate-100"
                      >
                        <option value="LIMIT_BUY">Limit buy - buy when price falls to</option>
                        <option value="LIMIT_SELL">Limit sell - sell when price rises to</option>
                        <option value="STOP_LOSS">Stop-loss - sell when price falls to</option>
                        <option value="TAKE_PROFIT">Take-profit - sell when price rises to</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={orderQty}
                        onChange={(e) => setOrderQty(e.target.value)}
                        placeholder="Units"
                        className="bg-bull-bg border border-bull-line rounded-xl px-3 py-2 text-xs text-slate-100"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={orderTrigger}
                        onChange={(e) => setOrderTrigger(e.target.value)}
                        placeholder="Trigger price"
                        className="bg-bull-bg border border-bull-line rounded-xl px-3 py-2 text-xs text-slate-100"
                      />
                    </div>
                    {orderKind === 'LIMIT_BUY' && Number(orderQty) > 0 && Number(orderTrigger) > 0 && (
                      <p className="text-xs text-slate-300">
                        This order will block {money(reserveFor({ sym: selectedRealStock, qty: Number(orderQty), trigger: Number(orderTrigger) }))}. Available cash: {money(availableCash)}.
                      </p>
                    )}
                    <button
                      onClick={placePendingOrder}
                      disabled={orderBusy || !user}
                      className="w-full py-2.5 rounded-xl text-xs font-bold bg-bull-lime text-bull-ink disabled:opacity-50"
                    >
                      {orderBusy ? 'Placing...' : 'Place pending order'}
                    </button>
                    {orderNote && <p className="text-xs text-slate-300">{orderNote}</p>}
                  </div>

                  <div className="mt-4 text-xs font-bold text-slate-400">Open orders</div>
                  {openOrders.length === 0 && <p className="text-xs text-slate-500 py-3">No open orders.</p>}
                  {openOrders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-2 text-xs py-2 border-b border-bull-line">
                      <div>
                        <b>{o.sym}</b>{' '}
                        <span className="text-slate-400">
                          {({ LIMIT_BUY: 'Limit buy', LIMIT_SELL: 'Limit sell', STOP_LOSS: 'Stop-loss', TAKE_PROFIT: 'Take-profit' })[o.kind] || o.kind}
                          {' '}{o.qty} units at {money(o.trigger_price)}
                        </span>
                        <div className="text-xs text-slate-500">
                          Expires {new Date(new Date(o.created_at).getTime() + 86400000).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} India time
                          {o.kind === 'LIMIT_BUY' && (
                            <div className="text-amber-300">{money(reserveFor({ sym: o.sym, qty: Number(o.qty), trigger: Number(o.trigger_price) }))} blocked</div>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => cancelPendingOrder(o.id)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold border border-bull-line text-bull-coral"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}

                  <div className="mt-4 text-xs font-bold text-slate-400">Recent results</div>
                  {orderRows.filter((o) => o.status !== 'OPEN').length === 0 && <p className="text-xs text-slate-500 py-3">Nothing yet.</p>}
                  {orderRows.filter((o) => o.status !== 'OPEN').slice(0, 10).map((o) => (
                    <div key={o.id} className="flex justify-between gap-2 text-xs py-1.5 text-slate-300">
                      <span>{o.sym} {o.kind.replace('_', ' ').toLowerCase()} {o.qty} at {money(o.trigger_price)}</span>
                      <span className={o.status === 'FILLED' ? 'text-bull-teal font-black' : 'text-slate-500'}>
                        {o.status === 'FILLED' ? 'Filled at ' + money(o.fill_price) : (o.note || o.status.toLowerCase())}
                      </span>
                    </div>
                  ))}

                  <p className="text-xs text-slate-500 pt-3">
                    Orders last 24 hours. The server watches the simulated price: when it first meets your trigger, the order fills at that price, even if it happened while you were away. Slippage and practice charges apply. A limit buy blocks the cash it needs, including charges, until it fills, expires or you cancel it. Stop-loss and take-profit orders sell what you own at the time.
                  </p>
                </div>
              )}

              {activePanel === 'report' && (
                <div>
                  <div className="pb-1">
                    <span className="text-xs text-slate-400">Practice money only</span>
                  </div>
                  {reportError && <p className="text-xs text-rose-300 py-4">{reportError}</p>}
                  {reportLoading && !report && <p className="text-xs text-slate-400 py-4">Building your report card...</p>}
                  {report && (
                    <div className="space-y-4 pt-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          ['Realized gain (after charges)', money(report.realizedGain), report.realizedGain >= 0 ? 'text-bull-teal' : 'text-bull-coral'],
                          ['Estimated practice tax', money(report.estimatedTax), 'text-slate-100'],
                          ['Gain after estimated tax', money(report.afterTaxGain), report.afterTaxGain >= 0 ? 'text-bull-teal' : 'text-bull-coral'],
                          ['Charges paid', money(report.chargesPaid), 'text-slate-100'],
                          ['Slippage paid', money(report.slippagePaid), 'text-slate-100'],
                          ['Win rate', report.winRatePct === null ? '-' : report.winRatePct + '% (' + report.wins + 'W / ' + report.losses + 'L)', 'text-slate-100'],
                          ['Average holding time', report.avgHoldDays === null ? '-' : report.avgHoldDays + ' days', 'text-slate-100'],
                          ['Orders', report.trades + ' (' + report.buys + ' buys, ' + report.sells + ' sells)', 'text-slate-100'],
                        ].map(([label, value, color]) => (
                          <div key={label} className="bg-bull-raised border border-bull-line rounded-xl p-3">
                            <div className="text-xs font-semibold text-slate-500">{label}</div>
                            <div className={'text-sm font-black mt-1 font-mono ' + color}>{value}</div>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="bg-bull-raised border border-bull-line rounded-xl p-3">
                          <span className="block text-xs text-slate-500 font-semibold">Best sale</span>
                          <b>{report.best ? report.best.sym + '  +' + money(report.best.gain) : '-'}</b>
                        </div>
                        <div className="bg-bull-raised border border-bull-line rounded-xl p-3">
                          <span className="block text-xs text-slate-500 font-semibold">Worst sale</span>
                          <b>{report.worst ? report.worst.sym + '  -' + money(Math.abs(report.worst.gain)) : '-'}</b>
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        The tax figure is an estimate for learning. It is not taken from your cash. Gains from units held under {report.rates.shortDays} days use an invented {Math.round(report.rates.shortRate * 100)}% rate; longer holds use an invented {Math.round(report.rates.longRate * 100)}% rate; losses are not refunded. Your sells are matched to your earliest buys first.
                        {report.unmatchedQty > 0 ? ' ' + report.unmatchedQty + ' sold units were bought before order history started and are left out.' : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {activePanel === 'history' && (
                <div>
                  <div className="flex justify-end items-center pb-2 gap-3">
                    <div className="flex gap-1.5">
                      {[['ALL', 'All'], ['BUY', 'Buys'], ['SELL', 'Sells']].map(([key, label]) => (
                        <button
                          key={key}
                          onClick={() => setHistoryFilter(key)}
                          className={'text-xs font-bold px-3 py-1.5 rounded-xl ' + (historyFilter === key ? 'bg-bull-lime text-bull-ink' : 'bg-bull-raised text-slate-400 border border-bull-line')}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {historyError && <p className="text-xs text-rose-300 py-4">{historyError}</p>}
                  {historyLoading && historyRows.length === 0 && (
                    <p className="text-xs text-slate-400 py-8 text-center">Loading...</p>
                  )}
                  {!historyLoading && !historyError && historyRows.length === 0 && (
                    <p className="text-xs text-slate-400 py-8 text-center">
                      No orders yet. Your buys and sells will be listed here.
                    </p>
                  )}

                  <div className="divide-y divide-bull-line">
                    {historyRows
                      .filter((row) => historyFilter === 'ALL' || row.side === historyFilter)
                      .slice(0, 100)
                      .map((row) => {
                        const fees = Number(row.fees_total || 0);
                        const gross = Number(row.gross || 0);
                        const cash = row.side === 'BUY' ? gross + fees : gross - fees;
                        const showType =
                          row.trade_type && (row.asset_class === 'equity' || row.asset_class === 'etf');
                        const when = new Date(row.created_at).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        });
                        return (
                          <div key={row.id} className="py-3">
                          <div
                            role="button"
                            tabIndex={0}
                            aria-expanded={openRow === 'h:' + row.id}
                            onClick={() => toggleRow('h:' + row.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleRow('h:' + row.id); } }}
                            className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs items-center cursor-pointer"
                          >
                            <div>
                              <span className={'inline-block text-xs font-black px-2 py-0.5 rounded-md ' + (row.side === 'BUY' ? 'bg-emerald-900/50 text-bull-teal' : 'bg-rose-900/50 text-bull-coral')}>
                                {row.side === 'BUY' ? 'BOUGHT' : 'SOLD'}
                              </span>
                              <div className="font-black text-sm mt-1">{row.sym}</div>
                              <div className="text-xs text-slate-500">{when}</div>
                            </div>
                            <div>
                              <span className="block text-xs text-slate-500">Units at price</span>
                              <b className="font-mono">{Number(row.qty)} @ {money(row.price)}</b>
                            </div>
                            <div>
                              <span className="block text-xs text-slate-500">Order value</span>
                              <b className="font-mono">{money(gross)}</b>
                            </div>
                            <div>
                              <span className="block text-xs text-slate-500">Charges</span>
                              <b className="font-mono">{(fees < 0 ? '-' : '') + money(Math.abs(fees))}</b>
                              {showType && <span className="block text-xs text-slate-400">{row.trade_type}</span>}
                            </div>
                            <div>
                              <span className="block text-xs text-slate-500">
                                {row.side === 'BUY' ? 'Cash paid' : 'Cash received'}
                              </span>
                              <b className="font-mono">{money(cash)}</b>
                              {row.side === 'SELL' && (
                                <span className="block text-xs text-slate-400">Net P/L <NetPnl row={row} net={netById[row.id]} /></span>
                              )}
                            </div>
                          </div>
                          {openRow === 'h:' + row.id && (
                            <div className="mt-2"><OrderCharges row={row} net={netById[row.id]} /></div>
                          )}
                          </div>
                        );
                      })}
                  </div>
                  <p className="text-xs text-slate-500 pt-3">
                    Shows your latest 100 orders. Dividends will appear here once they go live. Trades made before order history started are not listed.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
