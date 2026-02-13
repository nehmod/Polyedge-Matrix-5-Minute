
import { Market, WSMessage, Candle } from '../types';

const GAMMA_API_MARKETS = 'https://gamma-api.polymarket.com/markets';
const CLOB_API = 'https://clob.polymarket.com';
const WS_URL = 'wss://ws-subscriptions-clob.polymarket.com/ws/market';

const CORS_PROXIES = [
  (url: string) => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
  (url: string) => `https://corsproxy.io/?${encodeURIComponent(url)}`,
];

const robustFetch = async (url: string, timeoutMs = 8000) => {
  const cacheBust = `${url}${url.includes('?') ? '&' : '?'}_cb=${Date.now()}`;
  
  const doFetch = async (target: string, isProxy = false) => {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(target, { 
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'Accept': 'application/json' }
      });
      clearTimeout(id);
      if (!response.ok) return null;
      
      const json = await response.json();
      if (isProxy && json && typeof json.contents === 'string') {
        try {
          return JSON.parse(json.contents);
        } catch {
          return null;
        }
      }
      return json;
    } catch (e) {
      clearTimeout(id);
      return null;
    }
  };

  let data = await doFetch(cacheBust);
  if (data) return data;

  for (const proxyFn of CORS_PROXIES) {
    data = await doFetch(proxyFn(cacheBust), true);
    if (data) return data;
  }
  return null;
};

export const fetchActiveMarket = async (excludeId?: string): Promise<Market | null> => {
  try {
    const now = Date.now();
    const nowSec = Math.floor(now / 1000);
    
    // Boundaries for 5m markets
    const currentBoundary = Math.floor(nowSec / 300) * 300;
    const nextBoundary = currentBoundary + 300;

    const targetSlugs = [
      `btc-updown-5m-${currentBoundary}`,
      `btc-updown-5m-${nextBoundary}`,
      `btc-updown-5m-${nextBoundary + 300}`
    ];

    const allQueries = [
      ...targetSlugs.map(slug => `${GAMMA_API_MARKETS}?slug=${slug}`),
      `${GAMMA_API_MARKETS}?search=btc-updown-5m&active=true&closed=false&limit=10`,
      `${GAMMA_API_MARKETS}?series_id=10368&active=true&closed=false&limit=10`
    ];

    const rawResults = await Promise.all(allQueries.map(q => robustFetch(q)));
    
    let candidates: any[] = [];
    rawResults.forEach(res => {
      if (!res) return;
      if (Array.isArray(res)) candidates = [...candidates, ...res];
      else if (res.id) candidates.push(res);
    });

    const validMarkets = candidates.filter((m: any) => {
      if (!m || (excludeId && m.id === excludeId)) return false;
      const slug = (m.slug || "").toLowerCase();
      if (!slug.includes('btc-updown-5m')) return false;

      const endDate = new Date(m.endDate || m.end_date_iso).getTime();
      // Drift Resilience: Allow markets that ended up to 30s ago in case local clock is fast
      return endDate > (now - 30000) && !m.closed;
    });

    validMarkets.sort((a: any, b: any) => 
      new Date(a.endDate || a.end_date_iso).getTime() - new Date(b.endDate || b.end_date_iso).getTime()
    );

    const market = validMarkets[0];
    if (!market) return null;

    let tokenIds: string[] = [];
    const rawTokens = market.clobTokenIds || market.clob_token_ids;
    try {
      tokenIds = typeof rawTokens === 'string' ? JSON.parse(rawTokens) : rawTokens;
      if (!Array.isArray(tokenIds) || tokenIds.length < 2) return null;
    } catch (e) { return null; }

    const extractTarget = (q: string) => {
      const match = q.replace(/,/g, '').match(/\$([0-9.]+)/);
      return match ? parseFloat(match[1]) : undefined;
    };

    return {
      id: market.id,
      slug: market.slug,
      question: market.question,
      clobTokenIds: tokenIds,
      image: market.image,
      targetPrice: extractTarget(market.question),
      endDate: market.endDate || market.end_date_iso,
      outcomePrices: market.outcomePrices || market.outcome_prices
    };
  } catch (error) {
    return null;
  }
};

export const fetchClobPrice = async (tokenId: string): Promise<number | null> => {
  const url = `${CLOB_API}/price?token_id=${tokenId}&side=buy`;
  const data = await robustFetch(url, 3000);
  return data && data.price ? parseFloat(data.price) : null;
};

export const createMarketWebSocket = (
  tokenIds: string[], 
  onMessage: (data: WSMessage) => void,
  onStatusChange?: (status: 'connected' | 'reconnecting' | 'error' | 'offline') => void
) => {
  let ws: WebSocket | null = null;
  let heartbeatInterval: number | null = null;
  let reconnectTimeout: number | null = null;
  let attempt = 0;
  let isManuallyClosed = false;

  const connect = () => {
    if (isManuallyClosed) return;
    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        attempt = 0;
        onStatusChange?.('connected');
        if (tokenIds.length > 0) {
          ws?.send(JSON.stringify({ type: 'subscribe', assets_ids: tokenIds }));
        }
        heartbeatInterval = window.setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 8000);
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong' || data.type === 'subscription_succeeded' || data === 'PONG') return;
          const events = Array.isArray(data) ? data : [data];
          events.forEach(e => {
            if (e.asset_id && e.price) onMessage(e);
          });
        } catch (e) {}
      };
      ws.onclose = () => {
        if (heartbeatInterval) clearInterval(heartbeatInterval);
        if (!isManuallyClosed) {
          onStatusChange?.('reconnecting');
          const delay = Math.min(1000 * Math.pow(1.5, attempt), 10000);
          attempt++;
          reconnectTimeout = window.setTimeout(connect, delay);
        }
      };
      ws.onerror = () => { onStatusChange?.('error'); };
    } catch (err) { onStatusChange?.('error'); }
  };
  connect();
  return {
    close: () => {
      isManuallyClosed = true;
      if (heartbeatInterval) clearInterval(heartbeatInterval);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) {
        ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null;
        ws.close();
      }
    }
  };
};
