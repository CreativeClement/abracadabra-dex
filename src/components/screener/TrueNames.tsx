"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeInfo,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Fingerprint,
  List,
  Orbit,
  Sparkles,
  Star,
} from "lucide-react";
import { type MintGroup, type PoolRow, groupMints, validAddress, ticker } from "./mintGroups";
import "./true-names.css";

type Props = {
  rows: PoolRow[];
  initialMint: string;
  watchlist: string[];
  onWatch: (address: string) => void;
  onBack: () => void;
  asOf?: string;
  sample?: boolean;
};

const colors = ["#52e3ff", "#b194ff", "#ff92bb", "#ffd26e", "#67edb0", "#96adff"];
const paint = (n: number) => ({ "--tone": colors[n % colors.length] }) as CSSProperties;
function label(n: number) {
  return n < 26 ? "Mint " + String.fromCharCode(65 + n) : "Mint " + (n + 1);
}
function short(address: string) {
  return address.slice(0, 6) + "…" + address.slice(-5);
}
function usd(n: number | null) {
  if (n === null) return "Unknown";
  if (n > 0 && n < 0.01) return "<$0.01";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
}
const layouts: Record<number, number[][]> = {
  1: [[78, 32]],
  2: [
    [22, 30],
    [78, 54],
  ],
  3: [
    [22, 31],
    [78, 28],
    [57, 72],
  ],
  4: [
    [20, 25],
    [80, 25],
    [22, 68],
    [78, 68],
  ],
};

function CopyButton({ value, what }: { value: string; what: string }) {
  const [msg, set] = useState("");
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => set(""), 2000);
      return () => clearTimeout(id);
    }
  }, [msg]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      set("Copied");
    } catch {
      set("Select text to copy");
    }
  }
  return (
    <button
      type="button"
      className="tn-copy"
      aria-label={"Copy " + what}
      title={"Copy " + what}
      onClick={copy}
    >
      {msg === "Copied" ? <Check size={15} /> : <Copy size={15} />}
      <span role="status">{msg}</span>
    </button>
  );
}

