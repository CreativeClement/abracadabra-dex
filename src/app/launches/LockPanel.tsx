"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  CircleAlert,
  Droplets,
  KeyRound,
  Link2,
  LoaderCircle,
  LockKeyhole,
  ScanLine,
  Vault,
} from "lucide-react";
import { PrestoFamiliarSvg } from "@/components/PrestoFamiliar";
import { formatUnits } from "@/lib/profile";
import { validAddress } from "@/lib/solanaAddress";
import type { readLock } from "@/lib/server/lpLock";

type Evidence = Awaited<ReturnType<typeof readLock>>;
type Mode = "position" | "feeKey" | "pool";
const choices = [
  { id: "position", label: "Lock position", param: "lock", hint: "Paste a Raydium lock account address" },
  { id: "feeKey", label: "Fee Key", param: "key", hint: "Paste the Fee Key NFT mint address" },
  { id: "pool", label: "Pool", param: "pool", hint: "Paste a Raydium CPMM pool address" },
] as const;
// Public position ID only. Always request current on-chain data, including for the example.
const example = "CBEPx4VGzCzDYdyQtf9VfPrnx85BnxQH29pghfrifnei";
const external = { target: "_blank", rel: "noopener noreferrer" };
const steps = [
  {
    title: "Create a pool",
    Icon: Droplets,
    text: "Choose Standard (CPMM) on Raydium. Confirm both token mints, the starting price and initial liquidity. Save the pool address.",
    link: "Create on Raydium",
    href: "https://raydium.io/liquidity/create-pool/",
  },
  {
    title: "Lock liquidity",
    Icon: LockKeyhole,
    text: "Choose your LP position in Burn & Earn. Check the pool and amount before confirming. Only lock the portion you intend to leave permanently.",
    link: "Open Burn & Earn",
    href: "https://raydium.io/liquidity/lock/",
  },
  {
    title: "Manage the Fee Key",
    Icon: KeyRound,
    text: "The Fee Key NFT holder can collect trading fees from Portfolio. Transferring it gives the recipient those rights. Losing the key can mean losing access to fees.",
    link: "Open Portfolio",
    href: "https://raydium.io/portfolio/",
  },
];

