"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  Fingerprint,
  Link2,
  Loader2,
  Radar,
  Search,
  ShieldCheck,
} from "lucide-react";
import { PrestoFamiliarSvg } from "@/components/PrestoFamiliar";
import { validAddress } from "@/lib/solanaAddress";
import type { CreatorRecord } from "@/lib/server/creatorRecord";

const external = { target: "_blank", rel: "noopener noreferrer" };
const explorer = "https://explorer.solana.com/";
const link =
  "inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300 hover:text-cyan-100 hover:underline";
const status = {
  signed: "Signature verified",
  mentioned: "Wallet referenced only",
  failed: "Failed transaction",
  unavailable: "Details unavailable",
};

function Report({ data }: { data: CreatorRecord }) {
  const [copy, setCopy] = useState<"copied" | "manual" | "">("");
  const url = new URL("/launches", window.location.origin);
  url.searchParams.set("tab", "developers");
  url.searchParams.set("wallet", data.wallet);
  async function share() {
    try {
      await navigator.clipboard.writeText(url.href);
      setCopy("copied");
    } catch {
      setCopy("manual");
    }
  }
  return (
    <div className="grid min-w-0 gap-4">
      <section className="launch-card grid min-w-0 gap-5 p-4 sm:p-6" aria-label="Wallet record">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-medium text-slate-400">Wallet on Solana Explorer</span>
            <a
              className={link + " mt-1 flex w-full"}
              href={explorer + "address/" + data.wallet}
              {...external}
            >
              <code className="break-all">{data.wallet}</code>
              <ArrowUpRight className="shrink-0" size={16} />
            </a>
          </div>
          <button className="profile-secondary" onClick={share}>
            <Link2 size={16} />
            {copy === "copied" ? "Link copied" : "Copy record link"}
          </button>
        </div>
        {copy === "manual" && (
          <label className="text-sm text-slate-300">
            Copy this link
            <input
              readOnly
              className="profile-input mt-1"
              value={url.href}
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Transactions sampled", data.scanned],
            ["Successful signatures", data.signed],
            ["Failed transactions", data.failed],
            ["Mints attributed", data.creations.length],
          ].map(([label, n], i) => (
            <div
              key={label}
              className="flex flex-col-reverse justify-end gap-1 rounded-xl border border-white/10 bg-[#070B14]/60 p-3 sm:p-4"
            >
              <dt className="text-xs text-slate-300">{label}</dt>
              <dd
                className={"font-mono text-2xl font-semibold " + (i === 3 ? "text-cyan-300" : "text-white")}
              >
                {n}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5 text-slate-400">
          <span>
            Up to {data.limit} recent transactions · {data.unavailable} unavailable
          </span>
          <span>Checked {new Date(data.asOf).toLocaleString()}</span>
        </div>
        {data.partial && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2.5 text-sm text-amber-200">
            <CircleAlert size={16} className="mt-0.5 shrink-0" />
            <p>
              <b>Partial history.</b> {data.notes.slice(2).join(" ")}
            </p>
          </div>
        )}
      </section>

      <section className="launch-card min-w-0 p-4 sm:p-6">
        <h3 className="flex items-center gap-2 text-lg font-semibold">
          <Fingerprint className="text-cyan-300" size={20} />
          Mint creation evidence
        </h3>
        {data.creations.length === 0 ? (
          <p className="mt-3 text-sm leading-6 text-slate-300">
            {data.scanned === 0
              ? "The provider returned no finalized transactions for this address."
              : "No matching mint initializations were found in the transactions we could check."}{" "}
            Older launches or launches through a program authority may be absent.
          </p>
        ) : (
          data.creations.map((item) => (
            <div
              key={item.mint}
              className="mt-4 grid gap-3 border-t border-white/10 pt-4 md:grid-cols-[1fr_auto] md:items-center md:gap-6"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <b dir="auto" className="break-all">
                    {item.name || item.symbol || "Unnamed mint"}
                    {item.name && item.symbol ? " · " + item.symbol : ""}
                  </b>
                  <span className="text-xs text-slate-400">{item.program}</span>
                </div>
                <a href={explorer + "address/" + item.mint} className={link + " mt-2"} {...external}>
                  <code className="break-all text-xs">{item.mint}</code>
                  <ArrowUpRight size={14} className="shrink-0" />
                </a>
                <p className="mt-1 text-xs text-slate-400">
                  Slot {item.slot.toLocaleString()}
                  {item.blockTime ? " · " + new Date(item.blockTime * 1000).toLocaleString() : ""}
                </p>
              </div>
              <a href={explorer + "tx/" + item.signature} className="profile-secondary" {...external}>
                Inspect creation <ArrowUpRight size={16} />
              </a>
            </div>
          ))
        )}
      </section>
      {data.transactions.length > 0 && (
        <details className="launch-card group min-w-0 p-4 sm:p-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold">
            Transaction evidence · {data.transactions.length}
            <ChevronDown size={17} className="group-open:rotate-180" />
          </summary>
          <p className="mt-3 text-sm leading-6 text-slate-400">
            These transactions reference the address. Failed transactions may involve another signer. They do
            not count as launches or evidence of misconduct.
          </p>
          {data.transactions.map((row) => (
            <div
              key={row.signature}
              className="mt-4 grid min-w-0 gap-2 border-t border-white/10 pt-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b
                  className={
                    row.status === "signed"
                      ? "text-emerald-400"
                      : row.status === "unavailable"
                        ? "text-amber-300"
                        : "text-slate-300"
                  }
                >
                  {status[row.status]}
                </b>
                <span className="text-slate-400">Slot {row.slot.toLocaleString()}</span>
              </div>
              <a className={link} href={explorer + "tx/" + row.signature} {...external}>
                <code className="break-all text-xs">{row.signature}</code>
                <ArrowUpRight size={14} className="shrink-0" />
              </a>
              {row.walletSignature && row.walletSignature !== row.signature && (
                <p className="text-slate-400">
                  Wallet signature <code className="break-all">{row.walletSignature}</code>
                </p>
              )}
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

export function CreatorPanel({ wallet }: { wallet: string }) {
  const [input, setInput] = useState(wallet);
  const [lookup, setLookup] = useState({ address: wallet.trim() });
  const [result, setResult] = useState<CreatorRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setInput(wallet);
    setLookup((prev) => (prev.address === wallet.trim() ? prev : { address: wallet.trim() }));
  }, [wallet]);
  useEffect(() => {
    const key = lookup.address;
    setError("");
    setResult(null);
    setBusy(false);
    if (!key) return;
    if (!validAddress(key)) {
      setError("Enter a public Solana wallet address in Base58.");
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    async function load() {
      try {
        const res = await fetch("/api/creator?wallet=" + encodeURIComponent(key), {
          signal: controller.signal,
        });
        const body = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok || body.wallet !== key || body.network !== "mainnet-beta") {
          setError(typeof body.error === "string" ? body.error : "Could not verify this record.");
          return;
        }
        setResult(body);
      } catch {
        if (!controller.signal.aborted) setError("Creator history is unavailable. Please retry.");
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [lookup]);
  const address = input.trim();
  return (
    <div className="grid min-w-0 gap-4">
      <section className="launch-card observatory-hero relative isolate overflow-hidden p-5 sm:p-8">
        <div className="observatory-orbit -z-10" aria-hidden="true" />
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-cyan-300">
              <Radar size={16} />
              Presto Radar
            </div>
            <h2 className="mt-5 text-3xl font-bold tracking-tight sm:mt-3 sm:text-4xl">Developer record</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300 sm:text-base">
              Check which Solana mints a wallet helped create. Follow each result back to a finalized mainnet
              transaction.
            </p>
          </div>
          <div className="pointer-events-none absolute right-3 top-1 sm:static">
            <div className="hidden sm:block">
              <PrestoFamiliarSvg size={112} />
            </div>
            <div className="sm:hidden">
              <PrestoFamiliarSvg size={52} />
            </div>
          </div>
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (address && !busy) setLookup({ address });
          }}
        >
          <input
            aria-label="Developer wallet"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            maxLength={64}
            className="profile-input font-mono"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setError("");
            }}
            placeholder="Public wallet address"
          />
          <button type="submit" className="profile-primary" disabled={busy || !address}>
            {busy ? <Loader2 size={17} className="animate-spin" /> : <Search size={17} />}
            {busy ? "Checking…" : "Check wallet"}
          </button>
        </form>
        <p className="mt-3 text-xs text-slate-400">
          Read-only lookup. Enter a public address only. No wallet connection or signature required.
        </p>
        {error && (
          <p className="mt-3 text-sm text-amber-200" role="alert">
            {error}
          </p>
        )}
      </section>
      {busy && (
        <p role="status" className="py-4 text-center text-sm text-cyan-200">
          Checking finalized transactions and wallet signatures…
        </p>
      )}
      {result && address === result.wallet && <Report data={result} key={result.asOf} />}
      <div className="grid gap-3 md:grid-cols-2">
        <section className="launch-card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="text-emerald-400" size={18} />
            What counts
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            We verify the wallet’s signature and require the same wallet as the initial mint authority. A
            successful SPL Token or Token-2022 initialization counts once per mint. Changing metadata alone
            never counts.
          </p>
        </section>
        <section className="launch-card p-5">
          <h3 className="flex items-center gap-2 font-semibold">
            <CircleAlert className="text-amber-300" size={18} />
            Limits of the record
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            A recent sample cannot prove who controls a project, whether a token traded, or whether funds are
            safe. Names and tickers come from the mint transaction and may have changed.
          </p>
        </section>
      </div>
    </div>
  );
}
