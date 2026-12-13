"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronDown, Info, Orbit, RefreshCw, Search } from "lucide-react";
import type { OpeningFeed } from "@/lib/launchMarkets";
import "./openings.css";

const dollars = (value: number | null) =>
  value === null
    ? "Unknown"
    : value > 0 && value < 0.01
      ? "<$0.01"
      : value.toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
          maximumFractionDigits: 2,
          minimumFractionDigits: 0,
        });
const short = (key: string) => key.slice(0, 6) + "…" + key.slice(-5);
const time = (value: string) => value.slice(5, 10) + " · " + value.slice(11, 19);
const otherTab = { target: "_blank", rel: "noopener noreferrer" };

export function OpeningBoard() {
  const [feed, show] = useState<OpeningFeed | null>(null);
  const [counter, reload] = useState(0);
  const [busy, loading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("");
  const [floor, setFloor] = useState(0);
  const [order, sort] = useState("time");
  useEffect(() => {
    const controller = new AbortController();
    loading(true);
    const refresh = async () => {
      try {
        const res = await fetch("/api/launches", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as OpeningFeed;
        if (!controller.signal.aborted) {
          show(data);
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) loading(false);
      }
    };
    void refresh();
    const id = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => {
      controller.abort();
      window.clearInterval(id);
    };
  }, [counter]);

  const query = filter.trim();
  const rows = (feed?.rows ?? []).filter(
    (row) =>
      (!floor || (row.liquidityUsd ?? -1) >= floor) &&
      (!query ||
        row.mintAddress === query ||
        row.poolAddress === query ||
        [row.name, row.symbol, row.quote, row.venueName].some((v) =>
          v.toLowerCase().includes(query.toLowerCase()),
        )),
  );
  if (order === "depth") rows.sort((a, b) => (b.liquidityUsd ?? -1) - (a.liquidityUsd ?? -1));
  if (order === "volume") rows.sort((a, b) => (b.volumeUsd ?? -1) - (a.volumeUsd ?? -1));
  const fallback = feed?.source === "dexscreener";
  return (
    <main className="op-board">
      <div className="op-heading">
        <div>
          <h1>New Solana pools</h1>
          <p>
            Openings reported in the past 24 hours. The time shown is when each pool opened. Its tokens may be
            older.
          </p>
        </div>
        <button onClick={() => reload((c) => c + 1)} disabled={busy}>
          <RefreshCw className={busy ? "animate-spin" : ""} size={15} />
          {busy ? "Checking…" : "Refresh"}
        </button>
      </div>
      <section className="op-panel">
        <div className="op-tools">
          <label>
            <Search size={16} />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by token, mint, pool or venue"
              aria-label="Filter this pool list"
            />
          </label>
          <select aria-label="Minimum liquidity" value={floor} onChange={(e) => setFloor(+e.target.value)}>
            <option value="0">All liquidity</option>
            <option value="1000">$1,000+ liquidity</option>
            <option value="10000">$10,000+ liquidity</option>
            <option value="50000">$50,000+ liquidity</option>
          </select>
          <select aria-label="Sort pools" value={order} onChange={(e) => sort(e.target.value)}>
            <option value="time">Newest first</option>
            <option value="depth">Most liquidity</option>
            <option value="volume">Most volume</option>
          </select>
        </div>
        {feed && (
          <div className="op-source">
            <div>
              <Orbit size={16} />
              <strong>
                {rows.length} of {feed.rows.length} pools
              </strong>
              <span>{fallback ? "DexScreener · Recent profiles only" : "GeckoTerminal · Latest page"}</span>
            </div>
            <time dateTime={feed.retrieved}>Checked {time(feed.retrieved)} UTC</time>
          </div>
        )}
        {error && (
          <p className="op-alert" role="alert">
            Couldn’t refresh the pool feed.{" "}
            {feed ? "Showing the last successful snapshot." : "Please retry shortly."}
          </p>
        )}
        {fallback && (
          <p className="op-alert">
            The main feed returned no usable data. These pools are drawn from recently listed DexScreener
            profiles with a pool opening time in the past day.
          </p>
        )}
        {!feed && busy && (
          <p className="op-empty" role="status">
            Checking public pool openings…
          </p>
        )}
        {feed && !rows.length && (
          <p className="op-empty" role="status">
            {feed.rows.length
              ? "No pools match these filters."
              : "No recent pool openings found in the available data."}
          </p>
        )}
        {!!rows.length && (
          <div className="op-list">
            <div className="op-cols op-labels">
              <span>Pair / mint</span>
              <span>Venue</span>
              <span>Opened · UTC</span>
              <span>Liquidity</span>
              <span>24h volume</span>
              <span>24h trades</span>
              <span>Market tools</span>
            </div>
            {rows.map((row) => (
              <article key={row.poolAddress} className="op-cols">
                <div className="op-pair">
                  <b title={row.name}>
                    <bdi>{row.symbol}</bdi>{" "}
                    <span>
                      / <bdi>{row.quote}</bdi>
                    </span>
                  </b>
                  <a
                    href={"https://solscan.io/token/" + row.mintAddress}
                    title={row.mintAddress}
                    aria-label={"Open mint " + row.mintAddress + " on Solscan"}
                    {...otherTab}
                  >
                    {short(row.mintAddress)}
                    <ArrowUpRight size={12} />
                  </a>
                </div>
                <div className="op-venue">
                  <span>{row.venueName}</span>
                </div>
                <time className="op-time" title={row.createdAt} dateTime={row.createdAt}>
                  <small>Opened UTC</small>
                  {time(row.createdAt)}
                </time>
                <div className="op-number">
                  <small>Liquidity</small>
                  {dollars(row.liquidityUsd)}
                </div>
                <div className="op-number">
                  <small>24h volume</small>
                  {dollars(row.volumeUsd)}
                </div>
                <div className="op-number">
                  <small>24h trades</small>
                  {row.txns?.toLocaleString("en-US") ?? "Unknown"}
                </div>
                <div className="op-actions">
                  <a
                    href={"https://solscan.io/account/" + row.poolAddress}
                    title={row.poolAddress}
                    {...otherTab}
                  >
                    Pool <ArrowUpRight size={13} />
                  </a>
                  {/raydium/i.test(row.venueName) ? <a href={"/launches?tab=locks&pool="+row.poolAddress}>Vault</a> : <a href={"/exit-lab?mint=" + row.mintAddress}>Trade Lab</a>}
                  <a className="op-swap" href={"/swap?mint=" + row.mintAddress}>
                    Swap
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <details className="op-details" open>
        <summary>
          <Info size={16} /> Coverage and verification <ChevronDown size={15} />
        </summary>
        <p>
          Provider data may be cached or incomplete. Unknown liquidity means the provider did not report a
          value. Opening a swap uses the base mint and may route through a different pool.
        </p>
        <p>
          Pool listings do not establish creator identity, developer history or liquidity locks. Use Sealed Vault to check Raydium CPMM positions and Presto Radar to inspect a public wallet.
        </p>
      </details>
    </main>
  );
}
