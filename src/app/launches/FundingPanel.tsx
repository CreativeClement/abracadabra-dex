"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Clock3,
  History,
  RefreshCw,
  Sparkles,
  UsersRound,
  WandSparkles,
} from "lucide-react";
import { PrestoFamiliarSvg } from "@/components/PrestoFamiliar";
import type { FundingResponse, GenesisSale } from "@/lib/server/genesisSales";
import type { Raise, RaiseFeed } from "@/lib/server/raises";

const external = { target: "_blank", rel: "noopener noreferrer" };
const link = "inline-flex items-center gap-1 text-cyan-300 hover:text-white hover:underline";
const muted = "text-[13px] leading-relaxed text-slate-300";
const label = "text-xs text-slate-400";
const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 9 });
// Keep the six USDC decimals exact even at the final unit below the goal.
function units(value: string) {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(6, "0"));
}
function usdc(value: bigint) {
  const fraction = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return (value / 1_000_000n).toLocaleString("en-US") + (fraction && "." + fraction);
}
const date = (value: number | string) =>
  new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }) + " UTC";
const short = (key: string) => key.slice(0, 6) + "…" + key.slice(-5);
function duration(seconds: number) {
  return (
    (
      [
        [86400, "day"],
        [3600, "hour"],
        [60, "minute"],
        [1, "second"],
      ] as const
    )
      .map(([size, unit]) => {
        const n = Math.floor(seconds / size);
        seconds %= size;
        return n ? number(n) + " " + unit + (n === 1 ? "" : "s") : "";
      })
      .filter(Boolean)
      .join(" ") || "0 seconds"
  );
}

function Explorer({ address, title }: { address: string; title: string }) {
  return (
    <a className={link} href={"https://explorer.solana.com/address/" + address} title={address} {...external}>
      {title} {short(address)}
      <ArrowUpRight size={13} />
    </a>
  );
}

// Each provider has its own refresh lifecycle so one outage never blocks the other.
function useFeed<T>(url: string, revision: number) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      setBusy(true);
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        });
        if (!response.ok) throw new Error();
        const result = (await response.json()) as T;
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setData(null);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void read();
    const timer = window.setInterval(() => void read(), 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [url, revision]);
  return { data, busy };
}

function CrystalBall({ round }: { round: Raise }) {
  const [input, setInput] = useState("");
  const target = units(round.minimumRaise);
  const extra = /^(0|[1-9]\d{0,11})(\.\d{0,6})?$/.test(input) ? units(input) : null;
  const projected = units(round.totalCommitted) + (extra ?? 0n);
  return (
    <details className="rounded-xl border border-violet-300/15 bg-violet-400/5">
      <summary className="group flex cursor-pointer list-none items-center gap-2 p-3 text-[13px] font-semibold text-violet-200">
        <Sparkles size={16} />
        Crystal Ball <span className="font-normal text-slate-300">What if?</span>
        <ChevronDown size={16} className="ml-auto group-open:rotate-180" />
      </summary>
      <div className="grid items-end gap-3 px-3 pb-3 sm:grid-cols-2">
        <label className="text-xs text-slate-300">
          Extra commitments in USDC
          <input
            className="profile-input mt-1.5 py-2 text-base"
            inputMode="decimal"
            maxLength={19}
            placeholder="0.00"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </label>
        <output className="text-[13px] text-slate-300">
          {input && extra === null ? (
            "Enter a positive amount with up to six decimal places."
          ) : (
            <>
              <strong className="block text-base text-violet-200">{usdc(projected)} USDC total</strong>
              {projected >= target
                ? "Minimum reached in this scenario"
                : usdc(target - projected) + " USDC still needed"}
            </>
          )}
        </output>
        <p className="text-xs text-slate-400 sm:col-span-2">
          Hypothetical only. This does not reserve tokens, predict allocations or move funds.
        </p>
      </div>
    </details>
  );
}

