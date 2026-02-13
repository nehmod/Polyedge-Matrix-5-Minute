
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Clock, Activity, Globe, ShieldAlert, Target, Flame, AlertTriangle, Layers, Crosshair, Radar, CircleDollarSign, ExternalLink, Zap, Lock, BarChart3, TrendingUp, Download, Archive, X, Check,
  Trash2, Upload, Play, Eye, Radio, RefreshCw, Volume2, VolumeX, AlertOctagon, Skull, Search
} from 'lucide-react';
import { 
  AreaChart, Area, YAxis, XAxis, CartesianGrid, ResponsiveContainer, ReferenceLine, Tooltip, LineChart, Line, ComposedChart
} from 'recharts';
import { DashboardState, WSMessage, ArchiveItem } from './types';
import { CONFIG } from './constants';
import * as Fetcher from './services/dataFetcher';
import * as Logic from './engines/logic';
import * as MathUtils from './utils/math';

const FULL_PRICE_BINS = Array.from({ length: 20 }, (_, i) => {
  const start = i * 0.05;
  return {
    label: `${start.toFixed(2)}-${(start + 0.049).toFixed(2)}`,
    min: start,
    max: start + 0.05
  };
}).reverse();

const computeMatrixState = (history: any[]) => {
  const minuteStats = Array.from({ length: 5 }, (_, i) => ({
    minute: i,
    up: { high: -Infinity, low: Infinity, close: null as number | null },
    down: { high: -Infinity, low: Infinity, close: null as number | null }
  }));

  history.forEach(h => {
    const mIdx = Math.floor(h.elapsedMin);
    if (mIdx >= 0 && mIdx < 5) {
      if (h.up > 0) {
        minuteStats[mIdx].up.high = Math.max(minuteStats[mIdx].up.high, h.up);
        minuteStats[mIdx].up.low = Math.min(minuteStats[mIdx].up.low, h.up);
        minuteStats[mIdx].up.close = h.up;
      }
      if (h.down > 0) {
        minuteStats[mIdx].down.high = Math.max(minuteStats[mIdx].down.high, h.down);
        minuteStats[mIdx].down.low = Math.min(minuteStats[mIdx].down.low, h.down);
        minuteStats[mIdx].down.close = h.down;
      }
    }
  });

  return FULL_PRICE_BINS.map(bin => {
    const slices = minuteStats.map(stat => {
      let upType = 'none';
      if (stat.up.close !== null) {
        const isClose = stat.up.close >= bin.min && stat.up.close < bin.max;
        const inRange = stat.up.high >= bin.min && stat.up.low < bin.max;
        if (isClose) upType = 'close';
        else if (inRange) {
          const isHighBin = stat.up.high >= bin.min && stat.up.high < bin.max;
          const isLowBin = stat.up.low >= bin.min && stat.up.low < bin.max;
          if (isHighBin) upType = 'high';
          else if (isLowBin) upType = 'low';
          else upType = 'range';
        }
      }

      let downType = 'none';
      if (stat.down.close !== null) {
        const isClose = stat.down.close >= bin.min && stat.down.close < bin.max;
        const inRange = stat.down.high >= bin.min && stat.down.low < bin.max;
        if (isClose) downType = 'close';
        else if (inRange) {
          const isHighBin = stat.down.high >= bin.min && stat.down.high < bin.max;
          const isLowBin = stat.down.low >= bin.min && stat.down.low < bin.max;
          if (isHighBin) downType = 'high';
          else if (isLowBin) downType = 'low';
          else downType = 'range';
        }
      }
      return { minute: stat.minute, upType, downType };
    });
    return { bin, slices };
  });
};

