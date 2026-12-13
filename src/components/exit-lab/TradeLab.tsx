"use client";

import { useState, useEffect, useRef, type CSSProperties } from "react";
import {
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
import { Payoff } from "./Payoff";
import { Coin, Dialog, Field, usd, num, pct, price, pretty, shortUsd } from "./shared";

const SOL = "So11111111111111111111111111111111111111112";
const rabbit: Market = {
  name: "Arcane Rabbit",
  symbol: "RABBIT",
  price: 0.05,
  mint: "",
  asOf: "",
  omitted: 0,
  pools: [
    { id: "demo-1", venue: "Raydium", tvl: 84000, quote: "USDC" },
    { id: "demo-2", venue: "Orca", tvl: 36000, quote: "SOL" },
    { id: "demo-3", venue: "Meteora", tvl: 20000, quote: "USDC" },
  ],
};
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
  const e = m.price ?? 1;
  return {
    market: m,
    pools: m.pools.map((p) => ({ ...p, enabled: true, feeBps: 30 })),
    size: "2500",
    budget: "250",
    entry: m.price ? pretty(e) : "",
    stop: m.price ? pretty(e * 0.92) : "",
    target: m.price ? pretty(e * 1.32) : "",
    shock: 50,
    tolerance: 3,
  };
}
const stamp = (m: Market) =>
  m.mint ? "DexScreener" : m === rabbit || m.pools[0]?.id === "demo-1" ? "Sample pools" : "Manual inputs";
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
  const [custom, tvl] = useState("100000"),
    [spot, base] = useState("1");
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
      <p>Look up Solana pools by their exact base mint. Only this public address goes to DexScreener.</p>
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
      <h3>Model a custom pool</h3>
      <div className="lab-pair">
        <Field title="Token price" value={spot} change={base} />
        <Field title="Pool liquidity" value={custom} change={tvl} />
      </div>
      <button
        className="lab-btn"
        disabled={
          busy ||
          !isDecimal(custom) ||
          !isDecimal(spot) ||
          !(+custom >= 1 && +custom <= 1e14 && +spot >= 1e-18 && +spot <= 1e12)
        }
        onClick={() =>
          onLoad({
            mint: "",
            symbol: "CUSTOM",
            name: "Manual market",
            price: +spot,
            omitted: 0,
            asOf: "",
            pools: [{ id: "manual", venue: "Custom pool", quote: "USD", tvl: +custom }],
          })
        }
      >
        Use my inputs
      </button>
      <button className="lab-text" disabled={busy} onClick={() => onLoad(rabbit)}>
        Try the RABBIT example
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
    (!p.market.mint || (validMint(p.market.mint) && Number.isFinite(Date.parse(p.market.asOf)))) &&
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
        !!v.id.trim() &&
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
export function TradeLab({ initialMint }: { initialMint: string }) {
  const [s, put] = useState(() => prepare(rabbit));
  const [modal, show] = useState<"" | "market" | "spells">("");
  const [saved, save] = useState<Setup[]>([]),
    [note, warn] = useState("");
  const set = (props: Partial<Setup>) => put((prev) => ({ ...prev, ...props }));
  useEffect(() => {
    if (initialMint) show("market");
  }, [initialMint]);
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
  const changed = !!s.market.mint;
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
      <div className="lab-title">
        <div>
          <h1>Trade Lab</h1>
          <p>Size a position by the loss you can absorb. Stress-test the exit.</p>
        </div>
        <div className="lab-actions">
          <button onClick={() => show("spells")} className="lab-btn">
            <BookOpen size={16} />
            Spellbook{saved.length ? " · " + saved.length : ""}
          </button>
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
          {changed && (
            <details>
              <summary>Retrieved {new Date(m.asOf).toLocaleString()}</summary>
              <code>{m.mint}</code>
              <p>
                {m.price ? "Reference price " + price(m.price) : "Price unavailable. Set entry manually."} ·{" "}
                {m.omitted} rows omitted. Provider results may be cached or incomplete.
              </p>
            </details>
          )}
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
          <section className="lab-card lab-depth">
            <div className="lab-row">
              <div>
                <h2>Exit at entry price</h2>
                <p>With {shock}% of liquidity removed, with assumed fees and price impact.</p>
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
        Balanced constant-product estimates only. Actual pool depth, token restrictions and execution can
        differ. Gap price doubles the percentage drop to your stop. You can lose the full amount.
      </p>
      {modal === "market" && (
        <MarketDialog
          seed={m.mint || initialMint}
          close={() => show("")}
          onLoad={(next) => {
            put(prepare(next));
            show("");
          }}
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
              <button
                className="lab-link"
                onClick={() => {
                  put(item);
                  show("");
                }}
              >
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
}
