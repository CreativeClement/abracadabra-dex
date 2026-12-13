"use client";

import { useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import exampleRows from "./true-names-example.json";
import { TrueNames } from "./TrueNames";
import { groupMints, ticker, validAddress } from "./mintGroups";
import { FilterDrawer, EMPTY_FILTERS, type ScreenerFilters } from "./FilterDrawer";
import { formatMicroPrice, parseCompactNumber, SCREENER_TIMEFRAMES, type ScreenerResponse, type ScreenerRow, type ScreenerTimeframe } from "@/lib/screener";

const money = (value: number | null) => value === null ? "—" : `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value)}`;
const change = (value: number | null) => value === null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;

export function ScreenerTable() {
  const { publicKey } = useWallet();
  const [timeframe, setTimeframe] = useState<ScreenerTimeframe>("24h");
  const [sort, setSort] = useState("trending");
  const [search, setSearch] = useState("");
  const [settledSearch, setSettledSearch] = useState("");
  const [filters, setFilters] = useState<ScreenerFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [response, setResponse] = useState<ScreenerResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Keep mint labels and liquidity fixed while the screener refreshes.
  const [inspection, setInspection] = useState<{ mint: string; snapshot: ScreenerResponse; origin: string } | null>(null);
  const [example, setExample] = useState(false);
  const [exampleWatch, setExampleWatch] = useState<string[]>([exampleRows[3].mintAddress]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const watchKey = `abra-watchlist:${publicKey?.toBase58() ?? "guest"}`;

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(watchKey) ?? "[]") as unknown;
      setWatchlist(Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : []);
    } catch { setWatchlist([]); }
  }, [watchKey]);

  useEffect(() => {
    const timer = setTimeout(() => setSettledSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useMemo(() => {
    const params = new URLSearchParams({ timeframe, sort, page: String(page) });
    if (settledSearch) params.set("search", settledSearch);
    const keys: Array<[keyof ScreenerFilters, string]> = [
      ["minMcap", "min_mcap"], ["maxMcap", "max_mcap"], ["minLiq", "min_liq"],
      ["minVol", "min_vol"], ["minTxns", "min_txns"], ["maxAgeHours", "max_age_hours"],
    ];
    for (const [key, param] of keys) {
      const value = filters[key] as string;
      if (value) {
        const parsed = parseCompactNumber(value);
        if (parsed === null) return null;
        params.set(param, String(parsed));
      }
    }
    for (const venue of filters.venues) params.append("venues[]", venue);
    return params.toString();
  }, [timeframe, sort, page, settledSearch, filters]);

  useEffect(() => {
    if (query === null) { setError("Fix the highlighted numeric filter."); setLoading(false); return; }
    let active = true;
    const load = async () => {
      try {
        const result = await fetch(`/api/screener?${query}`, { cache: "no-store" });
        const payload = await result.json();
        if (!result.ok) throw new Error(payload.error || `Screener returned ${result.status}`);
        if (active) { setResponse(payload as ScreenerResponse); setError(null); }
      } catch (cause) {
        if (active) { setResponse(null); setError(cause instanceof Error ? cause.message : "Market data unavailable"); }
      } finally { if (active) setLoading(false); }
    };
    setLoading(true);
    void load();
    const timer = setInterval(() => void load(), 20_000);
    return () => { active = false; clearInterval(timer); };
  }, [query]);

  const toggleWatch = (mint: string) => {
    const next = watchlist.includes(mint) ? watchlist.filter((item) => item !== mint) : [...watchlist, mint];
    setWatchlist(next);
    try { localStorage.setItem(watchKey, JSON.stringify(next)); } catch { /* Session-only watchlist. */ }
  };

  const rows: ScreenerRow[] = response?.rows ?? [];
  if (example) {
    return <TrueNames
      sample
      rows={exampleRows}
      initialMint={exampleRows[0].mintAddress}
      watchlist={exampleWatch}
      onWatch={(mint) => setExampleWatch((prev) =>
        prev.includes(mint) ? prev.filter((item) => item !== mint) : [...prev, mint]
      )}
      onBack={() => {
        setExample(false);
        requestAnimationFrame(() => document.getElementById("tn-example")?.focus());
      }}
    />;
  }
  if (inspection) {
    return <TrueNames
      rows={inspection.snapshot.rows}
      asOf={inspection.snapshot.asOf}
      initialMint={inspection.mint}
      watchlist={watchlist}
      onWatch={toggleWatch}
      onBack={() => {
        setInspection(null);
        requestAnimationFrame(() => {
          const source = document.getElementById(inspection.origin);
          if (source) source.focus();
          else window.scrollTo(0, 0);
        });
      }}
    />;
  }
  const counts = new Map<string, number>();
  for (const row of rows) {
    const symbol = ticker(row.symbol);
    if (!counts.has(symbol)) counts.set(symbol, groupMints(rows, symbol).length);
  }
  return (
    <div className="space-y-5">
      <div className="launch-card observatory-hero p-6 space-y-3">
        <div className="text-xs font-mono uppercase tracking-[0.25em] text-launch-cyan">The constellation scanner</div>
        <h1 className="text-3xl font-extrabold">Follow the markets. Check the source.</h1>
        <p className="max-w-3xl text-sm text-slate-300">Real Solana pool data from GeckoTerminal's public feed. Search queries its Solana pool index; browsing shows its current trending page. This read-only screener does not verify a token or enable trading. Results are cached for one minute.</p>
        <button
          type="button"
          id="tn-example"
          className="rounded-lg border border-launch-cyan/35 px-3 py-2 text-xs font-bold text-launch-cyan hover:bg-launch-cyan/10"
          onClick={() => { setExample(true); window.scrollTo(0, 0); }}
        >
          Try True Names with sample tokens
        </button>
      </div>
      <div className="launch-card p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2 items-center">
          <input aria-label="Search Solana pools" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search mint, pool, name, symbol" className="rounded-lg border border-white/15 bg-navy-950 px-3 py-2 text-sm w-56" />
          <select aria-label="Sort pools" value={sort} onChange={(event) => setSort(event.target.value)} className="rounded-lg border border-white/15 bg-navy-950 px-3 py-2 text-sm">
            <option value="trending">Trending</option><option value="mcap">Market cap</option><option value="volume">Volume</option><option value="liquidity">Liquidity</option><option value="change_24h">24h change</option><option value="newest">Newest</option>
          </select>
          <button onClick={() => setShowFilters((open) => !open)} aria-expanded={showFilters} className="rounded-lg border border-launch-cyan/35 px-3 py-2 text-xs font-bold text-launch-cyan">{showFilters ? "Hide filters" : "Filters"}</button>
        </div>
        <div className="flex gap-1.5">{SCREENER_TIMEFRAMES.map((period) => <button key={period} onClick={() => { setTimeframe(period); setPage(1); }} className={`rounded-lg px-2.5 py-1.5 text-xs font-mono ${timeframe === period ? "bg-launch-cyan text-navy-950 font-bold" : "bg-navy-950 text-slate-400"}`}>{period}</button>)}</div>
      </div>
      {showFilters && <FilterDrawer value={filters} onChange={(next) => { setFilters(next); setPage(1); }} venueCounts={response?.venueCounts ?? {}} />}
      {error && <div role="alert" className="rounded-xl border border-rose-400/35 bg-rose-950/20 p-4 text-sm text-rose-200">{error}</div>}
      <div className="launch-card overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="border-b border-white/10 bg-navy-950/70 text-slate-400 uppercase tracking-wide"><tr><th className="p-3">Watch</th><th className="p-3">Token / pool</th><th className="p-3">Venue</th><th className="p-3 text-right">Price</th><th className="p-3 text-right">MCap</th><th className="p-3 text-right">Volume</th><th className="p-3 text-right">Liquidity</th><th className="p-3 text-right">Change</th><th className="p-3 text-right">Txns</th><th className="p-3 text-right">Bundle</th></tr></thead>
          <tbody className="divide-y divide-white/5">
            {rows.map((row) => <tr key={row.poolAddress} className="hover:bg-white/[0.035]">
              <td className="p-3"><button aria-label={`${watchlist.includes(row.mintAddress) ? "Remove" : "Add"} ${row.symbol} ${watchlist.includes(row.mintAddress) ? "from" : "to"} watchlist`} onClick={() => toggleWatch(row.mintAddress)} className={`text-xl ${watchlist.includes(row.mintAddress) ? "text-amber-300" : "text-slate-500"}`}>{watchlist.includes(row.mintAddress) ? "★" : "☆"}</button></td>
              <td className="p-3"><div className="font-bold text-white">{row.symbol} <span className="font-normal text-slate-400">{row.name}</span></div><a className="font-mono text-[11px] text-launch-cyan hover:underline" href={`https://www.geckoterminal.com/solana/pools/${encodeURIComponent(row.poolAddress)}`} target="_blank" rel="noopener noreferrer">{row.mintAddress.slice(0, 6)}…{row.mintAddress.slice(-5)} ↗</a><a className="ml-2 text-[11px] text-launch-violet hover:underline" href={`/multicharts?pool=${encodeURIComponent(row.poolAddress)}&symbol=${encodeURIComponent(row.symbol)}`}>Chart +</a><a className="ml-2 text-[11px] text-launch-cyan hover:underline" href={`/exit-lab?mint=${encodeURIComponent(row.mintAddress)}`}>Test exit →</a>
                {response && !!counts.get(ticker(row.symbol)) && validAddress(row.mintAddress) && validAddress(row.poolAddress) && (
                  <button
                    id={"tn-open-" + row.poolAddress}
                    type="button"
                    className="ml-2 rounded border border-launch-cyan/30 px-2 py-1 text-[11px] text-launch-cyan hover:bg-launch-cyan/10"
                    onClick={(event) => {
                      setInspection({ mint: row.mintAddress, snapshot: response, origin: event.currentTarget.id });
                      window.scrollTo(0, 0);
                    }}
                  >
                    True Names{(counts.get(ticker(row.symbol)) ?? 0) > 1 ? " · " + counts.get(ticker(row.symbol)) + " mints" : ""}
                  </button>
                )}
              </td>
              <td className="p-3"><span className="rounded-md border border-white/15 px-2 py-1 text-slate-200">{row.venueName}</span></td>
              <td className="p-3 text-right font-mono">{formatMicroPrice(row.priceUsd)}</td><td className="p-3 text-right font-mono">{money(row.marketCapUsd)}</td><td className="p-3 text-right font-mono">{money(row.volumeUsd)}</td><td className="p-3 text-right font-mono">{money(row.liquidityUsd)}</td><td className={`p-3 text-right font-mono ${row.changePct === null ? "text-slate-500" : row.changePct >= 0 ? "text-launch-buy" : "text-launch-sell"}`}>{change(row.changePct)}</td><td className="p-3 text-right font-mono">{row.txns?.toLocaleString() ?? "—"}</td><td className="p-3 text-right text-slate-500" title="No verified holder indexer">Unknown</td>
            </tr>)}
            {!loading && !error && rows.length === 0 && <tr><td colSpan={10} className="p-8 text-center text-slate-400">No pools matched this search and filter. Try a mint address or clear filters.</td></tr>}
            {loading && rows.length === 0 && <tr><td colSpan={10} className="p-8 text-center text-slate-400">Reading public market data…</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-400"><span>{response ? `Page ${response.page} · Provider: GeckoTerminal · refreshed ${new Date(response.asOf).toLocaleTimeString()}` : "No market data loaded"}</span><div className="flex gap-2"><button disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={page >= 10 || rows.length === 0} onClick={() => setPage(page + 1)} className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
    </div>
  );
}