function EvidenceCard({ info }: { info: Evidence }) {
  const [copied, setCopied] = useState(false);
  const share = new URL("/launches", window.location.origin);
  share.searchParams.set("tab", "locks");
  if (info.lock) share.searchParams.set("position", info.lock);
  else share.searchParams.set("pool", info.pool);
  const [fallback, setFallback] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(share.href);
      setCopied(true);
    } catch {
      setFallback(true);
    }
  }
  const addresses = [
    ["Pool", info.pool],
    ["Token A", info.mintA],
    ["Token B", info.mintB],
    ["Lock record", info.lock],
    ["Fee Key mint", info.key],
    ["Original locker", info.lockedOwner],
    ["LP mint", info.lpMint],
    ["Shared LP vault", info.vault],
    ["Vault authority", info.authority],
    ["Burn & Earn program", info.program],
    ["CPMM program", info.cpmmProgram],
  ];
  return (
    <section className="mt-5 border-t border-white/10 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-2 text-base font-bold">
            {info.lock ? (
              <>
                <Check className="text-teal-300" size={18} />
                CPMM lock record confirmed
              </>
            ) : (
              <>
                <Vault className="text-cyan-300" size={18} />
                Shared vault snapshot only
              </>
            )}
          </h4>
          <p className="mt-1 text-xs text-slate-400">
            Finalized slot {info.slot.toLocaleString("en-US")} · Checked{" "}
            {new Date(info.asOf).toISOString().replace("T", " ").slice(0, 19)} UTC
          </p>
        </div>
        <button type="button" onClick={copy} className="profile-secondary !py-2">
          {copied ? <Check size={16} /> : <Link2 size={16} />}
          {copied ? "Link copied" : "Copy verification link"}
        </button>
      </div>
      {fallback && (
        <input
          aria-label="Copy verification URL"
          readOnly
          onFocus={(e) => e.currentTarget.select()}
          className="profile-input mt-2"
          value={share.href}
        />
      )}
      <dl className="mt-4 grid gap-2 sm:grid-cols-3">
        {[
          info.lockedAmountRaw
            ? ["Position LP", formatUnits(info.lockedAmountRaw, info.decimals)]
            : ["Outstanding LP", formatUnits(info.lpSupplyRaw, info.decimals)],
          [
            "LP in shared vault",
            info.vaultExists ? formatUnits(info.vaultAmountRaw, info.decimals) : "Vault absent",
          ],
          [
            "Vault share of LP supply",
            info.sharePct === null
              ? "No LP supply"
              : info.sharePct === 0 && info.vaultAmountRaw !== "0"
                ? "<0.000001%"
                : info.sharePct + "%",
          ],
        ].map(([title, value]) => (
          <div key={title} className="rounded-xl border border-cyan-300/10 bg-[#070b14]/60 p-3">
            <dt className="text-xs text-slate-400">{title}</dt>
            <dd className="mt-1 break-all font-mono text-base font-semibold text-cyan-200">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">
        {info.limitation} This link repeats the check when opened.
      </p>
      {info.keySupply === "0" && (
        <p className="mt-3 text-sm text-amber-200">
          The Fee Key mint has zero supply. No outstanding NFT can authorize a fee claim.
        </p>
      )}
      <dl className="mt-4 divide-y divide-white/10">
        {addresses.map(
          ([label, address]) =>
            address && (
              <div
                key={label}
                className="grid items-baseline gap-1 py-2.5 sm:grid-cols-[145px_minmax(0,1fr)]"
              >
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="min-w-0">
                  <a
                    href={"https://explorer.solana.com/address/" + address}
                    {...external}
                    className="inline-flex max-w-full items-center gap-1.5 font-mono text-xs text-cyan-200 hover:underline"
                  >
                    <span className="break-all">{address}</span>
                    <ArrowUpRight size={13} className="shrink-0" />
                  </a>
                </dd>
              </div>
            ),
        )}
      </dl>
      {info.lock && (
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          Outstanding supply {formatUnits(info.lpSupplyRaw, info.decimals)} LP · Recorded fee amounts in LP
          units, {formatUnits(info.claimedLpRaw!, info.decimals)} claimed and{" "}
          {formatUnits(info.unclaimedLpRaw!, info.decimals)} unclaimed. Check Portfolio for a current claim
          estimate.
        </p>
      )}
    </section>
  );
}

export function LockPanel({ pool, position, feeKey }: Record<Mode, string>) {
  const [mode, select] = useState<Mode>("position");
  const [address, setAddress] = useState("");
  const [info, setInfo] = useState<Evidence | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const clear = useCallback(() => {
    pending.current?.abort();
    setInfo(null);
    setError("");
    setBusy(false);
  }, []);
  const verify = useCallback(
    async (kind: Mode, raw: string) => {
      clear();
      select(kind);
      const id = raw.trim();
      setAddress(id);
      if (!validAddress(id)) {
        setError("Enter a complete public Solana address in Base58.");
        return;
      }
      const controller = new AbortController();
      pending.current = controller;
      setBusy(true);
      try {
        const field = choices.find((c) => c.id === kind)!.param;
        const reply = await fetch("/api/lock?" + field + "=" + id, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await reply.json();
        if (controller.signal.aborted) return;
        if (!reply.ok) {
          setError(data.error || "The check did not complete.");
          return;
        }
        setInfo(data);
      } catch {
        if (!controller.signal.aborted)
          setError("Unable to reach the verifier. Check your connection and retry.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [clear],
  );

  useEffect(() => {
    const inputs = { pool, position, feeKey };
    const present = choices.filter((c) => inputs[c.id]);
    clear();
    if (present.length === 1) void verify(present[0].id, inputs[present[0].id]);
    else if (present.length > 1) setError("Check one address at a time. This link includes several.");
    else {
      select("position");
      setAddress("");
    }
    return () => pending.current?.abort();
  }, [pool, position, feeKey, verify, clear]);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(325px,1fr)]">
      <section className="launch-card observatory-hero min-w-0 p-4 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.17em] text-cyan-300">
              Raydium CPMM · Mainnet
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Sealed Vault</h2>
          </div>
          <PrestoFamiliarSvg size={76} />
        </div>
        <p className="mb-5 text-sm leading-relaxed text-slate-300">
          Verify a permanent Burn &amp; Earn position with its lock address or Fee Key mint. A pool address
          shows only the shared vault balance.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verify(mode, address);
          }}
        >
          <div className="mb-3 grid grid-cols-[1.35fr_1fr_0.8fr] gap-1 rounded-xl border border-white/10 bg-[#070b14]/70 p-1">
            {choices.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={mode === c.id}
                onClick={() => {
                  if (mode !== c.id) {
                    clear();
                    select(c.id);
                    setAddress("");
                  }
                }}
                className={
                  "rounded-lg px-1 py-2.5 text-xs font-semibold sm:text-sm " +
                  (mode === c.id
                    ? "bg-cyan-300/15 text-cyan-200"
                    : "text-slate-400 hover:bg-white/5 hover:text-white")
                }
              >
                {c.label}
              </button>
            ))}
          </div>
          <input
            aria-label={choices.find((c) => c.id === mode)!.label + " address"}
            className="profile-input font-mono !text-xs sm:!text-sm"
            placeholder={choices.find((c) => c.id === mode)!.hint}
            value={address}
            onChange={(e) => {
              clear();
              setAddress(e.target.value);
            }}
            maxLength={90}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoCapitalize="none"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy || !address.trim()} className="profile-primary">
              {busy ? <LoaderCircle className="animate-spin" size={17} /> : <ScanLine size={17} />}
              {busy ? "Checking mainnet…" : mode === "pool" ? "Check vault" : "Verify lock"}
            </button>
            <button
              type="button"
              onClick={() => void verify("position", example)}
              className="py-2 text-sm font-medium text-cyan-300 hover:underline"
            >
              Try a public position
            </button>
          </div>
        </form>
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-amber-300/25 bg-amber-500/10 p-3 text-sm text-amber-100"
          >
            {error}
          </p>
        )}
        {info ? (
          <EvidenceCard key={info.asOf} info={info} />
        ) : (
          <p className="mt-5 border-t border-white/10 pt-4 text-xs leading-relaxed text-slate-400">
            Read-only Solana RPC check. No wallet required. This verifier covers Raydium standard CPMM pools
            only. CLMM positions, LP burns and other protocols are outside its scope.
          </p>
        )}
      </section>
      <aside className="launch-card min-w-0 p-4 sm:p-6">
        <h3 className="text-lg font-bold">Lock your liquidity</h3>
        <p className="mt-1 text-sm text-slate-400">Complete each action on Raydium.</p>
        <div className="my-4 flex gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[.07] p-3 text-sm leading-relaxed text-amber-100">
          <CircleAlert size={17} className="mt-0.5 shrink-0 text-amber-300" />
          <p>
            <b>Irreversible.</b> Burn &amp; Earn places the LP tokens in permanent escrow. You can never
            withdraw the principal. Directly burning LP tokens destroys them and gives you no Fee Key.
          </p>
        </div>
        <ol className="space-y-5">
          {steps.map(({ title, text, link, href, Icon }, i) => (
            <li key={href} className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-300/20 bg-violet-500/10 text-violet-300">
                <Icon size={18} />
              </div>
              <div>
                <h4 className="font-semibold">
                  {i + 1}. {title}
                </h4>
                <p className="my-1 text-sm leading-relaxed text-slate-300">{text}</p>
                <a
                  {...external}
                  href={href}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-cyan-300 hover:underline"
                >
                  {link}
                  <ArrowUpRight size={15} />
                </a>
              </div>
            </li>
          ))}
        </ol>
        <details className="mt-5 border-t border-white/10 pt-4 text-sm leading-relaxed text-slate-300">
          <summary className="cursor-pointer font-medium text-slate-200">Before signing</summary>
          <p className="mt-2">
            To retain a movable share, split your position before locking. Confirm the selected amount and
            token addresses on Raydium. Fees depend on swaps, and token transfer fees can reduce payouts.
          </p>
          <a
            {...external}
            className="mt-2 inline-flex items-center gap-1 text-cyan-300 hover:underline"
            href="https://docs.raydium.io/user-flows/burn-and-earn"
          >
            Read the Burn &amp; Earn guide
            <ArrowUpRight size={14} />
          </a>
          <p className="mt-3">
            Meteora offers a separate{" "}
            <a
              {...external}
              href="https://www.meteora.ag/create/dammv2/launch"
              className="text-cyan-300 hover:underline"
            >
              DAMM v2 launch flow ↗
            </a>
            . Review its permanent lock setting and terms there. Sealed Vault cannot verify Meteora positions.
          </p>
        </details>
      </aside>
    </div>
  );
}
