"use client";

import { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { AbracadabraClient, WSOL_MINT, deriveLaunchPoolPda } from "@abracadabra/sdk";
import { Flame, ShieldCheck, AlertTriangle, Zap, Sparkles, Search, KeyRound } from "lucide-react";
import type { TokenPoolSummary } from "@/lib/mockData";

type FilterTab = "SafeLaunch" | "HeatingUp" | "Graduated" | "Quarantined";

export function DiscoveryBoard({
  pools,
  onOpenTerminal,
  onOpenStudio,
}: {
  pools: TokenPoolSummary[];
  onOpenTerminal: (pool: TokenPoolSummary) => void;
  onOpenStudio: () => void;
}) {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();

  const [filter, setFilter] = useState<FilterTab>("SafeLaunch");
  const [search, setSearch] = useState("");
  const [quickBuySol, setQuickBuySol] = useState("0.5");
  const [quickStatus, setQuickStatus] = useState<string | null>(null);

  const spotlight = pools.find((p) => p.heatingUp && !p.graduated) || pools[0];

  const filtered = pools.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.symbol.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === "SafeLaunch") return p.launchMode === "SafeLaunch";
    if (filter === "HeatingUp") return p.heatingUp;
    if (filter === "Graduated") return p.graduated;
    return p.launchMode === "Unverified" || p.clusteredSupplyPct >= 10;
  });

  const handleQuickBuy = async (e: React.MouseEvent, pool: TokenPoolSummary) => {
    e.stopPropagation();
    if (process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true") {
      setQuickStatus("Preview only: buying is disabled until Devnet verification passes.");
      return;
    }
    if (pool.dataOrigin !== "verified-onchain") {
      setQuickStatus("This is a sample pool. Buying requires an on-chain verified pool feed.");
      return;
    }
    const sol = Number(quickBuySol);
    if (!Number.isFinite(sol) || sol <= 0) return;

    if (!publicKey || !signTransaction) {
      setQuickStatus(`Connect Phantom or Solflare to Quick-Buy ${sol} SOL of $${pool.symbol}`);
      return;
    }

    try {
      setQuickStatus(`Preparing ${sol} SOL Quick-Buy for $${pool.symbol}...`);
      const baseMint = new PublicKey(pool.baseMint);
      const [poolPda] = deriveLaunchPoolPda(baseMint);
      const treasury = new PublicKey(
        process.env.NEXT_PUBLIC_PROTOCOL_TREASURY || publicKey.toBase58()
      );

      const baseVault = getAssociatedTokenAddressSync(baseMint, poolPda, true, TOKEN_2022_PROGRAM_ID);
      const quoteVault = getAssociatedTokenAddressSync(WSOL_MINT, poolPda, true, TOKEN_PROGRAM_ID);
      const traderBaseAta = getAssociatedTokenAddressSync(baseMint, publicKey, false, TOKEN_2022_PROGRAM_ID);
      const traderQuoteAta = getAssociatedTokenAddressSync(WSOL_MINT, publicKey, false, TOKEN_PROGRAM_ID);
      const treasuryQuoteAta = getAssociatedTokenAddressSync(WSOL_MINT, treasury, true, TOKEN_PROGRAM_ID);

      const lamports = BigInt(Math.floor(sol * LAMPORTS_PER_SOL));
      const preIxs: TransactionInstruction[] = [
        createAssociatedTokenAccountIdempotentInstruction(publicKey, traderBaseAta, publicKey, baseMint, TOKEN_2022_PROGRAM_ID),
        createAssociatedTokenAccountIdempotentInstruction(publicKey, traderQuoteAta, publicKey, WSOL_MINT, TOKEN_PROGRAM_ID),
        SystemProgram.transfer({ fromPubkey: publicKey, toPubkey: traderQuoteAta, lamports: Number(lamports) }),
        createSyncNativeInstruction(traderQuoteAta, TOKEN_PROGRAM_ID),
      ];

      const client = new AbracadabraClient(connection);
      const opts = {
        useJitoBundle: false,
        useSwqosDualSubmit: true,
        jitoTipLamports: 0,
        priorityFeeMicroLamports: 100_000,
      };
      const tx = await client.prepareSwapTransaction(
        {
          trader: publicKey,
          baseMint,
          quoteMint: WSOL_MINT,
          baseVault,
          quoteVault,
          traderBaseAta,
          traderQuoteAta,
          treasuryQuoteAta,
          baseTokenProgram: TOKEN_2022_PROGRAM_ID,
          quoteTokenProgram: TOKEN_PROGRAM_ID,
          isBuy: true,
          amountIn: lamports,
          minAmountOut: 1n,
        },
        opts,
        preIxs
      );
      const signed = await signTransaction(tx);
      const { signature } = await client.sendSignedTransaction(signed, opts);
      setQuickStatus(`Quick-Buy submitted for $${pool.symbol}: ${signature.slice(0, 12)}...`);
    } catch (err) {
      setQuickStatus(err instanceof Error ? err.message : "Quick-Buy cancelled");
    }
  };

  return (
    <div className="space-y-6">
      {/* Raydium LaunchLab Hero + Heating Up Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 launch-card observatory-hero p-6 flex flex-col justify-between relative overflow-hidden">
          <div aria-hidden="true" className="observatory-orbit" />
          <div className="space-y-3 max-w-md relative z-10">
            <div className="text-[11px] uppercase tracking-[0.28em] font-mono text-launch-violet">Abracadabra LaunchLab</div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-launch-cyan/15 border border-launch-cyan/30 text-[11px] font-mono text-launch-cyan">
              <ShieldCheck className="w-3.5 h-3.5" /> SAMPLE LAUNCHPAD • DEVNET VERIFICATION PENDING
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Every launch begins with a spell.{" "}
              <span className="bg-gradient-to-r from-launch-cyan via-launch-blue to-launch-violet bg-clip-text text-transparent">
                Trust begins with proof.
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Set up a token, inspect the curve and vesting rules, then review the launch. This preview uses sample pools; public Devnet launch verification is pending.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-5">
            <button
              onClick={onOpenStudio}
              className="px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider launch-cta flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" /> Set up a launch
            </button>
            <a href="/exit-lab" className="rounded-xl border border-launch-cyan/40 px-4 py-2.5 text-xs font-bold text-launch-cyan hover:bg-launch-cyan/10">Trade Lab</a>
            <a href="/exit-lab?tab=pools" className="rounded-xl border border-launch-violet/50 px-4 py-2.5 text-xs font-bold text-violet-200 hover:bg-launch-violet/10">Pools &amp; staking</a>
            <a href="/exit-lab?tab=launches" className="rounded-xl border border-launch-cyan/40 px-4 py-2.5 text-xs font-bold text-launch-cyan hover:bg-launch-cyan/10">Launch Circle</a>
            <span className="text-xs text-slate-400">Preview configuration · 85 SOL target · Raydium CPMM route</span>
          </div>
        </div>

        {spotlight && (
          <div
            onClick={() => onOpenTerminal(spotlight)}
            className="lg:col-span-5 launch-card p-5 border-launch-cyan/35 cursor-pointer hover:border-launch-cyan transition flex flex-col justify-between space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-launch-amber font-bold">
                  <Flame className="w-4 h-4 fill-launch-amber/30" /> HEATING UP SPOTLIGHT
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <h2 className="text-xl font-extrabold font-mono">${spotlight.symbol}</h2>
                  <span className="text-xs text-slate-400">{spotlight.name}</span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-navy-800 border border-white/10 text-[11px] font-mono text-launch-cyan">
                {spotlight.targetDex}
              </span>
            </div>

            <p className="text-xs text-slate-300 line-clamp-2">{spotlight.tagline}</p>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-400">Bonding Curve Progress</span>
                <span className="text-launch-cyan font-bold">
                  {spotlight.realQuoteSol} / {spotlight.graduationTargetSol} SOL ({spotlight.graduationPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-navy-950 overflow-hidden border border-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-launch-cyan via-launch-blue to-launch-violet"
                  style={{ width: `${spotlight.graduationPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 text-xs font-mono">
              <div>
                <span className="text-slate-400">MCap </span>
                <span className="text-white font-bold">${spotlight.marketCapUsd.toLocaleString()}</span>
              </div>
              <button
                onClick={(e) => handleQuickBuy(e, spotlight)}
                className="px-3.5 py-1.5 rounded-lg bg-launch-buy/15 border border-launch-buy/40 text-launch-buy font-bold hover:bg-launch-buy hover:text-navy-950 transition flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" /> Buy {quickBuySol} SOL
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filter Pills + Search + Inline Quick-Buy Toolbar */}
      <div className="launch-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "SafeLaunch", label: "🛡 Sample SafeLaunch" },
              { id: "HeatingUp", label: "🔥 Heating Up" },
              { id: "Graduated", label: "🎓 Graduated" },
              { id: "Quarantined", label: "⚠ Quarantined / Degen" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                filter === t.id
                  ? "launch-cta"
                  : "bg-navy-950 text-slate-400 hover:text-white border border-white/10"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticker or mint..."
              className="bg-navy-950 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs font-mono focus:outline-none focus:border-launch-cyan"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-navy-950 border border-launch-buy/35 rounded-xl px-3 py-1 text-xs font-mono">
            <Zap className="w-3.5 h-3.5 text-launch-buy" />
            <span className="text-slate-400">Quick-Buy</span>
            <input
              type="number"
              step="0.1"
              value={quickBuySol}
              onChange={(e) => setQuickBuySol(e.target.value)}
              className="w-14 bg-navy-800 border border-white/10 rounded px-1.5 py-0.5 text-center text-white font-bold"
            />
            <span className="text-launch-buy font-bold">SOL</span>
          </div>
        </div>
      </div>

      {filter === "Quarantined" && (
        <div className="p-3.5 rounded-xl bg-launch-sell/10 border border-launch-sell/35 flex items-center gap-2.5 text-xs text-rose-200">
          <AlertTriangle className="w-4 h-4 text-launch-sell shrink-0" />
          <span>
            <strong>Sample quarantine view:</strong> These example pools illustrate risk labels. No live Sybil scan, bond check, or trading decision is available here.
          </span>
        </div>
      )}

      {quickStatus && (
        <div className="px-4 py-2.5 rounded-xl bg-launch-cyan/10 border border-launch-cyan/30 text-xs font-mono text-launch-cyan">
          {quickStatus}
        </div>
      )}

      {/* Raydium LaunchLab Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((pool) => (
          <div
            key={pool.id}
            onClick={() => onOpenTerminal(pool)}
            className="launch-card p-5 hover:border-launch-cyan/50 transition cursor-pointer flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold font-mono text-base text-white">
                      ${pool.symbol}
                    </span>
                    <span className="text-xs text-slate-400">{pool.name}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    {pool.launchMode === "SafeLaunch" ? (
                      <span className="px-2 py-0.5 rounded bg-launch-buy/15 border border-launch-buy/30 text-[10px] font-mono text-launch-buy">
                        SafeLaunch • {pool.creatorBondSol} SOL Bond
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-launch-sell/15 border border-launch-sell/30 text-[10px] font-mono text-launch-sell">
                        Unverified • {pool.clusteredSupplyPct}% Cluster
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-navy-800 text-[10px] font-mono text-slate-300">
                      {pool.curveType}
                    </span>
                    {pool.feeKeyMinted && (
                      <span className="px-2 py-0.5 rounded bg-launch-violet/20 text-[10px] font-mono text-launch-cyan flex items-center gap-1">
                        <KeyRound className="w-2.5 h-2.5" /> Fee Key Sample
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono">
                  <div className="text-xs text-slate-400">MCap</div>
                  <div className="text-sm font-bold text-launch-cyan">
                    ${pool.marketCapUsd.toLocaleString()}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-400 line-clamp-2">{pool.tagline}</p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-slate-400">Curve → {pool.targetDex}</span>
                <span className="text-white font-semibold">
                  {pool.realQuoteSol}/{pool.graduationTargetSol} SOL ({pool.graduationPct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-navy-950 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    pool.graduated
                      ? "bg-launch-buy"
                      : "bg-gradient-to-r from-launch-cyan via-launch-blue to-launch-violet"
                  }`}
                  style={{ width: `${pool.graduationPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs font-mono">
                <span className="text-slate-400">
                  24h Vol: <strong className="text-slate-200">{pool.volume24hSol} SOL</strong>
                </span>
                <button
                  onClick={(e) => handleQuickBuy(e, pool)}
                  className="px-3 py-1.5 rounded-lg bg-launch-buy/15 border border-launch-buy/35 text-launch-buy font-bold hover:bg-launch-buy hover:text-navy-950 transition flex items-center gap-1"
                >
                  <Zap className="w-3 h-3" /> {quickBuySol} SOL
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
