
import { Candle, MacdResult, HeikenAshiCandle } from '../types';

export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

export function computeSessionVwap(candles: Candle[]): number | null {
  if (!candles.length) return null;
  let pv = 0;
  let v = 0;
  for (const c of candles) {
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * c.volume;
    v += c.volume;
  }
  return v === 0 ? null : pv / v;
}

export function computeVwapSeries(candles: Candle[]): (number | null)[] {
  return candles.map((_, i) => computeSessionVwap(candles.slice(0, i + 1)));
}

export function computeRsi(closes: number[], period: number): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses += -diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  return clamp(100 - 100 / (1 + avgGain / avgLoss), 0, 100);
}

export function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

export function slopeLast(values: number[], points: number): number | null {
  if (values.length < points) return null;
  const slice = values.slice(-points);
  return (slice[slice.length - 1] - slice[0]) / (points - 1);
}

function ema(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let prev = values[0];
  for (let i = 1; i < values.length; i += 1) {
    prev = values[i] * k + prev * (1 - k);
  }
  return prev;
}

export function computeMacd(closes: number[], fast: number, slow: number, signal: number): MacdResult | null {
  if (closes.length < slow + signal) return null;
  const macdSeries: number[] = [];
  for (let i = 0; i < closes.length; i += 1) {
    const sub = closes.slice(0, i + 1);
    const f = ema(sub, fast);
    const s = ema(sub, slow);
    if (f !== null && s !== null) macdSeries.push(f - s);
  }
  const macdLine = macdSeries[macdSeries.length - 1];
  const signalLine = ema(macdSeries, signal);
  if (signalLine === null) return null;
  const hist = macdLine - signalLine;
  const prevHist = macdSeries.length >= 2 ? macdSeries[macdSeries.length - 2] - (ema(macdSeries.slice(0, -1), signal) || 0) : null;
  return { macd: macdLine, signal: signalLine, hist, histDelta: prevHist !== null ? hist - prevHist : null };
}

export function computeHeikenAshi(candles: Candle[]): HeikenAshiCandle[] {
  const ha: HeikenAshiCandle[] = [];
  for (let i = 0; i < candles.length; i += 1) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const prev = ha[i - 1];
    const haOpen = prev ? (prev.open + prev.close) / 2 : (c.open + c.close) / 2;
    ha.push({
      open: haOpen,
      high: Math.max(c.high, haOpen, haClose),
      low: Math.min(c.low, haOpen, haClose),
      close: haClose,
      isGreen: haClose >= haOpen,
      body: Math.abs(haClose - haOpen)
    });
  }
  return ha;
}

export function countConsecutive(ha: HeikenAshiCandle[]) {
  if (!ha.length) return { color: null, count: 0 };
  const target = ha[ha.length - 1].isGreen ? "green" : "red";
  let count = 0;
  for (let i = ha.length - 1; i >= 0; i--) {
    if ((ha[i].isGreen ? "green" : "red") !== target) break;
    count++;
  }
  return { color: target, count };
}

// --- STATS FOR BOLLINGER BANDS ---

export function computeStandardDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const squareDiffs = values.map(v => Math.pow(v - avg, 2));
  const avgSquareDiff = squareDiffs.reduce((a, b) => a + b, 0) / values.length;
  return Math.sqrt(avgSquareDiff);
}

export function computeBollingerBands(values: number[], period: number = 20, multiplier: number = 2) {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  const smaVal = sma(slice, period);
  const stdDev = computeStandardDeviation(slice);
  
  if (smaVal === null) return null;
  
  return {
    upper: smaVal + (stdDev * multiplier),
    middle: smaVal,
    lower: smaVal - (stdDev * multiplier)
  };
}