function RaiseCard({ round, feed, now }: { round: Raise; feed: RaiseFeed; now: number }) {
  const amount = units(round.totalCommitted);
  const target = units(round.minimumRaise);
  const pct = Number((amount * 10_000n) / target) / 100;
  const finish = round.closeTime * 1000;
  return (
    <article className="launch-card grid min-w-0 gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-300/10 px-2.5 py-1 text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Open
          </span>
          MetaDAO · {round.version}
        </div>
        <span className="flex items-center gap-1.5 text-xs text-cyan-200">
          <Clock3 size={14} />
          {duration(Math.ceil((finish - now) / 1000))} left
        </span>
      </div>
      <div>
        <h3 className="break-words text-2xl font-bold tracking-tight">
          <bdi>{round.tokenName || "USDC raise"}</bdi>
          {round.tokenSymbol && (
            <bdi className="ml-2 text-base font-medium text-slate-400">{round.tokenSymbol}</bdi>
          )}
        </h3>
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <Explorer address={round.tokenAddress} title="Mint" />
          <Explorer address={round.launchAddress} title="Launch" />
        </div>
      </div>
      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className={label}>Committed</div>
            <strong className="break-all text-xl tabular-nums">{usdc(amount)} USDC</strong>
          </div>
          <div className="text-sm text-slate-300">
            Minimum <strong className="text-white">{usdc(target)} USDC</strong>
          </div>
        </div>
        <div className="my-2.5 h-2 overflow-hidden rounded-full bg-slate-700/80">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-300"
            style={{ width: Math.min(100, pct) + "%" }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-300">
          <span>{amount > 0n && pct === 0 ? "<0.01" : number(pct)}% of minimum</span>
          <span className="flex items-center gap-1.5">
            <UsersRound size={14} />
            {number(round.committerCount)} committing wallets
          </span>
        </div>
      </div>
      <CrystalBall round={round} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <div className={label}>Scheduled close</div>
          {date(finish)}
        </div>
        <a className="profile-primary" href={feed.directoryUrl} {...external}>
          Browse MetaDAO <ArrowUpRight size={16} />
        </a>
      </div>
      <p className={label}>
        Match the mint and launch address on MetaDAO before signing. US persons and restricted jurisdictions
        are excluded.{" "}
        <a className={link} href={feed.termsUrl} {...external}>
          Eligibility &amp; terms <ArrowUpRight size={12} />
        </a>
      </p>
    </article>
  );
}

function Sale({ sale, now }: { sale: GenesisSale; now: number }) {
  const closed = sale.status === "ended" || Date.parse(sale.endTime) <= now;
  const upcoming = Date.parse(sale.startTime) > now;
  const state = closed
    ? "Ended"
    : upcoming
      ? "Upcoming"
      : sale.status !== "live" || !sale.verified
        ? "Awaiting confirmation"
        : "Open";
  const type = sale.type === "launchpool" ? "Launch pool" : "Presale";
  const progress =
    sale.depositedSol !== null && sale.minimumSol !== null && sale.minimumSol > 0
      ? sale.depositedSol >= sale.minimumSol
        ? "Minimum met"
        : "Below minimum"
      : null;
  return (
    <details className="group min-w-0 border-t border-white/10" open={!closed}>
      <summary className="flex cursor-pointer list-none items-center gap-3 py-4">
        <div className="grid min-w-0 flex-1 items-center gap-1 sm:grid-cols-[1.25fr_1fr_1fr] sm:gap-3">
          <div className="min-w-0">
            <strong className="block break-words text-sm">
              <bdi>{sale.name}</bdi>
            </strong>
            <div className={label}>
              {type} · <bdi>{sale.symbol}</bdi>
            </div>
          </div>
          <div className="text-[13px] text-slate-200">
            {sale.graduatedAt ? "Graduated" : state}
            <div className={label}>
              {upcoming && !closed ? "Opens " : ""}
              {date(sale.graduatedAt || (upcoming && !closed ? sale.startTime : sale.endTime))}
            </div>
          </div>
          <div className="text-[13px]">
            {sale.depositedSol !== null ? number(sale.depositedSol) + " SOL" : "Deposits unknown"}
            <div className={label}>{progress || "Recorded deposits"}</div>
          </div>
        </div>
        <ChevronDown className="shrink-0 text-slate-400 group-open:rotate-180" size={17} />
      </summary>
      <div className="mb-4 grid min-w-0 gap-3 rounded-xl bg-slate-950/45 p-3 text-[13px] text-slate-300 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className={label}>Scheduled start</div>
            {date(sale.startTime)}
          </div>
          <div>
            <div className={label}>Scheduled end</div>
            {date(sale.endTime)}
          </div>
          <div>
            <div className={label}>Recorded deposits</div>
            {sale.depositedSol === null ? "Unknown" : number(sale.depositedSol) + " SOL"}
          </div>
          <div>
            <div className={label}>Minimum raise</div>
            {sale.minimumSol === null ? "Unknown" : number(sale.minimumSol) + " SOL"}
          </div>
          <div>
            <div className={label}>Configured LP release</div>
            {sale.lpDurationSeconds !== null
              ? duration(sale.lpDurationSeconds) +
                (sale.lpPeriodSeconds ? " · every " + duration(sale.lpPeriodSeconds) : "")
              : "Unknown"}
          </div>
          <div>
            <div className={label}>Raydium LP bucket</div>
            {sale.lpHasBalance === null
              ? "Balance unknown"
              : sale.lpHasBalance
                ? "Positive recorded balance"
                : "Zero recorded balance"}
          </div>
        </div>
        <p className={label}>
          A schedule or bucket balance alone cannot prove current LP custody or time remaining.{" "}
          {closed && !sale.graduatedAt && "Graduation is unconfirmed."}
        </p>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <Explorer address={sale.genesis} title="Genesis" />
          <Explorer address={sale.mint} title="Mint" />
          {sale.lpBucket && <Explorer address={sale.lpBucket} title="LP bucket" />}
        </div>
        {sale.authority && (
          <div>
            <a className={link} href={"/launches?tab=developers&wallet=" + sale.authority}>
              Check authority {short(sale.authority)} <ArrowUpRight size={14} />
            </a>
            <p className={label}>The Genesis authority may differ from the developer.</p>
          </div>
        )}
        {sale.verified && sale.url ? (
          <a className="profile-secondary w-fit py-2 text-xs" href={sale.url} {...external}>
            View on Metaplex <ArrowUpRight size={14} />
          </a>
        ) : (
          <span className="text-amber-200">Sale accounts unconfirmed. Provider link disabled.</span>
        )}
      </div>
    </details>
  );
}

export function FundingPanel() {
  const [revision, refresh] = useState(0);
  const [now, tick] = useState(0);
  const meta = useFeed<RaiseFeed>("/api/raises", revision);
  const genesis = useFeed<FundingResponse>("/api/funding", revision);
  useEffect(() => {
    const update = () => tick(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const feed = meta.data;
  const rounds = feed?.raises.filter(
    (row) => row.closeTime * 1000 > now && now - Date.parse(feed.updatedAt) < 600_000,
  );
  const sales = genesis.data?.sales;
  const closed = (s: GenesisSale) => s.status === "ended" || Date.parse(s.endTime) <= now;
  const active = sales?.filter((s) => !closed(s));
  const past = sales?.filter(closed);
  const busy = meta.busy || genesis.busy;

  return (
    <section aria-label="Pre-launch funding" className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PrestoFamiliarSvg size={52} />
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Launch Circle</h2>
            <p className={muted}>Compare Solana raises. Abracadabra never collects your funds.</p>
          </div>
        </div>
        <button
          type="button"
          className="profile-secondary py-2 text-xs"
          disabled={busy}
          onClick={() => refresh((n) => n + 1)}
        >
          <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
          {busy ? "Checking" : "Refresh"}
        </button>
      </div>
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <div className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">MetaDAO raises</h3>
            {feed && <span className={label}>Reported {date(feed.updatedAt)}</span>}
          </div>
          {feed && rounds?.length ? (
            rounds.map((r) => <RaiseCard key={r.launchAddress} round={r} feed={feed} now={now} />)
          ) : (
            <div className="launch-card p-4 text-sm text-slate-300" role="status">
              {meta.busy
                ? "Checking open USDC raises…"
                : feed
                  ? "No current matching USDC raises."
                  : "MetaDAO data unavailable."}
              {!meta.busy && (
                <a className={link + " ml-2"} href="https://metadao.fi/companies" {...external}>
                  Company directory <ArrowUpRight size={13} />
                </a>
              )}
            </div>
          )}
          <section className="launch-card min-w-0 px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Metaplex Genesis</h3>
              {genesis.data && <span className={label}>Checked {date(genesis.data.asOf)}</span>}
            </div>
            <p className={muted + " my-2"}>
              {!sales
                ? genesis.busy
                  ? "Checking mainnet listings…"
                  : "Genesis listings unavailable."
                : !active?.length
                  ? "No open or upcoming launch pools or presales in this feed."
                  : "Launch pools and fixed-price presales"}
            </p>
            {genesis.data?.warning && (
              <p className="my-2 text-[13px] text-amber-200" role="status">
                {genesis.data.warning}
              </p>
            )}
            {active?.map((s) => <Sale key={s.genesis} sale={s} now={now} />)}
            {!!past?.length && (
              <h4 className="mb-3 mt-5 flex items-center gap-2 text-sm font-semibold text-slate-300">
                <History size={15} />
                Recent results · {past.length}
              </h4>
            )}
            {past?.map((s) => <Sale key={s.genesis} sale={s} now={now} />)}
            {genesis.data?.slot && (
              <p className={label}>
                Finalized slot {number(genesis.data.slot)} · Account matches confirm the mint and sale window
                only. They do not establish project safety.
              </p>
            )}
          </section>
        </div>
        <aside className="grid min-w-0 gap-4">
          <section className="lp-panel lp-scene">
            <div className="flex items-center gap-2 text-violet-200">
              <WandSparkles size={18} />
              <h3 className="font-semibold text-white">Start a raise</h3>
            </div>
            <p className={muted + " mt-2"}>
              For a new token, start here before minting. Choose <strong>Project token</strong> on Metaplex,
              then set up a raise and review the liquidity and release terms.
            </p>
            <a href="https://www.metaplex.com/create-token" className="lp-btn" {...external}>
              Create on Metaplex <ArrowUpRight size={16} />
            </a>
          </section>
          <section className="launch-card grid gap-4 p-4 sm:p-6">
            <h3 className="font-semibold">Before you commit</h3>
            <p className={muted}>
              Only sign on the named provider after checking eligibility, addresses, fees and withdrawal
              rules. Network fees apply. Tokens can lose all value.
            </p>
            <div>
              <h4 className="mb-1 text-sm font-semibold text-violet-200">MetaDAO · USDC</h4>
              <p className={muted}>
                Expect funds to stay locked through settlement. Founders can accept less than the total
                committed. Check MetaDAO for refunds of unaccepted funds or missed minimums.
              </p>
              <p className={muted + " mt-2"}>
                US persons and restricted jurisdictions are excluded. You must be at least 18 and of legal
                age.
              </p>
              <a href="https://metadao.fi/terms" className={link + " mt-2 text-xs"} {...external}>
                MetaDAO terms <ArrowUpRight size={13} />
              </a>
            </div>
            <div>
              <h4 className="mb-1 text-sm font-semibold text-cyan-200">Metaplex · Genesis</h4>
              <p className={muted}>
                Launch pools allocate proportionally. Metaplex lists a 0% user withdrawal fee during the pool
                deposit window. Presales use a fixed price and separate terms. If the minimum is missed, claim
                the refund through the provider.
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                <a
                  href="https://www.metaplex.com/docs/smart-contracts/genesis/launch-pool"
                  className={link}
                  {...external}
                >
                  Pool fees <ArrowUpRight size={13} />
                </a>
                <a
                  href="https://www.metaplex.com/docs/smart-contracts/genesis/presale"
                  className={link}
                  {...external}
                >
                  Presale <ArrowUpRight size={13} />
                </a>
                <a href="https://www.metaplex.com/terms-of-use" className={link} {...external}>
                  Terms <ArrowUpRight size={13} />
                </a>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
