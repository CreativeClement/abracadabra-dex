"use client";

import { useEffect, useState } from "react";
import { LivePoolChart, type ChartPool } from "./LivePoolChart";

const validAddress = (value: string) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);

export function MultichartsWorkspace() {
  const [charts, setCharts] = useState<ChartPool[]>([]);
  const [columns, setColumns] = useState<2 | 3>(2);
  const [poolAddress, setPoolAddress] = useState("");
  const [symbol, setSymbol] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let saved: ChartPool[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem("abra-multicharts") ?? "[]") as unknown;
      if (Array.isArray(parsed)) saved = parsed.filter((item): item is ChartPool => Boolean(item && typeof item.poolAddress === "string" && validAddress(item.poolAddress) && typeof item.symbol === "string")).slice(0, 9);
    } catch { /* Ignore malformed local preferences. */ }
    const query = new URLSearchParams(window.location.search);
    const requestedPool = query.get("pool") ?? "";
    const requestedSymbol = (query.get("symbol") ?? "TOKEN").slice(0, 16);
    if (validAddress(requestedPool) && !saved.some((item) => item.poolAddress === requestedPool)) saved = [...saved, { poolAddress: requestedPool, symbol: requestedSymbol }].slice(0, 9);
    setCharts(saved);
    setReady(true);
  }, []);

  useEffect(() => { if (ready) localStorage.setItem("abra-multicharts", JSON.stringify(charts)); }, [charts, ready]);

  const add = () => {
    const address = poolAddress.trim();
    if (!validAddress(address)) { setError("Enter a Solana pool address from the screener."); return; }
    if (charts.some((item) => item.poolAddress === address)) { setError("That pool is already on the board."); return; }
    if (charts.length >= 9) { setError("Remove a chart before adding another; the limit is nine."); return; }
    setCharts([...charts, { poolAddress: address, symbol: symbol.trim().slice(0, 16) || "TOKEN" }]);
    setPoolAddress(""); setSymbol(""); setError(null);
  };

  return <div className="space-y-5">
    <div className="launch-card observatory-hero p-6 space-y-2"><div className="text-xs font-mono tracking-[0.25em] uppercase text-launch-cyan">The star map</div><h1 className="text-3xl font-extrabold">Multicharts</h1><p className="text-sm text-slate-300">Up to nine real provider candlestick charts. Prices are historical USD pool candles from GeckoTerminal, refreshed on a one-minute cache. No trade is submitted from this view.</p></div>
    <div className="launch-card p-4 flex flex-wrap gap-2 items-center">
      <input aria-label="Pool address" value={poolAddress} onChange={(event) => setPoolAddress(event.target.value)} placeholder="Paste Solana pool address" className="min-w-[270px] flex-1 rounded-lg border border-white/15 bg-navy-950 px-3 py-2 text-sm" />
      <input aria-label="Chart label" value={symbol} onChange={(event) => setSymbol(event.target.value)} placeholder="Symbol" maxLength={16} className="w-28 rounded-lg border border-white/15 bg-navy-950 px-3 py-2 text-sm" />
      <button onClick={add} className="launch-cta rounded-lg px-4 py-2 text-xs">Add chart</button>
      <div className="ml-auto flex gap-1 text-xs"><button aria-pressed={columns === 2} onClick={() => setColumns(2)} className={`rounded-lg px-2.5 py-2 ${columns === 2 ? "bg-launch-violet text-white" : "bg-navy-950 text-slate-400"}`}>2 × 2</button><button aria-pressed={columns === 3} onClick={() => setColumns(3)} className={`rounded-lg px-2.5 py-2 ${columns === 3 ? "bg-launch-violet text-white" : "bg-navy-950 text-slate-400"}`}>3 × 3</button></div>
    </div>
    {error && <p role="alert" className="text-xs text-rose-200">{error}</p>}
    {charts.length === 0 ? <div className="launch-card p-10 text-center text-slate-400">Your star map is empty. Add a pool from the screener or paste its pool address.</div> : <div className={`grid gap-3 ${columns === 2 ? "lg:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"}`}>{charts.map((pool) => <LivePoolChart key={pool.poolAddress} pool={pool} onRemove={() => setCharts(charts.filter((item) => item.poolAddress !== pool.poolAddress))} />)}</div>}
    <p className="text-[11px] text-slate-500">Charts by <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline">TradingView Lightweight Charts</a>. Market data by GeckoTerminal. Quick buy is disabled until AbraCadabra trading passes public Devnet verification.</p>
  </div>;
}
