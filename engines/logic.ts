
import { clamp } from '../utils/math';

/**
 * Fibonacci Time Zones (Seconds Remaining)
 * Calibrated for 5-minute markets (300s total)
 */
export const FIB_ZONES = [
  { label: 'START / CHOP', min: 229, max: 300, color: 'text-white/30', bg: 'bg-white/5', wr: '50%', pnl: 'Initial', desc: '0-23.6%' },
  { label: 'DEATH', min: 185, max: 229, color: 'text-red-500', bg: 'bg-red-500/10', wr: '64%', pnl: '-$16.89', desc: '23.6-38.2%' },
  { label: 'DANGER', min: 150, max: 185, color: 'text-orange-400', bg: 'bg-orange-500/10', wr: '70%', pnl: '-$5.97', desc: '38.2-50%' },
  { label: 'SWEET SPOT', min: 115, max: 150, color: 'text-emerald-400', bg: 'bg-emerald-500/10', wr: '87.8%', pnl: '+$11.46', desc: '50-61.8%' },
  { label: 'RISK', min: 64, max: 115, color: 'text-yellow-400', bg: 'bg-yellow-500/10', wr: '79%', pnl: 'Neutral', desc: '61.8-78.6%' },
  { label: 'SAFE', min: 0, max: 64, color: 'text-blue-400', bg: 'bg-blue-500/10', wr: '82%', pnl: 'Neutral', desc: '78.6-100%' },
];

export function getFibZone(secondsRemaining: number) {
  return FIB_ZONES.find(z => secondsRemaining >= z.min && secondsRemaining <= z.max) || FIB_ZONES[FIB_ZONES.length - 1];
}

/**
 * Favorite Win Rate % Heatmap Matrix
 * Rows: Favorite Price Bins (0.50-0.54 ... 0.95-0.99)
 * Cols: Time Bin (0 ... 4 mins elapsed for 5m market)
 */
export const PRICE_BINS = [
  "0.50-0.54", "0.55-0.59", "0.60-0.64", "0.65-0.69", "0.70-0.74",
  "0.75-0.79", "0.80-0.84", "0.85-0.89", "0.90-0.94", "0.95-0.99"
];

// Scaled matrix for 5-minute intervals
const WIN_RATE_MATRIX = [
  [52, 54, 57, 56, 47],
  [59, 60, 58, 62, 69],
  [61, 64, 70, 73, 73],
  [63, 75, 79, 74, 78],
  [70, 78, 80, 84, 79],
  [71, 76, 81, 86, 81],
  [71, 78, 87, 90, 87],
  [68, 86, 91, 92, 88],
  [52, 90, 91, 95, 98],
  [63, 70, 90, 97, 99]
];

export function getHeatmapCell(favPrice: number, elapsedMinutes: number) {
  const pIdx = Math.floor((clamp(favPrice, 0.5, 0.999) - 0.5) / 0.05);
  const tIdx = clamp(Math.floor(elapsedMinutes), 0, 4); // Clamped to 4 for 5m market
  const winRate = WIN_RATE_MATRIX[pIdx]?.[tIdx] || 50;
  
  let signal = 'NEUTRAL';
  if (winRate >= 90) signal = 'LOCK';
  else if (winRate >= 85) signal = 'STRONG';
  else if (winRate >= 80) signal = 'EDGE';
  else if (winRate < 60) signal = 'CHAOS';

  return { winRate, pIdx, tIdx, signal };
}
