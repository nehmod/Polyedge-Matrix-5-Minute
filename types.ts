
export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface WSMessage {
  type: string;
  asset_id?: string;
  price?: string;
  event_type?: string;
  [key: string]: any;
}

export interface Market {
  id: string;
  slug: string;
  question: string;
  clobTokenIds: string[];
  image?: string;
  targetPrice?: number;
  endDate?: string;
  outcomePrices?: string[];
}

export interface OrderBookSummary {
  bestBid: number | null;
  bestAsk: number | null;
  spread: number | null;
}

export interface MacdResult {
  macd: number;
  signal: number;
  hist: number;
  histDelta: number | null;
}

export interface HeikenAshiCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  isGreen: boolean;
  body: number;
}

export interface DashboardState {
  lastPrice: number | null;
  candles: Candle[];
  indicators: {
    vwap: number | null;
    vwapSlope: number | null;
    vwapDist: number | null;
    rsi: number | null;
    rsiSlope: number | null;
    macd: MacdResult | null;
  };
  market: {
    data: Market | null;
    prices: { up: number | null; down: number | null };
    status: 'connected' | 'reconnecting' | 'error' | 'offline';
    timeLeft: number | null;
    isArchived: boolean; // NEW: Prevents data loss during rollover
  };
  prediction: {
    adjustedUp: number;
    adjustedDown: number;
  };
  priceHistory: { up: number; down: number; timestamp: number; elapsedMin: number }[];
}

export interface ArchiveItem {
  id: string;
  slug: string;
  date: string;
  ticks: number[][];
  matrixState: any; 
  finalPrices: { up: number | null; down: number | null };
}
