"use client";

import { useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { ArrowUpRight, Orbit, RefreshCw, Search, SlidersHorizontal, Star } from "lucide-react";
import { TrueNames } from "./TrueNames";
import { groupMints, ticker, validAddress } from "./mintGroups";
import { FilterDrawer, EMPTY_FILTERS, type ScreenerFilters } from "./FilterDrawer";
import {
  formatMicroPrice,
  parseCompactNumber,
  SCREENER_TIMEFRAMES,
  type ScreenerResponse,
  type ScreenerRow,
  type ScreenerTimeframe,
} from "@/lib/screener";

const providerName = (source: ScreenerResponse["source"]) =>
  source === "dexscreener" ? "DexScreener" : "GeckoTerminal";
const money = (value: number | null) =>
  value === null
    ? "—"
    : `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value)}`;
const change = (value: number | null) =>
  value === null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;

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
  const [inspection, setInspection] = useState<{
    mint: string;
    snapshot: ScreenerResponse;
    origin: string;
  } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [starred, setStarred] = useState(false);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const watchKey = `abra-watchlist:${publicKey?.toBase58() ?? "guest"}`;

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(watchKey) ?? "[]") as unknown;
      setWatchlist(
        Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string") : [],
      );
    } catch {
      setWatchlist([]);
    }
  }, [watchKey]);

  useEffect(() => {
    const timer = setTimeout(() => setSettledSearch(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const query = useMemo(() => {
    const params = new URLSearchParams({ timeframe, sort, page: String(page) });
    if (settledSearch) params.set("search", settledSearch);
    const keys: Array<[keyof ScreenerFilters, string]> = [
      ["minMcap", "min_mcap"],
      ["maxMcap", "max_mcap"],
      ["minLiq", "min_liq"],
      ["minVol", "min_vol"],
      ["minTxns", "min_txns"],
      ["maxAgeHours", "max_age_hours"],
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
    setResponse(null);
    if (query === null) {
      setError("Fix the highlighted numeric filter.");
      setLoading(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const load = async () => {
      try {
        const result = await fetch(`/api/screener?${query}`, { cache: "no-store", signal: controller.signal });
        const payload = await result.json();
        if (!result.ok) throw new Error(payload.error || `Screener returned ${result.status}`);
        if (active) {
          setResponse(payload as ScreenerResponse);
          setError(null);
        }
      } catch (cause) {
        if (active) {
          setResponse(null);
          setError(cause instanceof Error ? cause.message : "Market data unavailable");
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    setLoading(true);
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60_000);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [query, refresh]);

  const toggleWatch = (mint: string) => {
    const next = watchlist.includes(mint) ? watchlist.filter((item) => item !== mint) : [...watchlist, mint];
    setWatchlist(next);
    try {
      localStorage.setItem(watchKey, JSON.stringify(next));
    } catch {
      /* Session-only watchlist. */
    }
  };

  const allRows: ScreenerRow[] = response?.rows ?? [];
  const rows = starred ? allRows.filter((row) => watchlist.includes(row.mintAddress)) : allRows;
  if (inspection) {
    return (
      <TrueNames
        rows={inspection.snapshot.rows}
        provider={providerName(inspection.snapshot.source)}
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
      />
    );
  }
  const counts = new Map<string, number>();
  for (const row of allRows) {
    const symbol = ticker(row.symbol);
    if (!counts.has(symbol)) counts.set(symbol, groupMints(allRows, symbol).length);
  }
  return (
    <div className="space-y-5">
      <div className="launch-card observatory-hero relative flex flex-wrap items-center justify-between gap-5 overflow-hidden p-5 sm:px-7 sm:py-6">
        <div className="observatory-orbit" aria-hidden="true" />
        <div className="relative max-w-2xl">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-launch-cyan">
            <Orbit size={17} />
            {response ? providerName(response.source) : "Solana"} ·{" "}
            {response?.coverage === "curated-solana-pools"
              ? "Selected markets"
              : settledSearch
                ? "Search results"
                : "Trending pools"}
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Solana markets</h1>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            Compare mint addresses with True Names and test exit liquidity before you swap. Listings are
            unverified.
          </p>
        </div>
        <div className="relative flex flex-wrap items-center gap-3">
          <a
            href="/launches"
            className="rounded-xl border border-white/20 px-4 py-3 text-sm font-semibold hover:bg-white/5"
          >
            Launchpad
          </a>
          <a href="/swap" className="launch-cta flex items-center gap-2 rounded-xl px-5 py-3 text-sm">
            Swap <ArrowUpRight size={16} />
          </a>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:flex-nowrap">
          <label className="flex min-w-0 basis-full items-center gap-2 rounded-xl border border-white/15 bg-navy-950 px-3 py-2.5 text-sm sm:basis-72 lg:w-64 lg:basis-auto">
            <Search size={16} className="text-slate-400" />
            <input
              aria-label="Search Solana pools"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Mint, pool, name or symbol"
              className="min-w-0 flex-1 bg-transparent outline-none"
            />
          </label>
          <select
            aria-label="Sort pools"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/15 bg-navy-950 p-2.5 text-xs"
          >
            <option value="trending">
              {response?.coverage === "curated-solana-pools" || settledSearch ? "Relevance" : "Trending"}
            </option>
            <option value="mcap">Market cap</option>
            <option value="volume">Volume</option>
            <option value="liquidity">Liquidity</option>
            <option value="change_24h">24h change</option>
            <option value="newest">Newest</option>
          </select>
          <button
            onClick={() => setShowFilters((open) => !open)}
            aria-expanded={showFilters}
            className="flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-bold hover:text-launch-cyan"
          >
            <SlidersHorizontal size={14} />
            Filters
          </button>
          <button
            aria-pressed={starred}
            title="Limit this page to watched mints"
            onClick={() => setStarred(!starred)}
            className="flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2.5 text-xs font-bold aria-pressed:text-amber-300"
          >
            <Star size={14} />
            Watched
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {SCREENER_TIMEFRAMES.map((period) => (
            <button
              key={period}
              aria-pressed={timeframe === period}
              onClick={() => {
                setTimeframe(period);
                setPage(1);
              }}
              className={`rounded-lg px-2.5 py-2 text-xs font-mono ${timeframe === period ? "bg-launch-cyan text-navy-950 font-bold" : "bg-navy-950 text-slate-400"}`}
            >
              {period}
            </button>
          ))}
          <button
            type="button"
            aria-label="Refresh markets"
            disabled={loading}
            onClick={() => setRefresh((n) => n + 1)}
            className="p-2 text-slate-400 hover:text-white"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <p>
          {response
            ? providerName(response.source) +
              " · " +
              rows.length +
              " pools on this page · fetched " +
              new Date(response.asOf).toLocaleTimeString() +
              " · cached data"
            : loading
              ? "Checking market feeds…"
              : "Feed unavailable"}
        </p>
        <div className="flex items-center gap-2">
          <a className="text-launch-cyan hover:underline" href="/enhanced-data">Token profiles</a>
          <span>Local watchlist</span>
          <WalletMultiButton
            style={{ height: 30, background: "#181f37", fontSize: 12, borderRadius: 8, padding: "0 12px" }}
          >
            {publicKey ? undefined : "Connect wallet"}
          </WalletMultiButton>
        </div>
      </div>
      {showFilters && (
        <FilterDrawer
          value={filters}
          onChange={(next) => {
            setFilters(next);
            setPage(1);
          }}
          venueCounts={response?.venueCounts ?? {}}
        />
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/35 bg-rose-950/20 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}
      <div className="launch-card overflow-x-auto">
        <table className="market-table w-full min-w-[980px] text-left text-xs">
          <thead className="border-b border-white/10 bg-navy-950/70 text-slate-400 uppercase tracking-wide">
            <tr>
              <th className="p-3">Watch</th>
              <th className="p-3">Token / pool</th>
              <th className="p-3">Venue</th>
              <th className="p-3 text-right">Price</th>
              <th className="p-3 text-right">MCap</th>
              <th className="p-3 text-right">Volume</th>
              <th className="p-3 text-right">Liquidity</th>
              <th className="p-3 text-right">Change</th>
              <th className="p-3 text-right">Txns</th>
              <th className="p-3 text-right">Trade</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map((row) => (
              <tr key={row.poolAddress} className="hover:bg-white/[0.035]">
                <td className="p-3">
                  <button
                    aria-label={`${watchlist.includes(row.mintAddress) ? "Remove" : "Add"} ${row.symbol} ${watchlist.includes(row.mintAddress) ? "from" : "to"} watchlist`}
                    onClick={() => toggleWatch(row.mintAddress)}
                    className={`text-xl ${watchlist.includes(row.mintAddress) ? "text-amber-300" : "text-slate-500"}`}
                  >
                    {watchlist.includes(row.mintAddress) ? "★" : "☆"}
                  </button>
                </td>
                <td className="p-3">
                  <div className="mb-1 max-w-[320px] truncate font-bold text-white">
                    <bdi>{row.symbol}</bdi> <bdi className="font-normal text-slate-400">{row.name}</bdi>
                  </div>
                  <a
                    className="font-mono text-[11px] text-launch-cyan hover:underline"
                    href={
                      response?.source === "dexscreener"
                        ? `https://dexscreener.com/solana/${row.poolAddress}`
                        : `https://www.geckoterminal.com/solana/pools/${row.poolAddress}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {row.mintAddress.slice(0, 6)}…{row.mintAddress.slice(-5)} ↗
                  </a>
                  <a
                    className="ml-2 whitespace-nowrap text-[11px] text-launch-violet hover:underline"
                    href={`/multicharts?pool=${encodeURIComponent(row.poolAddress)}&symbol=${encodeURIComponent(row.symbol)}`}
                  >
                    Chart +
                  </a>
                  <a
                    className="ml-2 whitespace-nowrap text-[11px] text-launch-cyan hover:underline"
                    href={`/exit-lab?mint=${encodeURIComponent(row.mintAddress)}`}
                  >
                    Test exit →
                  </a>
                  {response &&
                    !!counts.get(ticker(row.symbol)) &&
                    validAddress(row.mintAddress) &&
                    validAddress(row.poolAddress) && (
                      <button
                        id={"tn-open-" + row.poolAddress}
                        type="button"
                        className="ml-2 whitespace-nowrap rounded border border-launch-cyan/30 px-2 py-1 text-[11px] text-launch-cyan hover:bg-launch-cyan/10"
                        onClick={(event) => {
                          setInspection({
                            mint: row.mintAddress,
                            snapshot: response,
                            origin: event.currentTarget.id,
                          });
                          window.scrollTo(0, 0);
                        }}
                      >
                        True Names
                        {(counts.get(ticker(row.symbol)) ?? 0) > 1
                          ? " · " + counts.get(ticker(row.symbol)) + " mints"
                          : ""}
                      </button>
                    )}
                </td>
                <td className="p-3">
                  <span className="rounded-md border border-white/15 px-2 py-1 text-slate-200">
                    {row.venueName}
                  </span>
                  {/raydium/i.test(row.venueName) && (
                    <a href={"/launches?tab=locks&pool="+row.poolAddress} className="mt-2 block whitespace-nowrap text-[11px] text-violet-300 hover:underline">Check LP vault →</a>
                  )}
                  <a className="mt-2 block whitespace-nowrap text-[11px] text-launch-cyan hover:underline" href={`/enhanced-data?network=mainnet-beta&mint=${encodeURIComponent(row.mintAddress)}`}>Token profile →</a>
                </td>
                <td className="p-3 text-right font-mono">{formatMicroPrice(row.priceUsd)}</td>
                <td className="p-3 text-right font-mono">{money(row.marketCapUsd)}</td>
                <td className="p-3 text-right font-mono">{money(row.volumeUsd)}</td>
                <td className="p-3 text-right font-mono">{money(row.liquidityUsd)}</td>
                <td
                  className={`p-3 text-right font-mono ${row.changePct === null ? "text-slate-500" : row.changePct >= 0 ? "text-launch-buy" : "text-launch-sell"}`}
                >
                  {change(row.changePct)}
                </td>
                <td className="p-3 text-right font-mono">{row.txns?.toLocaleString() ?? "—"}</td>
                <td className="p-3 text-right">
                  <a
                    className="inline-flex items-center gap-1 rounded-lg border border-launch-cyan/30 px-3 py-2 font-semibold text-launch-cyan hover:bg-launch-cyan/10"
                    href={`/swap?mint=${encodeURIComponent(row.mintAddress)}`}
                  >
                    Swap <ArrowUpRight size={13} />
                  </a>
                </td>
              </tr>
            ))}
            {!loading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-400">
                  {starred
                    ? "No watched mints on this page. Turn off Watched to see all results."
                    : "No pools matched. Try a mint address or clear the filters."}
                </td>
              </tr>
            )}
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-400">
                  Reading public market data…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          {response
            ? `Page ${response.page} · ${providerName(response.source)} · refreshed ${new Date(response.asOf).toLocaleTimeString()}`
            : "No market data loaded"}
        </span>
        <div className="flex gap-2">
          <button
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
            className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            disabled={page >= 10 || !response || response.hasNextPage === false || loading}
            onClick={() => setPage(page + 1)}
            className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
