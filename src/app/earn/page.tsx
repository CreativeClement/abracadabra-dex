"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronRight, Droplets, Landmark, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { venues, projectedGain, type EarnFeed, type EarnRow } from "@/lib/earn";

const compact = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  });
const pct = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
const money = (n: number | null) =>
  n === null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const control =
  "rounded-xl border border-white/15 bg-[#0a1123] px-3 py-2.5 text-sm text-slate-100 focus-visible:outline-launch-cyan";
const tab =
  "inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition";
const active = "bg-launch-cyan/15 text-launch-cyan";
const inactive = "text-slate-300 hover:bg-white/5";
const target = { target: "_blank", rel: "noopener noreferrer" };

function Profile({ row }: { row: EarnRow }) {
  const [amount, setAmount] = useState("1000"),
    [days, setDays] = useState(90);
  const info = venues[row.venue],
    lp = info.kind === "pool";
  const gain = projectedGain(Number(amount), row.apy, days);
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-400">{info.name}</div>
          <h2 className="mt-1 break-all text-xl font-semibold">{row.symbol}</h2>
        </div>
        <strong className="shrink-0 text-xl font-semibold tabular-nums text-teal-300">
          {pct(row.apy)} <small className="text-xs">APY</small>
        </strong>
      </div>
      {row.meta && <p className="mt-1 text-sm text-slate-300">{row.meta}</p>}
      <dl className="my-4 grid grid-cols-3 gap-2 border-y border-white/10 py-4 text-xs text-slate-400">
        {[
          ["Base APY", pct(row.base)],
          ["Rewards APY", pct(row.incentives)],
          ["30d mean", pct(row.mean)],
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd className="mt-1 font-mono text-sm text-white">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="rounded-2xl border border-launch-violet/20 bg-gradient-to-br from-launch-violet/10 to-launch-cyan/5 p-4">
        <label className="block text-sm text-slate-300">
          Position value in USD
          <input
            className={control + " mt-2 block w-full font-mono text-lg"}
            type="number"
            min="0.01"
            step="any"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <div className="my-3 grid grid-cols-3 rounded-xl bg-navy-950 p-1">
          {[30, 90, 365].map((d) => (
            <button
              key={d}
              aria-pressed={d === days}
              className={tab + " " + (d === days ? active : inactive)}
              onClick={() => setDays(d)}
            >
              {d}d
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-300">Illustrative earnings over {days} days</div>
        <output className="block break-all text-2xl font-semibold tracking-tight text-launch-cyan">
          {money(gain)}
        </output>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          {gain === null
            ? "Enter a positive USD value."
            : "Assumes constant prices and APY. Excludes LP divergence losses, transaction costs and exit fees."}
        </p>
      </div>
      <div className="my-4 flex gap-2 text-xs leading-relaxed text-slate-300">
        <ShieldAlert className="mt-0.5 shrink-0 text-amber-300" size={16} />
        <p>
          {lp
            ? "Price divergence can leave you with less than holding both tokens. Concentrated pools may earn no fees outside the chosen range."
            : "Liquid staking tokens can trade below their SOL value. Validator performance, protocol failures and unstaking delays affect outcomes."}
        </p>
      </div>
      <details className="mb-4 text-xs text-slate-300">
        <summary className="cursor-pointer text-slate-200">Source and underlying mints</summary>
        {row.mints.length ? (
          row.mints.map((m, i) => (
            <code key={i} className="mt-2 block break-all">
              {m}
            </code>
          ))
        ) : (
          <p className="mt-2">Mint addresses unavailable.</p>
        )}
        <a
          {...target}
          className="mt-3 inline-flex items-center gap-1 text-launch-cyan"
          href={"https://defillama.com/yields/pool/" + row.id}
        >
          View DefiLlama record <ArrowUpRight size={14} />
        </a>
      </details>
      <a
        {...target}
        href={info.href}
        className="launch-cta flex items-center justify-center gap-2 rounded-xl py-3 text-sm"
      >
        Visit {info.name}
        <ArrowUpRight size={17} />
      </a>
      <p className="mt-2 text-center text-xs text-slate-400">
        External provider. Verify the asset and terms there.
      </p>
    </>
  );
}

export default function Earn() {
  const [feed, setFeed] = useState<EarnFeed | null>(null),
    [refresh, setRefresh] = useState(0),
    [loading, setLoading] = useState(true),
    [failure, setFailure] = useState(false);
  const [kind, setKind] = useState<"pool" | "stake">("pool"),
    [search, setSearch] = useState(""),
    [provider, setProvider] = useState(""),
    [sort, setSort] = useState<"tvl" | "apy" | "mean">("tvl");
  const [selected, pick] = useState(""),
    [count, setCount] = useState(12);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    let alive = true;
    const c = new AbortController();
    setLoading(true);
    setFailure(false);
    fetch("/api/earn", { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const next = (await r.json()) as EarnFeed;
        if (!Array.isArray(next.rows) || !Number.isFinite(Date.parse(next.retrieved))) throw new Error();
        if (alive) setFeed(next);
      })
      .catch(() => {
        if (alive) setFailure(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      c.abort();
    };
  }, [refresh]);
  const all = feed?.rows ?? [];
  const rows = all
    .filter(
      (r) =>
        venues[r.venue].kind === kind &&
        (!provider || provider === r.venue) &&
        (r.symbol + " " + venues[r.venue].name + " " + r.meta)
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
    )
    .sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity));
  const visible = rows.slice(0, count);
  const focus = visible.find((r) => r.id === selected) ?? visible[0];
  function reset() {
    pick("");
    setCount(12);
  }
  return (
    <main className="mx-auto max-w-[1480px] space-y-5 px-4 py-6 sm:px-7">
      <section className="launch-card observatory-hero flex flex-wrap items-center justify-between gap-4 p-5 md:p-7">
        <div>
          <div className="font-mono text-xs uppercase tracking-[.2em] text-launch-cyan">
            Solana · Yield explorer
          </div>
          <h1 className="mt-2 text-4xl font-bold tracking-tight">Earn</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
            Compare liquidity pools and liquid staking rates. Explore an amount here, then review the terms on
            the provider’s site.
          </p>
        </div>
        <div className="text-sm">
          <div className="flex items-center gap-3">
            <a
              {...target}
              className="inline-flex items-center gap-1 text-launch-cyan"
              href="https://defillama.com/yields"
            >
              DefiLlama Yields <ArrowUpRight size={15} />
            </a>
            <button
              disabled={loading}
              className={control + " inline-flex items-center gap-2 disabled:opacity-60"}
              onClick={() => setRefresh((r) => r + 1)}
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {feed
              ? "Retrieved " + new Date(feed.retrieved).toISOString().slice(0, 19).replace("T", " ") + " UTC"
              : "Server cache up to 5 minutes"}
          </div>
        </div>
      </section>
      {failure && (
        <p
          role="alert"
          className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm text-amber-200"
        >
          DefiLlama is unavailable. {feed ? "Showing the previous snapshot. " : ""}Use Refresh to try again.
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_370px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="launch-card min-w-0 overflow-hidden">
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-2 rounded-xl bg-black/25 p-1 sm:flex sm:w-fit">
              {(["pool", "stake"] as const).map((k) => (
                <button
                  aria-pressed={k === kind}
                  key={k}
                  className={tab + " " + (kind === k ? active : inactive)}
                  onClick={() => {
                    setKind(k);
                    setProvider("");
                    setSearch("");
                    reset();
                  }}
                >
                  {k === "pool" ? <Droplets size={17} /> : <Landmark size={17} />}
                  {k === "pool" ? "Liquidity pools" : "Liquid staking"}
                  {feed && (
                    <small className="hidden rounded-md bg-white/10 px-1.5 py-0.5 sm:inline">
                      {all.filter((r) => venues[r.venue].kind === k).length}
                    </small>
                  )}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <label className="relative w-full sm:w-auto sm:min-w-44 sm:flex-1">
                <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                <input
                  className={control + " w-full pl-9"}
                  aria-label="Search assets"
                  placeholder="Asset or provider"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    reset();
                  }}
                />
              </label>
              <select
                className={control + " min-w-0 flex-1 sm:flex-none"}
                aria-label="Provider"
                value={provider}
                onChange={(e) => {
                  setProvider(e.target.value);
                  reset();
                }}
              >
                <option value="">All providers</option>
                {Object.entries(venues)
                  .filter(([, v]) => v.kind === kind)
                  .map(([k, v]) => (
                    <option value={k} key={k}>
                      {v.name}
                    </option>
                  ))}
              </select>
              <select
                className={control + " min-w-0 flex-1 sm:flex-none"}
                aria-label="Sort by"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as typeof sort);
                  reset();
                }}
              >
                <option value="tvl">Largest TVL</option>
                <option value="apy">Highest APY</option>
                <option value="mean">30d mean APY</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_80px_74px_16px] gap-2 bg-black/20 px-4 py-3 text-right text-xs text-slate-400 sm:grid-cols-[minmax(0,1fr)_100px_100px_100px_16px]">
            <span className="text-left">Asset / provider</span>
            <span>TVL</span>
            <span className="hidden sm:block">30d mean</span>
            <span>APY</span>
          </div>
          {visible.map((r) => (
            <button
              key={r.id}
              aria-pressed={focus.id === r.id}
              onClick={() => {
                pick(r.id);
                if (window.innerWidth < 1024) panel.current?.scrollIntoView({ block: "start" });
              }}
              className={
                "grid w-full grid-cols-[minmax(0,1fr)_80px_74px_16px] items-center gap-2 border-b border-white/5 py-3 pl-4 pr-4 text-right text-xs tabular-nums hover:bg-white/5 sm:grid-cols-[minmax(0,1fr)_100px_100px_100px_16px] sm:text-sm " +
                (focus.id === r.id ? "bg-launch-cyan/10 shadow-[inset_3px_0_0_#22D1F8]" : "")
              }
            >
              <span className="min-w-0 text-left">
                <strong className="block truncate">{r.symbol}</strong>
                <span className="mt-1 block truncate text-xs text-slate-400">
                  {venues[r.venue].name}
                  {r.meta && " · " + r.meta}
                </span>
              </span>
              <span>{compact(r.tvl)}</span>
              <span className="hidden text-slate-400 sm:block">{pct(r.mean)}</span>
              <strong className="break-all text-teal-300">{pct(r.apy)}</strong>
              <ChevronRight size={15} className="text-slate-400" />
            </button>
          ))}
          {!visible.length && (
            <div role="status" className="p-8 text-center text-sm text-slate-300">
              {loading
                ? "Retrieving Solana rates…"
                : failure && !feed
                  ? "No rates available."
                  : "No matching markets. Try a different provider or search."}
            </div>
          )}
          {visible.length < rows.length && (
            <button
              className="w-full py-4 text-sm font-medium text-launch-cyan hover:bg-white/5"
              onClick={() => setCount((v) => v + 12)}
            >
              Show more · {visible.length} of {rows.length}
            </button>
          )}
        </section>
        <aside ref={panel} className="launch-card scroll-mt-24 p-5 lg:sticky lg:top-20">
          {focus && <Profile row={focus} />}
          <div className={focus ? "mt-5 border-t border-white/10 pt-4" : ""}>
            <h3 className="font-semibold">Reading the rates</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              APY reflects annual compounding. APR is a simple annual rate. Figures here use reported APY and
              can change. The 30-day mean uses available observations. A dash means missing data.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Selected Solana providers with at least $100K in total value locked (TVL) per pool. DefiLlama
              outliers are excluded. Provider data may lag the five-minute cache. Rates do not establish
              safety.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
