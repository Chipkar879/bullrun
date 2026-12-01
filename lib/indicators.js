// lib/indicators.js
// Chart indicators. Pure functions. Each returns one value per input, null until ready.

export function ema(values, period = 20) {
  const out = values.map(() => null);
  if (values.length < period) return out;
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i += 1) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

// Relative Strength Index with Wilder smoothing.
export function rsi(values, period = 14) {
  const out = values.map(() => null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const d = values[i] - values[i - 1];
    gain += Math.max(0, d);
    loss += Math.max(0, -d);
  }
  gain /= period;
  loss /= period;
  const score = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss));
  out[period] = score();
  for (let i = period + 1; i < values.length; i += 1) {
    const d = values[i] - values[i - 1];
    gain = (gain * (period - 1) + Math.max(0, d)) / period;
    loss = (loss * (period - 1) + Math.max(0, -d)) / period;
    out[i] = score();
  }
  return out;
}

// Nearest turning points around the latest price. A swing high is a candle whose high is the
// highest of the `wing` candles on both sides (a swing low is the mirror image).
export function supportResistance(candles, wing = 3) {
  if (!candles.length) return { support: null, resistance: null };
  const last = candles[candles.length - 1].close;
  const highs = [];
  const lows = [];
  for (let i = wing; i < candles.length - wing; i += 1) {
    const near = candles.slice(i - wing, i + wing + 1);
    if (near.every((c) => c.high <= candles[i].high)) highs.push(candles[i].high);
    if (near.every((c) => c.low >= candles[i].low)) lows.push(candles[i].low);
  }
  const below = [...lows, ...highs].filter((v) => v < last);
  const above = [...highs, ...lows].filter((v) => v > last);
  return {
    support: below.length ? Math.max(...below) : null,
    resistance: above.length ? Math.min(...above) : null,
  };
}