// A decorative cut gem. Only the full address is used for identity.
function Jewel({ index }: { index: number }) {
  const n = [6, 5, 4, 7, 8, 3][index % 6];
  const point = (i: number, r: number) =>
    [50 + Math.sin((i * Math.PI * 2) / n) * r, 50 - Math.cos((i * Math.PI * 2) / n) * r].join(",");
  return (
    <svg aria-hidden="true" className="tn-gem" viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="45" stroke="currentColor" strokeOpacity=".6" fill="#050e23" />
      <circle
        cx="50"
        cy="50"
        r="40"
        stroke="currentColor"
        strokeDasharray="1 4.24"
        strokeWidth="2"
        fill="currentColor"
        fillOpacity=".14"
      />
      {Array.from({ length: n }, (_, i) => (
        <g key={i} strokeLinejoin="round" strokeWidth=".72" stroke="#efffff99">
          <polygon
            points={point(i, 35) + " " + point(i + 1, 35) + " " + point(i + 0.5, 17)}
            fill="currentColor"
            fillOpacity={[0.96, 0.65, 0.35, 0.85][i % 4]}
          />
          <polygon
            points={point(i, 35) + " " + point(i - 0.5, 17) + " " + point(i + 0.5, 17)}
            fill={i % 2 ? "#ffffff" : "currentColor"}
            fillOpacity={i % 2 ? 0.54 : 0.38}
          />
          <polygon
            points={point(i - 0.5, 17) + " " + point(i + 0.5, 17) + " 50,50"}
            fill="currentColor"
            fillOpacity={i % 2 ? 0.28 : 0.78}
          />
        </g>
      ))}
      <path d="M50 37 52 48 62 50 52 52 50 64 48 52 38 50 48 48Z" fill="#fff" />
    </svg>
  );
}
function Sky({ count, selected }: { count: number; selected: number }) {
  const positions = layouts[count];
  return (
    <svg className="tn-sky" viewBox="0 0 720 480" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 290 }, (_, i) => {
        const x = Math.abs(Math.sin(i * 711.48 + 16) * 19937) % 720,
          y = Math.abs(Math.cos(i * 142.473) * 8341) % 480;
        return (
          <g
            key={i}
            transform={"translate(" + x + " " + y + ")"}
            fill={i % 3 ? "#aeceff" : "#c0acff"}
            opacity={0.18 + (0.65 * ((i * 13) % 17)) / 17}
          >
            {i % 21 === 0 ? (
              <path d="M0-5 1-1 4 0 1 1 0 5 -1 1 -4 0 -1-1Z" />
            ) : (
              <circle r={0.4 + (i % 7) / 8} />
            )}
          </g>
        );
      })}
      <g transform="translate(360 212)" fill="none" stroke="#7d97df" strokeOpacity=".19">
        {[89, 151, 203, 287].map((r, i) => (
          <circle key={r} r={r} strokeDasharray={i % 2 ? "2 6" : undefined} />
        ))}
        <ellipse rx="312" ry="129" transform="rotate(-16)" />
        <ellipse rx="312" ry="129" transform="rotate(24)" />
        {Array.from({ length: 72 }, (_, i) => (
          <path key={i} d={i % 6 === 0 ? "M0 -143v16" : "M0 -142v5"} transform={"rotate(" + 5 * i + ")"} />
        ))}
      </g>
      {positions.map(([x, y], i) => {
        const d =
          "M360 212 Q" +
          (180 + x * 3.6 + (y > 44 ? 46 : 0)) +
          " " +
          (108 + y * 2.4 + (x < 50 ? 46 : -42)) +
          " " +
          x * 7.2 +
          " " +
          y * 4.8;
        return (
          <g key={i} fill="none" stroke={colors[i]}>
            <path d={d} strokeWidth={i === selected ? 8 : 4} opacity=".065" />
            <path d={d} strokeWidth={i === selected ? 1.65 : 1.25} opacity={i === selected ? 0.94 : 0.5} />
            <path d={d} strokeDasharray="2 23" strokeLinecap="round" strokeWidth="3" className="tn-trace" />
          </g>
        );
      })}
    </svg>
  );
}
function MapPanel({
  groups,
  selected,
  choose,
  watchlist,
  symbol,
}: {
  groups: MintGroup[];
  selected: number;
  choose: (i: number) => void;
  watchlist: string[];
  symbol: string;
}) {
  const [list, setList] = useState(false);
  const coords = groups.some((group) => group.pools.length > 12) ? undefined : layouts[groups.length];
  const asList = list || !coords;
  const count = groups.reduce((n, g) => n + g.pools.length, 0);
  return (
    <section className="tn-map" aria-label="Mints for this ticker">
      <div className="tn-mapbar">
        <div>
          <strong>
            {groups.length} {groups.length === 1 ? "mint" : "mints"}
          </strong>
          <span>·</span>
          {count} {count === 1 ? "pool" : "pools"}
        </div>
        {!!coords && (
          <div className="tn-switch">
            <button aria-pressed={!asList} onClick={() => setList(false)}>
              <Orbit size={15} />
              Map
            </button>
            <button aria-pressed={asList} onClick={() => setList(true)}>
              <List size={15} />
              List
            </button>
          </div>
        )}
      </div>
      {asList ? (
        <div className="tn-list">
          {groups.map((g, i) => (
            <button key={g.mint} style={paint(i)} onClick={() => choose(i)} aria-pressed={selected === i}>
              <Jewel index={i} />
              <span>
                <b>
                  {label(i)} {watchlist.includes(g.mint) && "★"}
                </b>
                <code>{g.mint}</code>
              </span>
              <em>
                {g.pools.length} {g.pools.length === 1 ? "pool" : "pools"}
              </em>
            </button>
          ))}
        </div>
      ) : (
        <div className="tn-universe">
          <Sky count={groups.length} selected={selected} />
          <div className="tn-core" title={symbol}>
            <Sparkles size={23} />
            <b dir="auto">{symbol}</b>
            <span>TICKER</span>
          </div>
          {groups.map(({ mint, pools }, i) => {
            const watched = watchlist.includes(mint);
            return (
              <button
                aria-label={
                  label(i) +
                  ", " +
                  (watched ? "on watchlist, " : "") +
                  pools.length +
                  (pools.length === 1 ? " pool, " : " pools, ") +
                  mint
                }
                className="tn-node"
                key={mint}
                aria-pressed={selected === i}
                onClick={() => choose(i)}
                style={{ ...paint(i), left: coords[i][0] + "%", top: coords[i][1] + "%" }}
              >
                <Jewel index={i} />
                <span className="tn-orbit" aria-hidden="true">
                  {pools.map((p, j) => (
                    <i
                      key={p.poolAddress}
                      style={{
                        transform:
                          "rotate(" + (35 + i * 48 + (j * 360) / pools.length) + "deg) translateY(-50%)",
                      }}
                    >
                      <b />
                    </i>
                  ))}
                </span>
                <span className="tn-caption">
                  <b>
                    {label(i)}
                    {watched && <Star size={13} fill="currentColor" />}
                  </b>
                  <code>{short(mint)}</code>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="tn-legend">
        <span>
          <i className="tn-diamond" />
          Mint
        </span>
        <span>
          <i className="tn-dot" />
          Pool
        </span>
        <span>
          <Star size={13} fill="currentColor" />
          Watchlist
        </span>
      </div>
    </section>
  );
}

function Address({ value, compare }: { value: string; compare?: string }) {
  return (
    <code className="tn-address" dir="ltr">
      {[...value].map((c, i) => (compare && compare[i] !== c ? <mark key={i}>{c}</mark> : c))}
    </code>
  );
}

function Comparison({
  groups,
  selected,
  initial,
  watchlist,
}: {
  groups: MintGroup[];
  selected: number;
  initial: string;
  watchlist: string[];
}) {
  const [target, setTarget] = useState(initial);
  const [typed, setTyped] = useState("");
  const paste = target === "custom";
  const ref = paste ? typed.trim() : target;
  const value = groups[selected].mint;
  const valid = validAddress(ref);
  const same = value === ref;
  const diff = Array.from(
    { length: Math.max(value.length, ref.length) },
    (_, i) => value[i] !== ref[i],
  ).filter(Boolean).length;
  return (
    <div className="tn-compare">
      <div className="tn-row">
        <b>Mint address</b>
        <CopyButton key={value} what="mint address" value={value} />
      </div>
      <Address value={value} compare={valid ? ref : undefined} />
      <div className="tn-row tn-comparer">
        <span>Compare with</span>
        <label className="tn-menu">
          <select aria-label="Compare with" value={target} onChange={(e) => setTarget(e.target.value)}>
            {groups.map(
              (g, i) =>
                i !== selected && (
                  <option key={g.mint} value={g.mint}>
                    {label(i)}
                    {watchlist.includes(g.mint) ? " ★" : ""}
                  </option>
                ),
            )}
            <option value="custom">Paste address</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      {paste && (
        <input
          value={typed}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={100}
          aria-label="Known mint address"
          placeholder="Paste a public Solana mint address"
          onChange={(e) => setTyped(e.target.value)}
        />
      )}
      {valid && <Address value={ref} compare={value} />}
      <div role="status" className={"tn-verdict" + (valid && !same ? " tn-warning" : "")}>
        <Fingerprint size={17} />
        {!ref
          ? "Use a mint address you already know."
          : !valid
            ? "Enter a 32-byte Solana address in Base58."
            : same
              ? "Exact address match"
              : (short(value) === short(ref) ? "Same shortened address. " : "") +
                diff +
                (diff === 1 ? " character differs." : " characters differ.")}
      </div>
    </div>
  );
}

function Pools({ group, sample, symbol }: { group: MintGroup; sample: boolean; symbol: string }) {
  const [open, setOpen] = useState("");
  return (
    <div className="tn-pools">
      <div className="tn-row">
        <h3>
          Pools <span>{group.pools.length}</span>
        </h3>
        <span>
          {group.partial ? "Known liquidity" : "Liquidity"} <b>{usd(group.liquidity)}</b>
        </span>
      </div>
      {group.pools.map((p) => (
        <div className="tn-pool" key={p.poolAddress}>
          <button
            aria-expanded={open === p.poolAddress}
            onClick={() => setOpen(open === p.poolAddress ? "" : p.poolAddress)}
          >
            <i aria-hidden="true" className="tn-dot" />
            <span dir="auto">{p.venueName}</span>
            <code>{usd(p.liquidityUsd)}</code>
            <ChevronRight size={15} />
          </button>
          {open === p.poolAddress && (
            <div className="tn-pool-id">
              <div className="tn-row">
                <b>Pool address</b>
                <CopyButton what="pool address" value={p.poolAddress} />
              </div>
              <Address value={p.poolAddress} />
              {!sample && (
                <a
                  href={
                    "/multicharts?pool=" +
                    encodeURIComponent(p.poolAddress) +
                    "&symbol=" +
                    encodeURIComponent(symbol)
                  }
                >
                  Open in Multicharts <ArrowUpRight size={14} />
                </a>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function TrueNames({ rows, initialMint, watchlist, onWatch, onBack, sample = false, asOf }: Props) {
  const [symbol, setSymbol] = useState(() =>
    ticker(rows.find((r) => r.mintAddress === initialMint)?.symbol || ""),
  );
  const [active, setActive] = useState(initialMint);

  const groups = groupMints(rows, symbol);
  const [pinned, setPinned] = useState("");
  const selected = Math.max(
    0,
    groups.findIndex((g) => g.mint === active),
  );
  const group = groups[selected];
  const options = Array.from(new Set(rows.map((r) => ticker(r.symbol)))).filter(
    (s) => s && s !== "?" && groupMints(rows, s).length,
  );
  const inspector = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  if (!group)
    return (
      <div className="tn">
        <button onClick={onBack}>← Back to screener</button>
        <p>No usable mint addresses in these results.</p>
      </div>
    );
  const watched = watchlist.includes(group.mint);
  const peer =
    groups.find((g) => g.mint !== group.mint && short(g.mint) === short(group.mint)) ||
    groups.find((g) => g.mint !== group.mint && watchlist.includes(g.mint)) ||
    groups.find((g) => g.mint !== group.mint);
  function choose(i: number) {
    if (i !== selected) {
      const next = groups[i].mint;
      const lookalike = groups.find((g) => g.mint !== next && short(g.mint) === short(next));
      setPinned(lookalike?.mint || group.mint);
      setActive(next);
    }
    if (window.matchMedia("(max-width: 850px)").matches)
      inspector.current?.scrollIntoView({ block: "start" });
  }
  function changeSymbol(next: string) {
    const first = groupMints(rows, next)[0]?.mint;
    if (first) {
      setSymbol(next);
      setActive(first);
      setPinned("");
    }
  }
  return (
    <div className="tn">
      <div className="tn-breadcrumb">
        <button onClick={onBack}>
          <ArrowLeft size={15} /> Screener
        </button>
        <ChevronRight size={13} />
        True Names
      </div>
      <div className="tn-intro">
        <div>
          <h1 ref={title} tabIndex={-1}>
            True Names
          </h1>
          {sample && <p><strong>Fictional example · separate practice watchlist</strong></p>}
          <p>One ticker can belong to different tokens. Select a mint to compare addresses and pools.</p>
        </div>
        <label className="tn-picker tn-menu">
          <span>Ticker</span>
          <select value={symbol} aria-label="Ticker" onChange={(e) => changeSymbol(e.target.value)}>
            {options.map((s) => (
              <option value={s} key={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown size={17} />
        </label>
      </div>
      <div className="tn-panels">
        <MapPanel
          groups={groups}
          symbol={symbol}
          key={symbol}
          selected={selected}
          choose={choose}
          watchlist={watchlist}
        />
        <section className="tn-detail" ref={inspector} style={paint(selected)} aria-label="Selected mint">
          <div className="tn-detailhead">
            <Jewel index={selected} />
            <div aria-live="polite">
              <h2>{label(selected)}</h2>
              <p dir="auto">{group.name}</p>
            </div>
            <button className="tn-watch" aria-pressed={watched} onClick={() => onWatch(group.mint)}>
              <Star size={16} fill={watched ? "currentColor" : "none"} />
              {watched ? "Watching" : "Watch"}
            </button>
          </div>
          <Comparison
            key={group.mint}
            groups={groups}
            selected={selected}
            watchlist={watchlist}
            initial={pinned && pinned !== group.mint ? pinned : peer?.mint || "custom"}
          />
          <Pools key={"p-" + group.mint} group={group} symbol={symbol} sample={sample} />
          {!sample && (
            <a className="tn-exit" href={`/exit-lab?mint=${encodeURIComponent(group.mint)}`}>
              Test exit →
            </a>
          )}
        </section>
      </div>
      <footer>
        <span>
          <BadgeInfo size={16} />
          Matches cover this page only. A star means you saved the mint. It does not verify the token.
        </span>
        <span>
          {sample
            ? "Fictional addresses and liquidity"
            : asOf
              ? "GeckoTerminal · Snapshot " + new Date(asOf).toLocaleTimeString()
              : "Current screener results"}
        </span>
      </footer>
    </div>
  );
}
