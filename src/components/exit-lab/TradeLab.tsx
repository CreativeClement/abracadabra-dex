"use client";

import { useState, useEffect, useRef, type CSSProperties } from "react";
import {
  ArrowUpRight,
  Gauge,
  ScanSearch,
  ChevronDown,
  Download,
  TriangleAlert,
  RotateCcw,
  ShieldCheck,
  Plus,
  Trash2,
  BookOpen,
  Search,
} from "lucide-react";
import { model } from "../../lib/exit-lab/exit-model";
import { planTrade } from "../../lib/exit-lab/planner";
import { fetchMarket, validMint, type Market } from "../../lib/exit-lab/exit-markets";
import { makeReport } from "../../lib/exit-lab/exit-report";
import { PoolMix, type MixPool } from "./PoolMix";
import { ExitLadder } from "./ExitLadder";
import { Payoff } from "./Payoff";
import { Coin, Dialog, Field, usd, num, pct, price, pretty, shortUsd } from "./shared";

const SOL = "So11111111111111111111111111111111111111112";
type Setup = {
  market: Market;
  pools: MixPool[];
  size: string;
  budget: string;
  entry: string;
  stop: string;
  target: string;
  shock: number;
  tolerance: number;
};
function prepare(m: Market): Setup {
  const e = m.price;
  return {
    market: m,
    pools: m.pools.map((p) => ({ ...p, enabled: true, feeBps: 30 })),
    size: "2500",
    budget: "250",
    entry: e ? pretty(e) : "",
    stop: e ? pretty(e * 0.92) : "",
    target: e ? pretty(e * 1.32) : "",
    shock: 50,
    tolerance: 3,
  };
}
const manual = (m: Market) => m.pools.length === 1 && m.pools[0]?.id === "manual";
const stamp = (m: Market) => (manual(m) ? "Manual inputs" : "DexScreener");
function MarketDialog({
  onLoad,
  close,
  seed,
}: {
  onLoad: (m: Market) => void;
  close: () => void;
  seed: string;
}) {
  const [mint, set] = useState(seed),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [custom, tvl] = useState(""),
    [spot, base] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function load() {
    wait(true);
    fail("");
    const c = new AbortController();
    pending.current = c;
    try {
      const m = await fetchMarket(mint.trim(), c.signal);
      if (!c.signal.aborted) onLoad(m);
    } catch (e) {
      if (!c.signal.aborted) fail((e as Error).message);
    } finally {
      if (!c.signal.aborted) wait(false);
    }
  }
  return (
    <Dialog title="Choose a market" close={close}>
      <p>
        Enter the exact Solana base mint. Only the public mint address is sent to DexScreener when you load
        pools.
      </p>
      <div className="lab-field">
        <span>
          Public mint{" "}
          <button
            type="button"
            disabled={busy}
            onClick={(e) => {
              e.preventDefault();
              set(SOL);
              fail("");
            }}
          >
            Use wrapped SOL
          </button>
        </span>
        <div>
          <Search size={16} />
          <input
            aria-label="Public mint"
            placeholder="Paste a Solana mint address"
            spellCheck={false}
            value={mint}
            onChange={(e) => {
              set(e.target.value);
              fail("");
            }}
            disabled={busy}
            maxLength={80}
          />
        </div>
      </div>
      {error && (
        <p className="lab-neg" role="alert">
          {error}
        </p>
      )}
      {!!mint && !validMint(mint.trim()) && <p className="lab-neg">Enter the full 32-byte Base58 address.</p>}
      <button className="lab-primary" disabled={!validMint(mint.trim()) || busy} onClick={load}>
        {busy ? "Loading pools…" : "Load public pools"}
      </button>
      <hr />
      <h3>Use your own data for this mint</h3>
      <p>Enter a price and total pool liquidity in USD. These assumptions stay local and are unverified.</p>
      <div className="lab-pair">
        <Field title="Token price" value={spot} change={base} />
        <Field title="Pool liquidity" value={custom} change={tvl} />
      </div>
      <button
        className="lab-btn"
        disabled={
          busy ||
          !validMint(mint.trim()) ||
          !isDecimal(custom) ||
          !isDecimal(spot) ||
          !(+custom >= 1 && +custom <= 1e14 && +spot >= 1e-18 && +spot <= 1e12)
        }
        onClick={() =>
          onLoad({
            mint: mint.trim(),
            symbol: mint.trim().slice(0, 5) + "…" + mint.trim().slice(-5),
            name: "Manual inputs",
            price: +spot,
            omitted: 0,
            asOf: new Date().toISOString(),
            pools: [{ id: "manual", venue: "Manual TVL", quote: "USD", tvl: +custom }],
          })
        }
      >
        Use my inputs
      </button>
    </Dialog>
  );
}
function validSetup(p: Setup) {
  const numeric = [p?.size, p?.entry, p?.budget, p?.target, p?.stop];
  return (
    p &&
    p.market &&
    typeof p.market.symbol === "string" &&
    typeof p.market.mint === "string" &&
    typeof p.market.name === "string" &&
    typeof p.market.asOf === "string" &&
    validMint(p.market.mint) &&
    Number.isFinite(Date.parse(p.market.asOf)) &&
    (p.market.price === null || (Number.isFinite(p.market.price) && p.market.price > 0)) &&
    Number.isSafeInteger(p.market.omitted) &&
    p.market.omitted >= 0 &&
    Array.isArray(p.market.pools) &&
    numeric.every((v) => typeof v === "string" && v.length <= 28 && isDecimal(v) && Number.isFinite(+v)) &&
    Number.isFinite(p.shock) &&
    p.shock >= 0 &&
    p.shock <= 100 &&
    [0.5, 1, 2, 3, 5, 10, 15, 25].includes(p.tolerance) &&
    Array.isArray(p.pools) &&
    p.pools.length > 0 &&
    p.pools.length <= 1000 &&
    p.pools.length === p.market.pools.length &&
    p.pools.some((v) => v?.enabled) &&
    p.pools.every(
      (v, i) =>
        v &&
        typeof v.id === "string" &&
        (validMint(v.id) || manual(p.market)) &&
        p.market.pools[i]?.id === v.id &&
        p.market.pools[i].venue === v.venue &&
        p.market.pools[i].quote === v.quote &&
        p.market.pools[i].tvl === v.tvl &&
        typeof v.quote === "string" &&
        typeof v.venue === "string" &&
        Number.isFinite(v.tvl) &&
        v.tvl > 0 &&
        Number.isInteger(v.feeBps) &&
        v.feeBps >= 0 &&
        v.feeBps < 10000 &&
        typeof v.enabled === "boolean",
    ) &&
    new Set(p.pools.map((v) => v.id)).size === p.pools.length
  );
}
const STORE = "abra:trade-spells:v1";
const isDecimal = (s: string) => /^([0-9]+\.?[0-9]*|\.[0-9]+)(e[+-]?[0-9]+)?$/i.test(s);
export function TradeLab({ initialMint = SOL }: { initialMint?: string }) {
  const [s, put] = useState<Setup | null>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const [modal, show] = useState<"" | "market" | "spells">("");
  const [saved, save] = useState<Setup[]>([]),
    [note, warn] = useState("");
  const set = (props: Partial<Setup>) => put((prev) => prev && { ...prev, ...props });
  useEffect(() => {
    const request = new AbortController();
    pending.current = request;
    put(null);
    setError("");
    fetchMarket(initialMint, request.signal).then(
      (market) => {
        if (!request.signal.aborted) put(prepare(market));
      },
      (cause: Error) => {
        if (!request.signal.aborted) setError(cause.message);
      },
    );
    return () => request.abort();
  }, [initialMint, attempt]);
  function selectPlan(plan: Setup) {
    pending.current?.abort();
    put(plan);
    setError("");
    show("");
  }
  useEffect(() => {
    try {
      const z = JSON.parse(localStorage.getItem(STORE) || "[]");
      if (Array.isArray(z)) save(z.filter(validSetup).slice(0, 8));
    } catch {}
  }, []);
  function persist(next: Setup[]) {
    save(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
      warn("");
    } catch {
      warn("Storage unavailable. Plans will last for this session only.");
    }
  }
  const spellbook = (
    <button onClick={() => show("spells")} className="lab-btn">
      <BookOpen size={16} />
      Spellbook{saved.length ? " · " + saved.length : ""}
    </button>
  );
  const dialogs = (
    <>
      {modal === "market" && (
        <MarketDialog
          seed={s?.market.mint ?? initialMint}
          close={() => show("")}
          onLoad={(next) => selectPlan(prepare(next))}
        />
      )}
      {modal === "spells" && (
        <Dialog title="Spellbook" close={() => show("")}>
          <p>
            Keep up to eight trade plans on this device. Opening one restores its inputs and pool snapshot. No
            orders or alerts run in the background.
          </p>
          {note && <p>{note}</p>}
          {!saved.length && (
            <p>Your spellbook is empty. Choose Save plan below the chart to keep a scenario.</p>
          )}
          {saved.map((item, i) => (
            <div className="lab-row lab-saved" key={i}>
              <button className="lab-link" onClick={() => selectPlan(item)}>
                <Coin symbol={item.market.symbol} />
                <span>
                  <b>
                    {item.market.symbol} · {usd(+item.size)}
                  </b>
                  <small>
                    Entry {price(+item.entry)} · {item.shock}% removed · {stamp(item.market)}
                  </small>
                </span>
              </button>
              <button
                className="lab-icon"
                aria-label={"Delete plan " + (i + 1)}
                onClick={() => persist(saved.filter((_, j) => i !== j))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </Dialog>
      )}
    </>
  );
  if (!s) {
    const valid = validMint(initialMint);
    return (
      <>
        {dialogs}
        <div className="lab-title">
          <div>
            <h1>Trade Lab</h1>
            <p>Model an exit using Solana pool data. No order is placed.</p>
          </div>
          {spellbook}
        </div>
        <section className="lab-card lab-form">
          <h2>
            {error
              ? "Market data unavailable"
              : initialMint === SOL
                ? "Loading wrapped SOL…"
                : "Loading market…"}
          </h2>
          {valid && <code>{initialMint}</code>}
          {error ? (
            <p role="alert" className="lab-neg">
              {error}
            </p>
          ) : (
            <p role="status" className="lab-small">
              Looking up the exact base mint on DexScreener.
            </p>
          )}
          <div className="lab-actions">
            {error && valid && (
              <button className="lab-btn" onClick={() => retry((n) => n + 1)}>
                <RotateCcw size={16} /> Retry
              </button>
            )}
            <button className="lab-btn" onClick={() => show("market")}>
              <ScanSearch size={16} /> Find mint or enter data
            </button>
          </div>
        </section>
      </>
    );
  }
  const { market: m, pools, shock } = s;
  const [entry, stop, target, size, budget] = [s.entry, s.stop, s.target, s.size, s.budget].map(Number);
  const drain = shock / 100,
    tolerance = s.tolerance / 100;
  const active = pools.filter((p) => p.enabled);
  const depth = active.reduce((x, y) => x + y.tvl, 0);
  const invalid = ![s.entry, s.stop, s.target, s.size, s.budget].every(isDecimal)
    ? "Fill all five fields with numeric values."
    : !(size >= 0.01 && size <= 1e12 && budget >= 0.01 && budget <= 1e10)
      ? "Use a positive position up to $1T and loss budget up to $10B."
      : !(entry >= 1e-18 && entry <= 1e12 && stop >= 0 && stop < entry && entry < target && target <= 1e15)
        ? "Set a stop below the positive entry and a target above it."
        : "";
  const params = { pools: active, entry, stop, target, size, budget, drain };
  const result = !invalid ? planTrade(params) : null;
  const exit = model({ pools: active, size: result ? size : 0, drain, tolerance });
  const max = result?.maxSize ?? 0;
  const within = result && -result.atStop <= budget;
  function report() {
    if (!result) return;
    const csv = makeReport({
      symbol: m.symbol,
      mint: m.mint,
      source: stamp(m),
      asOf: m.asOf,
      size,
      drain,
      tolerance,
      pools,
    });
    const fields = [
      ["All-in entry USD", entry],
      ["Stop USD", stop],
      ["Target USD", target],
      ["Budget USD", budget],
      ["Max basis at stop USD", max],
      ["Stop P&L USD", result.atStop],
      ["Target P&L USD", result.atTarget],
      ["Gap price USD", result.gap],
      ["Gap P&L USD", result.atGap],
      ["Break-even USD", result.breakEven ?? "Unreachable"],
    ];
    const blob = new Blob([csv + "\r\n" + fields.map((row) => row.join(",") + ",,,,,,,,").join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const anchor = document.createElement("a");
    anchor.download = "abracadabra-trade-plan.csv";
    anchor.href = URL.createObjectURL(blob);
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 2000);
  }
  return (
    <>
      {dialogs}
      <div className="lab-title">
        <div>
          <h1>Trade Lab</h1>
          <p>Stress-test a hypothetical exit. No orders are placed here.</p>
        </div>
        <div className="lab-actions">
          {spellbook}
          {!manual(m) && (
            <a
              className="lab-btn"
              href={"/swap?mint=" + encodeURIComponent(m.mint)}
              title={"Open swap for " + m.mint}
            >
              Open swap <ArrowUpRight size={16} />
            </a>
          )}
          <button className="lab-btn" disabled={!result} onClick={report}>
            <Download size={16} />
            Export CSV
          </button>
        </div>
      </div>
      <div className="lab-main">
        <section className="lab-card lab-form">
          <div className="lab-row">
            <button className="lab-asset" onClick={() => show("market")} title="Select market">
              <Coin symbol={m.symbol} />
              <strong dir="auto">{m.symbol}</strong>
              <ChevronDown size={16} />
            </button>
            <button className="lab-link" onClick={() => show("market")}>
              <ScanSearch size={15} />
              Find mint
            </button>
          </div>
          <div className="lab-source">
            {stamp(m)} · {active.length} {active.length === 1 ? "pool" : "pools"} · {shortUsd(depth)} TVL
          </div>
          <details key={m.asOf} open={m.price === null}>
            <summary>
              {manual(m) ? "Entered" : "Retrieved"} {new Date(m.asOf).toLocaleString()}
            </summary>
            <code>{m.mint}</code>
            <p>
              {m.price ? "Reference price " + price(m.price) : "Price unavailable. Set entry manually."} ·{" "}
              {manual(m)
                ? "Price and liquidity provided manually."
                : m.omitted + " rows omitted. Provider results may be cached or incomplete."}
            </p>
          </details>
          <div className="lab-pair">
            <Field title="Position size" value={s.size} change={(size) => set({ size })} />
            <Field title="Loss budget" value={s.budget} change={(budget) => set({ budget })} />
          </div>
          <Field
            title="Average entry"
            value={s.entry}
            change={(entry) => set({ entry })}
            tag={result ? <small>{num(result.qty)} tokens</small> : null}
          />
          <div className="lab-pair">
            <Field
              title="Stop price"
              value={s.stop}
              change={(stop) => set({ stop })}
              tag={result ? <small className="lab-neg">{pct(stop / entry - 1)}</small> : null}
            />
            <Field
              title="Target price"
              value={s.target}
              change={(target) => set({ target })}
              tag={result ? <small className="lab-pos">+{pct(target / entry - 1)}</small> : null}
            />
          </div>
          <div className="lab-shock">
            <label htmlFor="shock">
              Liquidity removed <b>{shock}%</b>
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              id="shock"
              value={shock}
              style={{ "--fill": shock + "%" } as CSSProperties}
              onChange={(e) => set({ shock: +e.target.value })}
            />
            <div className="lab-row">
              {[0, 25, 50, 75, 100].map((x) => (
                <button key={x} aria-pressed={shock === x} onClick={() => set({ shock: x })}>
                  {x}%
                </button>
              ))}
            </div>
          </div>
          <div className="lab-row">
            <button
              className="lab-primary"
              disabled={!result || max < 0.01 || max > 1e12}
              onClick={() => set({ size: max.toFixed(2) })}
            >
              <Gauge size={17} />
              Size to budget {result ? "· " + usd(max) : ""}
            </button>
            <button
              className="lab-btn lab-square"
              title="Reset inputs"
              aria-label="Reset inputs"
              onClick={() => put(prepare(m))}
            >
              <RotateCcw size={17} />
            </button>
          </div>
        </section>
        {result ? (
          <Payoff trade={params} result={result} />
        ) : (
          <section className="lab-card lab-center" role="alert">
            <TriangleAlert />
            {invalid}
          </section>
        )}
      </div>
      {result && (
        <>
          <div className={"lab-status " + (within ? "ok" : "warn")}>
            {within ? <ShieldCheck size={20} /> : <TriangleAlert size={20} />}
            <p>
              <b>
                {within
                  ? "Within the modeled stop budget."
                  : usd(-result.atStop - budget) + " over budget at the stop."}
              </b>{" "}
              {shock === 100
                ? "No modeled liquidity remains."
                : result.atTarget <= 0
                  ? "The target still produces a net loss."
                  : "A gap past your stop can increase the loss. No order is placed."}
            </p>
            <button
              className="lab-link"
              onClick={() => {
                persist([s, ...saved.filter((x) => JSON.stringify(x) !== JSON.stringify(s))].slice(0, 8));
                show("spells");
              }}
            >
              <Plus size={16} />
              Save plan
            </button>
          </div>
          <ExitLadder key={m.mint} market={params} />
          <section className="lab-card lab-depth">
            <div className="lab-row">
              <div>
                <h2>Exit at entry price</h2>
                <p>Includes assumed pool fees and price impact after removing {shock}% of liquidity.</p>
              </div>
              <label>
                Exit cost limit{" "}
                <select
                  aria-label="Exit cost limit"
                  value={s.tolerance}
                  onChange={(e) => set({ tolerance: +e.target.value })}
                >
                  {[0.5, 1, 2, 3, 5, 10, 15, 25].map((x) => (
                    <option key={x} value={x}>
                      {x}%
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="lab-four">
              <div>
                <small>Modeled proceeds</small>
                <strong>{usd(exit.out)}</strong>
              </div>
              <div>
                <small>Estimated pool fees</small>
                <strong>{usd(exit.fee)}</strong>
              </div>
              <div>
                <small>{shock === 100 ? "Unfilled value" : "Price impact"}</small>
                <strong>{usd(exit.impact)}</strong>
              </div>
              <div>
                <small>Max size at {s.tolerance}% cost</small>
                <strong>{usd(Math.floor(exit.limit * 100) / 100)}</strong>
              </div>
            </div>
          </section>
          <section className="lab-card lab-mix">
            <PoolMix
              key={m.mint + m.symbol}
              pools={pools}
              setPools={(pools) => set({ pools })}
              size={size}
              drain={drain}
            />
          </section>
        </>
      )}
      <p className="lab-small">
        Hypothetical estimates assume balanced constant-product pools, adjustable fees and fixed USD depth
        across price scenarios. Network costs, transfer taxes and token restrictions are excluded. A gap
        doubles the percentage drop to your stop. Actual execution can differ and you can lose the full
        amount.
      </p>
    </>
  );
}
