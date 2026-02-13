
export const CONFIG = {
  symbol: "BTCUSDT",
  binanceBaseUrl: "https://api.binance.com",
  gammaBaseUrl: "https://gamma-api.polymarket.com",
  clobBaseUrl: "https://clob.polymarket.com",
  pollIntervalMs: 1000,
  candleWindowMinutes: 15,
  vwapSlopeLookbackMinutes: 5,
  rsiPeriod: 14,
  rsiMaPeriod: 14,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  polymarket: {
    seriesId: "10368", // Updated for 5m BTC Pulse
    seriesSlug: "btc-updown-5m", // Updated slug pattern
    upOutcomeLabel: "Up",
    downOutcomeLabel: "Down",
    liveDataWsUrl: "wss://ws-live-data.polymarket.com"
  },
  chainlink: {
    btcUsdAggregator: "0xc907E116054Ad103354f2D350FD2514433D57F6f",
    rpcUrl: "https://polygon-rpc.com"
  }
};
