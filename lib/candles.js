// lib/candles.js
// Builds candles, volume and the line series for one asset. Pure functions.
// priceAt(ms) comes from the price engine. Volume is invented, like the prices.

const MIN = 60000;
const HOUR = 3600000;
const DAY = 86400000;
const IST = 19800000;

export const CHART_RANGES = {
  '15m': { span: 15 * MIN, candle: MIN, sample: 15000, line: 15000 },
  '1h': { span: HOUR, candle: 2 * MIN, sample: 15000, line: MIN },
  day: { span: DAY, candle: 15 * MIN, sample: 15000, line: 5 * MIN },
  '1w': { span: 7 * DAY, candle: 2 * HOUR, sample: MIN, line: HOUR },
  '1m': { span: 30 * DAY, candle: 8 * HOUR, sample: MIN, line: 4 * HOUR },
};

// Extra candles before the visible window, so EMA and RSI are ready at the left edge.
export const WARMUP = 35;

const floorIst = (t, step) => Math.floor((t + IST) / step) * step - IST;

export function chartWindow(range, now) {
  const cfg = CHART_RANGES[range];
  if (range === 'day') {
    const start = floorIst(now, DAY);
    return { start, end: start + DAY };
  }
  const end = floorIst(now, cfg.candle) + cfg.candle;
  return { start: end - cfg.span, end };
}

// How many 15-second engine ticks are needed (plus 6 hours for the price walk to settle).
export function ticksNeeded(range, now) {
  const { start } = chartWindow(range, now);
  return Math.ceil((now - (start - WARMUP * CHART_RANGES[range].candle)) / 15000) + 1440;
}

const PER_MINUTE = { high: 4000, mid: 1500, low: 500 };

function unit(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function buildChart({ range, now, priceAt, sym, liq, vol, newsTimes = [] }) {
  const cfg = CHART_RANGES[range];
  const { start, end } = chartWindow(range, now);
  const candles = [];
  // Typical size of one candle's move, used to give bigger moves more volume.
  const typical = (vol || 0.0008) * Math.sqrt(cfg.candle / 15000);

  for (let t = start - WARMUP * cfg.candle; t <= now; t += cfg.candle) {
    const stop = Math.min(t + cfg.candle - 1, now);
    const open = priceAt(t);
    let high = open;
    let low = open;
    for (let s = t + cfg.sample; s < stop; s += cfg.sample) {
      const p = priceAt(s);
      if (p > high) high = p;
      if (p < low) low = p;
    }
    const close = priceAt(stop);
    high = Math.max(high, close);
    low = Math.min(low, close);

    const move = open > 0 ? (high - low) / open : 0;
    const done = Math.max(0.02, Math.min(1, (now - t) / cfg.candle));
    const busy = 0.5 + unit(`vol:${sym}:${range}:${t}`) + Math.min(2.5, move / (typical || 1)) * 0.6;
    const news = newsTimes.some((n) => n >= t && n < t + cfg.candle) ? 1.6 : 1;
    const volume = Math.round((PER_MINUTE[liq] || PER_MINUTE.mid) * (cfg.candle / MIN) * busy * news * done);

    candles.push({ time: Math.floor(t / 1000), open, high, low, close, volume });
  }

  const line = [];
  for (let t = start; t < now; t += cfg.line) line.push({ time: Math.floor(t / 1000), close: priceAt(t) });
  line.push({ time: Math.floor(now / 1000), close: priceAt(now) });

  return {
    range,
    start: Math.floor(start / 1000),
    end: Math.floor(end / 1000),
    candleSeconds: cfg.candle / 1000,
    candles,
    line,
  };
}