const App: React.FC = () => {
  const [state, setState] = useState<DashboardState>({
    lastPrice: null,
    candles: [],
    indicators: { vwap: null, vwapSlope: null, vwapDist: null, rsi: null, rsiSlope: null, macd: null },
    market: {
      data: null,
      prices: { up: null, down: null },
      status: 'offline',
      timeLeft: null,
      isArchived: false
    },
    prediction: { adjustedUp: 0.5, adjustedDown: 0.5 },
    priceHistory: []
  });

  const [archive, setArchive] = useState<ArchiveItem[]>(() => {
    try {
      const saved = localStorage.getItem('polyedge_archive');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [showArchive, setShowArchive] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  
  const wsRef = useRef<any>(null);
  const syncLock = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    localStorage.setItem('polyedge_archive', JSON.stringify(archive));
  }, [archive]);

  const archiveSession = (currentState: DashboardState) => {
    if (!currentState.market.data || currentState.priceHistory.length < 5) return;
    if (archive.find(a => a.id === currentState.market.data?.id)) return;
    const finalMatrix = computeMatrixState(currentState.priceHistory);
    const archiveItem: ArchiveItem = {
      id: currentState.market.data.id,
      slug: currentState.market.data.slug,
      date: new Date().toISOString(),
      ticks: currentState.priceHistory.map(h => [h.timestamp, h.elapsedMin, h.up, h.down]),
      matrixState: finalMatrix,
      finalPrices: currentState.market.prices
    };
    setArchive(prev => [archiveItem, ...prev]); 
  };

  const syncMarketData = async () => {
    if (syncLock.current) return;
    syncLock.current = true;
    
    try {
      const market = await Fetcher.fetchActiveMarket();
      
      if (market) {
        const [up, down] = await Promise.all([
          Fetcher.fetchClobPrice(market.clobTokenIds[0]),
          Fetcher.fetchClobPrice(market.clobTokenIds[1])
        ]);
        
        setState(prev => {
          const isNewMarket = prev.market.data && prev.market.data.id !== market.id;
          const settlementMs = new Date(market.endDate!).getTime();
          const timeLeftMin = (settlementMs - Date.now()) / 60_000;

          if (isNewMarket && !prev.market.isArchived) archiveSession(prev);

          return {
            ...prev,
            market: {
              ...prev.market,
              data: market,
              prices: { up: up ?? prev.market.prices.up, down: down ?? prev.market.prices.down },
              timeLeft: timeLeftMin,
              status: 'connected',
              isArchived: isNewMarket ? false : prev.market.isArchived
            },
            priceHistory: isNewMarket ? [] : prev.priceHistory
          };
        });

        if (wsRef.current && (wsRef.current as any)._marketId !== market.id) {
          wsRef.current.close();
          wsRef.current = null;
        }

        if (!wsRef.current) {
          const newWs = Fetcher.createMarketWebSocket(market.clobTokenIds, (msg: WSMessage) => {
            if (msg.asset_id && msg.price) {
              const isUp = msg.asset_id === market.clobTokenIds[0];
              const p = parseFloat(msg.price);
              setState(s => ({...s, market: { ...s.market, prices: isUp ? { ...s.market.prices, up: p } : { ...s.market.prices, down: p }, status: 'connected' }}));
            }
          }, (st) => {
            // Only downgrade status if we don't have a stable market
            setState(s => {
               if (s.market.data && st !== 'connected') return s;
               return { ...s, market: { ...s.market, status: st } };
            });
          });
          (newWs as any)._marketId = market.id;
          wsRef.current = newWs;
        }
      } else {
         setState(s => ({ ...s, market: { ...s.market, status: 'reconnecting' } }));
      }
    } catch (e) { 
      setState(s => ({ ...s, market: { ...s.market, status: 'error' } }));
    } finally { 
      syncLock.current = false; 
    }
  };

  useEffect(() => {
    syncMarketData();
    const ticker = setInterval(() => {
      setState(s => {
        const now = Date.now();
        if (!s.market.data) return s;

        const settlementMs = new Date(s.market.data.endDate!).getTime();
        const remaining = (settlementMs - now) / 60_000;
        
        // Rollover: Start looking for new market when < 1 second left
        if (remaining <= 0.01) {
          if (!syncLock.current) syncMarketData();
          return { ...s, market: { ...s.market, timeLeft: remaining } };
        }
        
        const elapsed = Math.max(0, 5 - remaining);
        const up = s.market.prices.up || 0;
        const down = s.market.prices.down || 0;

        // Record tick every second if we have a stable connection
        const newHistory = s.market.status === 'connected' 
          ? [...s.priceHistory, { up, down, timestamp: now, elapsedMin: elapsed }]
          : s.priceHistory;

        return {
          ...s,
          market: { ...s.market, timeLeft: remaining },
          priceHistory: newHistory
        };
      });
    }, 1000);

    const pollTicker = setInterval(() => {
      if ((state.market.status !== 'connected' || !state.market.data) && !syncLock.current) {
        syncMarketData();
      }
    }, 3000);

    const priceTicker = setInterval(async () => {
      if (state.market.data && !syncLock.current) {
        const [up, down] = await Promise.all([
          Fetcher.fetchClobPrice(state.market.data.clobTokenIds[0]),
          Fetcher.fetchClobPrice(state.market.data.clobTokenIds[1])
        ]);
        if (up !== null || down !== null) {
          setState(s => ({
            ...s, 
            market: { 
              ...s.market, 
              prices: { up: up ?? s.market.prices.up, down: down ?? s.market.prices.down },
              status: 'connected'
            }
          }));
        }
      }
    }, CONFIG.pollIntervalMs);

    return () => { clearInterval(ticker); clearInterval(pollTicker); clearInterval(priceTicker); };
  }, [state.market.data, state.market.status]);

  const isReviewMode = !!viewingId;
  const reviewItem = useMemo(() => archive.find(a => a.id === viewingId), [viewingId, archive]);
  const activeMarket = isReviewMode && reviewItem ? { prices: reviewItem.finalPrices, timeLeft: 0, status: 'ARCHIVED' as const, data: { slug: reviewItem.slug, targetPrice: 0 } } : state.market;
  
  const freqData = useMemo(() => isReviewMode && reviewItem ? reviewItem.matrixState : computeMatrixState(state.priceHistory), [state.priceHistory, isReviewMode, reviewItem]);
  const pathData = useMemo(() => {
    const hist = isReviewMode && reviewItem ? reviewItem.ticks.map(t => ({ elapsedMin: t[1], up: t[2], down: t[3] })) : state.priceHistory;
    return hist.map((h, i) => {
      const isDownFav = h.down > h.up;
      const series = hist.slice(0, i+1).map(x => isDownFav ? x.down : x.up);
      const bands = MathUtils.computeBollingerBands(series, 20, 2);
      return { time: h.elapsedMin.toFixed(1), up: h.up, down: h.down, bbUpper: bands?.upper, bbLower: bands?.lower };
    });
  }, [state.priceHistory, isReviewMode, reviewItem]);

  const secondsRemaining = Math.max(0, Math.floor((activeMarket.timeLeft || 0) * 60));
  const currentFib = Logic.getFibZone(secondsRemaining);
  const favPrice = Math.max(activeMarket.prices.up || 0, activeMarket.prices.down || 0);
  const { winRate, pIdx, tIdx, signal: edgeSignal } = Logic.getHeatmapCell(favPrice, Math.max(0, 5 - (activeMarket.timeLeft || 0)));

  const statusColor = state.market.status === 'connected' ? 'text-emerald-400' : state.market.status === 'reconnecting' ? 'text-amber-400 animate-pulse' : 'text-red-400';
  const statusLabel = state.market.status === 'connected' ? 'LIVE' : state.market.status === 'reconnecting' ? 'SEARCHING' : 'OFFLINE';

  return (
    <div className={`min-h-screen p-3 md:p-5 space-y-3 max-w-[1500px] mx-auto animate-in fade-in duration-700 relative ${isReviewMode ? 'bg-[#0f0a14]' : ''}`}>
      <header className={`flex flex-col md:flex-row items-center justify-between gap-4 border-b pb-3 transition-colors duration-500 ${isReviewMode ? 'border-purple-900/50' : 'border-white/5'}`}>
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(0,0,0,0.3)] relative transition-colors duration-500 ${isReviewMode ? 'bg-purple-600 shadow-purple-500/20' : 'bg-blue-600 shadow-blue-500/20'}`}>
            {isReviewMode ? <Radio className="text-white animate-pulse" size={18} /> : <Flame className="text-white" size={18} />}
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tighter text-white uppercase italic">PolyEdge <span className={`${isReviewMode ? 'text-purple-400' : 'text-blue-500'}`}>{isReviewMode ? 'ARCHIVE' : 'MATRIX'}</span></h1>
            <p className="text-[8px] text-white/30 font-black uppercase tracking-[0.2em] leading-none mt-1">BTC 5M PULSE ENGINE • V4.6</p>
          </div>
        </div>

        <div className="flex gap-2">
          <StatusBadge icon={<Target size={11}/>} label="STRIKE" value={state.market.data?.targetPrice ? `$${state.market.data.targetPrice.toLocaleString()}` : '--'} color="text-white" />
          <StatusBadge icon={<Clock size={11}/>} label="TIME" value={isReviewMode ? "FINISHED" : `${secondsRemaining}s`} color={isReviewMode ? "text-purple-400" : currentFib.color} />
          <StatusBadge icon={state.market.status === 'reconnecting' ? <Search size={11}/> : <Activity size={11}/>} label="STATUS" value={isReviewMode ? "REVIEW" : statusLabel} color={isReviewMode ? "text-purple-400" : statusColor} />
        </div>
      </header>

      <main className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-12 gap-3">
          <section className={`md:col-span-3 border rounded-xl p-4 relative flex flex-col justify-center min-h-[130px] transition-all duration-500 ${currentFib.label === 'SWEET SPOT' ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/20 shadow-[0_0_40px_rgba(16,185,129,0.1)]' : 'bg-white/[0.02] border-white/10'}`}>
            <h3 className="text-[9px] font-black text-white/30 uppercase tracking-[0.4em] flex items-center gap-2 mb-1"><Crosshair size={12} className="text-blue-500" /> REGIME</h3>
            <p className={`text-2xl lg:text-3xl font-black tracking-tighter uppercase italic leading-tight ${currentFib.color}`}>{currentFib.label}</p>
            <div className="mt-3 space-y-1.5">
                <div className="flex justify-between items-end">
                  <span className="text-[8px] font-black text-white/20 uppercase tracking-widest">EXPECTED WR</span>
                  <span className={`text-[10px] font-black uppercase tracking-widest ${currentFib.color}`}>{currentFib.wr}</span>
                </div>
                <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                  <div className={`h-full transition-all duration-1000 ${currentFib.color.replace('text-', 'bg-')}`} style={{ width: `${(1 - secondsRemaining / 300) * 100}%` }}></div>
                </div>
            </div>
          </section>

          <section className="md:col-span-3 border rounded-xl p-4 bg-white/[0.02] border-white/10 flex flex-col justify-center min-h-[130px]">
             <h3 className="text-[9px] font-black text-white/30 uppercase tracking-[0.4em] mb-1 flex items-center gap-2"><Zap size={12} className="text-emerald-400" /> FLIP RISK</h3>
             <p className={`text-3xl lg:text-4xl font-black tracking-tighter uppercase italic leading-tight ${winRate < 60 ? 'text-red-500' : 'text-emerald-400'}`}>{100 - winRate}%</p>
             <div className="mt-2 space-y-1.5">
                <div className="flex justify-between items-end"><span className="text-[8px] font-black text-white/20 uppercase tracking-widest">SIGNAL</span><span className="text-[8px] font-black text-white uppercase tracking-widest">{edgeSignal}</span></div>
                <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden"><div className={`h-full ${winRate < 60 ? 'bg-red-500' : 'bg-emerald-500'} transition-all duration-500`} style={{width: `${100 - winRate}%`}}></div></div>
             </div>
          </section>

          <section className="md:col-span-6 bg-white/[0.02] border border-white/10 rounded-xl p-3 grid grid-cols-12 gap-3 min-h-[130px]">
             <div className="col-span-5"><OddsDisplay label="UP (YES)" price={activeMarket.prices.up} color="emerald" active={(activeMarket.prices.up || 0) > (activeMarket.prices.down || 0)} /></div>
             <div className="col-span-2 flex flex-col items-center justify-center space-y-2">
                <div className="h-full w-2 bg-white/5 rounded-full relative overflow-hidden"><div className="absolute bottom-0 w-full bg-white/20 transition-all duration-500" style={{ height: `${Math.max(0, ((activeMarket.prices.up || 0) + (activeMarket.prices.down || 0) - 1) * 500)}%` }}></div></div>
                <div className="text-[7px] font-black text-white/20 uppercase tracking-widest text-center">VIG</div>
             </div>
             <div className="col-span-5"><OddsDisplay label="DOWN (NO)" price={activeMarket.prices.down} color="red" active={(activeMarket.prices.down || 0) > (activeMarket.prices.up || 0)} /></div>
          </section>
        </div>

        <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-3">
          <section className="lg:col-span-6 bg-white/[0.03] border border-white/10 rounded-xl p-3 shadow-xl flex flex-col min-h-[240px]">
            <h3 className="text-[9px] font-black text-white/30 uppercase tracking-[0.3em] flex items-center gap-2 mb-3"><Layers size={13} className="text-blue-500" /> 5m PULSE HEATMAP</h3>
            <div className="flex-1 space-y-0.5">
              <div className="grid grid-cols-6 gap-0.5">
                <div className="col-span-1"></div>
                {Array.from({length: 5}).map((_, i) => (
                  <div key={i} className={`text-[7px] font-bold text-center uppercase tracking-tighter ${i === tIdx ? 'text-blue-500' : 'text-white/20'}`}>{i}m</div>
                ))}
              </div>
              {Logic.PRICE_BINS.map((bin, rowIdx) => (
                <div key={bin} className="grid grid-cols-6 gap-0.5">
                  <div className={`text-[7px] font-bold flex items-center uppercase tracking-tighter pr-1 truncate ${rowIdx === pIdx ? 'text-blue-500' : 'text-white/20'}`}>{bin}</div>
                  {Array.from({length: 5}).map((_, colIdx) => {
                    const isActive = rowIdx === pIdx && colIdx === tIdx;
                    const { winRate: wr } = Logic.getHeatmapCell(0.5 + rowIdx * 0.05, colIdx);
                    return <div key={colIdx} className={`h-4 rounded-[1px] flex items-center justify-center text-[6px] font-bold transition-all relative ${isActive ? 'ring-1 ring-blue-400 z-10 scale-105' : ''}`} style={{ backgroundColor: `rgba(${wr > 75 ? '16, 185, 129' : '239, 68, 68'}, ${isActive ? 0.9 : 0.2})`, color: isActive ? '#fff' : 'rgba(255,255,255,0.4)' }}>{wr}</div>;
                  })}
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 bg-white/[0.03] border border-white/10 rounded-xl p-4 shadow-xl flex flex-col justify-between">
            <div>
              <h3 className="text-[8px] font-black text-white/30 uppercase tracking-[0.3em] mb-6">FIBONACCI TIME RULER (300s → 0s)</h3>
              <div className="relative h-12 mb-6 mx-5 mt-4">
                 <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1 bg-white/5 rounded-full overflow-hidden">
                    <div className={`h-full transition-all duration-1000 ${isReviewMode ? 'bg-purple-500' : 'bg-blue-500'}`} style={{ width: `${(1 - secondsRemaining / 300) * 100}%` }}></div>
                 </div>
                 {Logic.FIB_ZONES.map((zone) => (
                   <div key={zone.label} className="absolute top-0 bottom-0 flex flex-col items-center -translate-x-1/2" style={{ left: `${(1 - zone.max / 300) * 100}%` }}>
                     <div className="h-full w-[1px] bg-white/10 relative group">
                        <div className={`absolute top-0 -translate-y-full mb-2 text-[8px] font-black uppercase whitespace-nowrap ${zone.color}`}>{zone.label}</div>
                     </div>
                   </div>
                 ))}
                 <div className="absolute top-0 bottom-0 flex flex-col items-center -translate-x-1/2" style={{ left: `100%` }}><div className="h-full w-[1px] bg-red-500/30"><div className="absolute top-0 -translate-y-full mb-2 text-[8px] font-black text-red-500 uppercase">SETTLE</div></div></div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-auto">
               <RegimeDetail label="PHASE PNL" value={currentFib.pnl} color={currentFib.color} />
               <RegimeDetail label="ELAPSED MIN" value={`${(5 - (activeMarket.timeLeft || 0)).toFixed(1)}m`} color="text-blue-500" />
            </div>
          </section>
        </div>

        <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-3">
          <section className="bg-white/[0.03] border border-white/10 rounded-xl p-4 shadow-xl min-h-[400px] flex flex-col">
            <h3 className="text-[9px] font-black text-white/30 uppercase tracking-[0.3em] mb-4 flex items-center gap-2"><BarChart3 size={12} className="text-blue-500" /> PRICE RESONANCE MATRIX</h3>
            <div className="flex-1 space-y-[2px] overflow-hidden flex flex-col justify-center">
              {freqData.map((row: any, i: number) => (
                <div key={i} className="w-full flex items-center gap-2 h-4 px-1">
                  <div className="flex-1 h-full grid grid-cols-5 gap-[1px]">
                    {row.slices.map((s: any) => <div key={s.minute} className={`h-full rounded-[1px] ${s.upType === 'close' ? 'bg-emerald-500' : s.upType === 'range' ? 'bg-emerald-500/20' : 'bg-white/5'}`} />)}
                  </div>
                  <div className="w-14 text-center text-[9px] font-mono font-bold text-white/30">{row.bin.label.split('-')[0]}</div>
                  <div className="flex-1 h-full grid grid-cols-5 gap-[1px]">
                    {row.slices.map((s: any) => <div key={s.minute} className={`h-full rounded-[1px] ${s.downType === 'close' ? 'bg-red-500' : s.downType === 'range' ? 'bg-red-500/20' : 'bg-white/5'}`} />)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white/[0.03] border border-white/10 rounded-xl p-4 shadow-xl min-h-[400px] flex flex-col">
            <h3 className="text-[9px] font-black text-white/30 uppercase tracking-[0.3em] mb-4 flex items-center gap-2"><TrendingUp size={12} className="text-emerald-500" /> DUAL PATH ANALYTICS</h3>
            <div className="flex-1 min-h-0">
               <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={pathData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                    <XAxis dataKey="time" type="number" domain={[0, 5]} tick={{fontSize: 9, fill: '#666'}} stroke="#ffffff10" />
                    <YAxis domain={[0, 1]} tick={{fontSize: 9, fill: '#666'}} stroke="#ffffff10" />
                    <Tooltip contentStyle={{backgroundColor: '#000', borderColor: '#333', fontSize: '12px'}} />
                    <Area type="monotone" dataKey="bbUpper" stroke="none" fill="#10b981" fillOpacity={0.05} />
                    <Line type="monotone" dataKey="up" stroke="#10b981" strokeWidth={2} dot={false} name="UP" />
                    <Line type="monotone" dataKey="down" stroke="#ef4444" strokeWidth={2} dot={false} name="DOWN" />
                  </ComposedChart>
               </ResponsiveContainer>
            </div>
          </section>
        </div>
      </main>

      <footer className="bg-white/5 border border-white/10 rounded-xl p-3 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2 text-[9px] font-black text-white/20 uppercase tracking-widest"><Globe size={11} className="text-blue-500" /> FEED: BTC_5M_ROUTING_V4.6</div>
          <div className="flex items-center gap-2 text-[9px] font-black text-white/20 uppercase tracking-widest"><ShieldAlert size={11} className="text-amber-500" /> SIGNAL: {edgeSignal}</div>
        </div>
        <div className="flex items-center gap-3">
           <button onClick={() => setShowArchive(!showArchive)} className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest flex items-center gap-2 border ${archive.length > 0 ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/10 text-white/40'}`}><Archive size={11} /> DVR ({archive.length})</button>
           <a href={`https://polymarket.com/event/${state.market.data?.slug}`} target="_blank" className="bg-blue-600/20 text-blue-400 border border-blue-500/30 px-5 py-1.5 rounded-lg text-[9px] font-black uppercase flex items-center gap-2">TRADE <ExternalLink size={11} /></a>
        </div>
      </footer>
    </div>
  );
};

const OddsDisplay = ({ label, price, color, active }: any) => {
  const map = color === 'emerald' ? { text: 'text-emerald-400', border: 'border-emerald-500/20', bg: 'bg-emerald-500/5' } : { text: 'text-red-400', border: 'border-red-500/20', bg: 'bg-red-500/5' };
  return (
    <div className={`relative flex flex-col items-center justify-center p-4 rounded-xl border transition-all h-full ${active ? map.border + ' ' + map.bg : 'border-white/5 bg-white/[0.01]'}`}>
      <p className={`text-[8px] font-black uppercase mb-1 tracking-[0.2em] ${active ? map.text : 'text-white/20'}`}>{label}</p>
      <p className={`text-3xl lg:text-4xl font-black tracking-tighter mono ${active ? map.text : 'text-white/40'}`}>{price !== null ? `${(price * 100).toFixed(0)}¢` : '--'}</p>
    </div>
  );
};

const StatusBadge = ({ icon, label, value, color }: any) => (
  <div className="flex items-center gap-2.5 bg-white/5 border border-white/10 px-3 py-1.5 rounded-lg">
    <span className={color}>{icon}</span>
    <div className="text-left">
      <p className="text-[7px] font-black text-white/20 uppercase tracking-widest leading-none mb-0.5">{label}</p>
      <p className={`text-[9px] font-black leading-none ${color}`}>{value}</p>
    </div>
  </div>
);

const RegimeDetail = ({ label, value, color }: any) => (
  <div className="bg-white/5 p-2 rounded-lg border border-white/5 flex-1 text-center">
    <p className="text-[7px] font-black text-white/20 uppercase mb-0.5">{label}</p>
    <p className={`text-xs font-black tracking-tight ${color}`}>{value}</p>
  </div>
);

export default App;
