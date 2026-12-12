"use client";

import { useEffect, useRef, useState } from "react";
import type { IChartApi, ISeriesApi } from "lightweight-charts";

export interface ChartPool { poolAddress: string; symbol: string }
interface Candle { time: number; open: number; high: number; low: number; close: number }

export function LivePoolChart({ pool, onRemove }: { pool: ChartPool; onRemove: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const latestCandlesRef = useRef<Candle[]>([]);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [asOf, setAsOf] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const result = await fetch(`/api/ohlcv?pool=${encodeURIComponent(pool.poolAddress)}`, { cache: "no-store" });
        const data = await result.json();
        if (!result.ok) throw new Error(data.error ?? `Chart returned ${result.status}`);
        if (active) { setCandles(data.candles as Candle[]); setAsOf(data.asOf); setError(null); }
      } catch (cause) {
        if (active) { setCandles([]); setError(cause instanceof Error ? cause.message : "Chart unavailable"); }
      }
    };
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => { active = false; clearInterval(timer); };
  }, [pool.poolAddress]);

  useEffect(() => {
    let active = true;
    let observer: ResizeObserver | null = null;
    void import("lightweight-charts").then(({ CandlestickSeries, ColorType, createChart }) => {
      if (!active || !containerRef.current) return;
      const container = containerRef.current;
      const chart = createChart(container, {
        width: container.clientWidth,
        height: container.clientHeight,
        layout: { background: { type: ColorType.Solid, color: "#0B1120" }, textColor: "#94A3B8" },
        grid: { vertLines: { color: "#1E293B" }, horzLines: { color: "#1E293B" } },
        timeScale: { timeVisible: true, secondsVisible: false },
      });
      chartRef.current = chart;
      seriesRef.current = chart.addSeries(CandlestickSeries, { upColor: "#10B981", downColor: "#F43F5E", borderVisible: false, wickUpColor: "#10B981", wickDownColor: "#F43F5E" });
      if (latestCandlesRef.current.length) {
        seriesRef.current.setData(latestCandlesRef.current.map((bar) => ({ ...bar, time: bar.time as import("lightweight-charts").UTCTimestamp })));
        chart.timeScale().fitContent();
      }
      observer = new ResizeObserver(() => chart.applyOptions({ width: container.clientWidth, height: container.clientHeight }));
      observer.observe(container);
    });
    return () => { active = false; observer?.disconnect(); chartRef.current?.remove(); chartRef.current = null; seriesRef.current = null; };
  }, []);

  useEffect(() => {
    latestCandlesRef.current = candles;
    if (!chartRef.current || !seriesRef.current || !candles.length) return;
    // The chart has one candlestick series; update only with real provider candles.
    seriesRef.current.setData(candles.map((bar) => ({ ...bar, time: bar.time as import("lightweight-charts").UTCTimestamp })));
    chartRef.current.timeScale().fitContent();
  }, [candles]);

  return <section className="launch-card min-h-[290px] resize-y overflow-hidden p-3 flex flex-col gap-2">
    <div className="flex items-center justify-between gap-2 text-xs"><div className="font-bold text-white">{pool.symbol} <span className="font-mono text-slate-500">{pool.poolAddress.slice(0, 6)}…</span></div><button onClick={onRemove} aria-label={`Remove ${pool.symbol} chart`} className="text-slate-400 hover:text-white">Remove ×</button></div>
    <div ref={containerRef} className="h-[220px] min-h-[180px] w-full flex-1" />
    {error ? <p className="text-[11px] text-rose-200">{error}</p> : <p className="text-[11px] text-slate-500">{candles.length ? `${candles.length} real USD candles · GeckoTerminal · refreshed ${asOf ? new Date(asOf).toLocaleTimeString() : "now"}` : "Loading provider candles…"}</p>}
    <div className="flex gap-1.5 text-[11px]">{[0.1, 0.5, 1, 5].map((sol) => <button key={sol} disabled title="Quick buy needs verified Devnet trading" className="rounded border border-white/10 px-2 py-1 text-slate-500 cursor-not-allowed">{sol} SOL</button>)}</div>
  </section>;
}
