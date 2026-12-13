"use client";

import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  AbracadabraClient,
  WSOL_MINT,
  deriveLaunchPoolPda,
  quoteSwapExactIn,
} from "@abracadabra/sdk";
import {
  ShieldCheck,
  Zap,
  Radio,
  Lock,
  CheckCircle2,
  ExternalLink,
  AlertCircle,
  SlidersHorizontal,
} from "lucide-react";
import { OhlcvChart } from "./OhlcvChart";
import { SybilBubbleMap } from "./SybilBubbleMap";
import {
  fetchLivePoolSnapshot,
  mergeSnapshotIntoSummary,
  parseWsTradeMessage,
} from "@/lib/abraApiClient";
import type { LiveTradeTick, TokenPoolSummary } from "@/lib/mockData";

const PRIORITY_MICRO_LAMPORTS = {
  Fast: 25_000,
  Turbo: 150_000,
  Arcane: 500_000,
} as const;

export function TradingTerminal({ pool: initialPool }: { pool: TokenPoolSummary }) {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();

  const [pool, setPool] = useState<TokenPoolSummary>(initialPool);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("0.5");
  const [slippagePct, setSlippagePct] = useState("1.0");
  const [useJito, setUseJito] = useState(false);
  const [useSwqos, setUseSwqos] = useState(false);
  const [priorityPreset, setPriorityPreset] = useState<"Fast" | "Turbo" | "Arcane">("Turbo");
  const [showAuditDrawer, setShowAuditDrawer] = useState(false);
  const [decaySlots, setDecaySlots] = useState(initialPool.decaySlotsRemaining);
  const [trades, setTrades] = useState<LiveTradeTick[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [execStatus, setExecStatus] = useState<{ ok: boolean; msg: string; sig?: string } | null>(null);

  // Preview values are static. Only a verified live configuration may read a gateway/feed.
  useEffect(() => {
    setPool(initialPool);
    setDecaySlots(initialPool.decaySlotsRemaining);
    setTrades([]);
    if (process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true") return;
    fetchLivePoolSnapshot(initialPool.baseMint).then((snap) => {
      if (snap) setPool((prev) => mergeSnapshotIntoSummary(prev, snap));
    });

    let ws: WebSocket | null = null;
    const wsUrl = process.env.NEXT_PUBLIC_INDEXER_WS_URL;
    if (wsUrl) {
      try {
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          const tick = parseWsTradeMessage(ev.data, initialPool);
          if (tick) setTrades((prev) => [tick, ...prev].slice(0, 14));
        };
      } catch {
        ws = null;
      }
    }

    return () => {
      ws?.close();
    };
  }, [initialPool]);

  // SDK quote against a sample pool state; never present as an on-chain quote.
  const numericAmt = Math.max(0, Number(amount) || 0);
  const amountInRaw =
    side === "buy"
      ? BigInt(Math.floor(numericAmt * LAMPORTS_PER_SOL))
      : BigInt(Math.floor(numericAmt * 1_000_000));

  const simulatedPoolState = {
    totalSupply: 1_000_000_000_000_000n,
    virtualBaseReserves: 1_073_000_000_000_000n,
    virtualQuoteReserves: BigInt(Math.floor((30 + pool.realQuoteSol) * LAMPORTS_PER_SOL)),
    realBaseReserves: 600_000_000_000_000n,
    realQuoteReserves: BigInt(Math.floor(pool.realQuoteSol * LAMPORTS_PER_SOL)),
    graduationQuoteThreshold: 85_000_000_000n,
    launchSlot: 1_000n,
    decayDurationSlots: 50n,
    sniperStartBps: 1_500,
    baseFeeBps: 75,
    creatorFeeShareBps: 4_000,
    referralShareBps: 2_000,
    maxTokensPerTx: 5_000_000_000_000n, // 0.50% per-tx cap
    maxTokensPerSlot: 15_000_000_000_000n, // 1.50% per-slot cap
  };

  const liveQuote = quoteSwapExactIn(
    simulatedPoolState,
    side === "buy",
    amountInRaw,
    1_050n - BigInt(Math.min(50, decaySlots))
  );

  const phaseLabel = pool.graduated
    ? "Phase 3 • Graduated (verify DEX LP custody)"
    : decaySlots > 0
      ? "Phase 1 • LaunchProtection (1.50%/Slot Cap)"
      : "Phase 2 • OrganicDiscovery (0.75% Base Fee)";

  const handleSubmitOrder = async () => {
    if (process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true") {
      setExecStatus({ ok: false, msg: "Preview only: trading is disabled until Devnet verification passes." });
      return;
    }
    if (pool.dataOrigin !== "verified-onchain") {
      setExecStatus({ ok: false, msg: "This sample pool cannot be traded. Load a verified on-chain pool first." });
      return;
    }
    if (!publicKey || !signTransaction) {
      setExecStatus({ ok: false, msg: "Connect Phantom or Solflare in the top bar first." });
      return;
    }
    if (numericAmt <= 0) {
      setExecStatus({ ok: false, msg: "Enter a positive swap amount." });
      return;
    }
    if (side === "buy" && decaySlots > 0 && liveQuote.exceedsTxCap) {
      setExecStatus({
        ok: false,
        msg: "Anti-Rug Guard Blocked: Order exceeds 0.50% per-tx LaunchProtection cap.",
      });
      return;
    }

    setSubmitting(true);
    setExecStatus(null);

    try {
      const baseMint = new PublicKey(pool.baseMint);
      const quoteMint = WSOL_MINT;
      const [poolPda] = deriveLaunchPoolPda(baseMint);
      const treasuryOwner = new PublicKey(
        process.env.NEXT_PUBLIC_PROTOCOL_TREASURY || publicKey.toBase58()
      );

      const baseVault = getAssociatedTokenAddressSync(baseMint, poolPda, true, TOKEN_2022_PROGRAM_ID);
      const quoteVault = getAssociatedTokenAddressSync(quoteMint, poolPda, true, TOKEN_PROGRAM_ID);
      const traderBaseAta = getAssociatedTokenAddressSync(baseMint, publicKey, false, TOKEN_2022_PROGRAM_ID);
      const traderQuoteAta = getAssociatedTokenAddressSync(quoteMint, publicKey, false, TOKEN_PROGRAM_ID);
      const treasuryQuoteAta = getAssociatedTokenAddressSync(quoteMint, treasuryOwner, true, TOKEN_PROGRAM_ID);

      const preIxs: TransactionInstruction[] = [
        createAssociatedTokenAccountIdempotentInstruction(publicKey, traderBaseAta, publicKey, baseMint, TOKEN_2022_PROGRAM_ID),
        createAssociatedTokenAccountIdempotentInstruction(publicKey, traderQuoteAta, publicKey, quoteMint, TOKEN_PROGRAM_ID),
      ];

      const isBuy = side === "buy";
      if (isBuy) {
        preIxs.push(
          SystemProgram.transfer({
            fromPubkey: publicKey,
            toPubkey: traderQuoteAta,
            lamports: Number(amountInRaw),
          }),
          createSyncNativeInstruction(traderQuoteAta, TOKEN_PROGRAM_ID)
        );
      }

      const slipBps = BigInt(Math.max(10, Math.floor((Number(slippagePct) || 1) * 100)));
      const minOut =
        liveQuote.amountOut > 0n
          ? (liveQuote.amountOut * (10_000n - slipBps)) / 10_000n
          : 1n;

      const swqosConn = process.env.NEXT_PUBLIC_SWQOS_RPC_URL
        ? new Connection(process.env.NEXT_PUBLIC_SWQOS_RPC_URL, "processed")
        : undefined;
      const client = new AbracadabraClient(connection, swqosConn);

      const execOpts = {
        useJitoBundle: useJito && process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta",
        useSwqosDualSubmit: useSwqos,
        jitoTipLamports: 1_000_000,
        priorityFeeMicroLamports: PRIORITY_MICRO_LAMPORTS[priorityPreset],
        jitoEndpoint: process.env.NEXT_PUBLIC_JITO_BUNDLE_URL,
      };

      const tx = await client.prepareSwapTransaction(
        {
          trader: publicKey,
          baseMint,
          quoteMint,
          baseVault,
          quoteVault,
          traderBaseAta,
          traderQuoteAta,
          treasuryQuoteAta,
          baseTokenProgram: TOKEN_2022_PROGRAM_ID,
          quoteTokenProgram: TOKEN_PROGRAM_ID,
          isBuy,
          amountIn: amountInRaw,
          minAmountOut: minOut > 0n ? minOut : 1n,
        },
        execOpts,
        preIxs
      );

      const signed = await signTransaction(tx);
      const { signature, landingPath } = await client.sendSignedTransaction(signed, execOpts);

      setExecStatus({
        ok: true,
        msg: `Executed via ${landingPath.toUpperCase()} (${priorityPreset})`,
        sig: signature,
      });
    } catch (err) {
      setExecStatus({
        ok: false,
        msg: err instanceof Error ? err.message : "Swap rejected or failed",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left 8 Columns: Token Header + Audit Drawer + OHLCV + Live Shred Tape */}
      <div className="xl:col-span-8 space-y-4">
        <div className="launch-card p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold font-mono">${pool.symbol}</h2>
              <span className="text-xs text-slate-400">{pool.name}</span>
              <span className="px-2 py-0.5 rounded bg-launch-cyan/15 border border-launch-cyan/30 text-launch-cyan text-[10px] font-mono">
                {pool.targetDex}
              </span>
            </div>
            <div className="text-xs font-mono text-slate-400 mt-1">
              {phaseLabel} • Fee{" "}
              <span className="text-launch-cyan font-bold">
                {(liveQuote.activeFeeBps / 100).toFixed(2)}%
              </span>
            </div>
          </div>

          <button
            onClick={() => setShowAuditDrawer((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-launch-buy/15 border border-launch-buy/35 text-launch-buy text-xs font-semibold flex items-center gap-1.5"
          >
            <ShieldCheck className="w-4 h-4" />
            Sample Token Settings
          </button>
        </div>

        {showAuditDrawer && (
          <div className="launch-card p-4 border-launch-buy/40 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
            <div className="bg-navy-950 p-3 rounded-xl border border-white/10 space-y-1">
              <div className="text-launch-buy flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="w-4 h-4" /> Token-2022 sample
              </div>
              <div className="text-slate-300">Mint and freeze authority: unverified on Devnet</div>
              <div className="text-slate-300">Token extensions: unverified on Devnet</div>
            </div>
            <div className="bg-navy-950 p-3 rounded-xl border border-white/10 space-y-1">
              <div className="text-launch-cyan flex items-center gap-1.5 font-bold">
                <Lock className="w-4 h-4" /> CreatorEscrow PDA
              </div>
              <div className="text-slate-300">Locked Supply: {pool.creatorEscrowPct}% (≤5% Cap)</div>
              <div className="text-slate-300">Cliff: Grad + {pool.creatorCliffHours}h</div>
              <div className="text-slate-300">SafeLaunch Bond: {pool.creatorBondSol} SOL</div>
            </div>
            <div className="bg-navy-950 p-3 rounded-xl border border-white/10 space-y-1">
              <div className="text-launch-violet font-bold">1-of-1 Fee Key NFT</div>
              <div className="text-slate-300">
                Sample status: {pool.feeKeyMinted ? "minted" : "not minted"}
              </div>
              <div className="text-slate-300">LP Custody: not yet verified on Devnet</div>
              <div className="text-slate-300">Fee yield: unverified</div>
            </div>
          </div>
        )}

        <div className="launch-card p-3.5">
          <OhlcvChart basePrice={pool.priceSol} />
        </div>

        <div className="launch-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-launch-cyan">
              <Radio className="w-4 h-4 text-launch-buy" />
              {process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING === "true" ? "Trade feed" : "Trade feed unavailable in preview"}
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING === "true" ? "Verified events only" : "No simulated transactions"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead className="text-slate-500 border-b border-white/10">
                <tr>
                  <th className="text-left py-2">Time</th>
                  <th className="text-left py-2">Side</th>
                  <th className="text-right py-2">SOL</th>
                  <th className="text-right py-2">Tokens</th>
                  <th className="text-left pl-4 py-2">Trader</th>
                  <th className="text-right py-2">Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {trades.length === 0 && (
                  <tr><td colSpan={6} className="py-5 text-center text-slate-400">No verified trades to display.</td></tr>
                )}
                {trades.map((t) => (
                  <tr key={t.id} className="hover:bg-white/[0.02]">
                    <td className="py-1.5 text-slate-400">{t.ts}</td>
                    <td className={`py-1.5 font-bold ${t.isBuy ? "text-launch-buy" : "text-launch-sell"}`}>
                      {t.isBuy ? "BUY" : "SELL"}
                    </td>
                    <td className="py-1.5 text-right">{t.solAmount.toFixed(3)}</td>
                    <td className="py-1.5 text-right text-slate-300">{t.tokenAmount.toLocaleString()}</td>
                    <td className="py-1.5 pl-4 text-slate-400">{t.trader}</td>
                    <td className="py-1.5 text-right">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] ${
                          t.source === "ShredProxy"
                            ? "bg-launch-cyan/15 text-launch-cyan"
                            : "bg-white/5 text-slate-400"
                        }`}
                      >
                        {t.source}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right 4 Columns: Swap & Anti-Rug Guard Card + Dynamic Fee & Graduation Visualizer + Sybil Map */}
      <div className="xl:col-span-4 space-y-4">
        <div className="launch-card p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 bg-navy-950 p-1 rounded-xl border border-white/10">
            <button
              onClick={() => setSide("buy")}
              className={`py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider transition ${
                side === "buy" ? "bg-launch-buy text-navy-950" : "text-slate-400 hover:text-white"
              }`}
            >
              Buy ${pool.symbol}
            </button>
            <button
              onClick={() => setSide("sell")}
              className={`py-2.5 rounded-lg text-xs font-extrabold uppercase tracking-wider transition ${
                side === "sell" ? "bg-launch-sell text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Sell ${pool.symbol}
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-slate-400 font-mono">
              <span>Amount ({side === "buy" ? "SOL" : pool.symbol})</span>
              <span className="flex items-center gap-1">
                <SlidersHorizontal className="w-3 h-3" /> Slippage {slippagePct}%
              </span>
            </div>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-navy-950 border border-white/15 rounded-xl px-4 py-3 text-lg font-mono font-bold text-white focus:outline-none focus:border-launch-cyan"
            />
            <div className="grid grid-cols-4 gap-1.5 font-mono text-xs">
              {(side === "buy" ? ["0.1", "0.5", "1.0", "2.0"] : ["100000", "500000", "1000000", "2500000"]).map((v) => (
                <button
                  key={v}
                  onClick={() => setAmount(v)}
                  className="py-1.5 rounded-lg bg-navy-800 hover:bg-navy-700 border border-white/10 text-slate-300"
                >
                  {side === "buy" ? `${v} SOL` : `${Number(v) / 1000}k`}
                </button>
              ))}
            </div>
          </div>

          {/* Live Anti-Rug Guard & Quote Breakdown */}
          <div className="p-3 rounded-xl bg-navy-950 border border-white/10 space-y-1.5 text-xs font-mono">
            <div className="flex justify-between">
              <span className="text-slate-400">Est. Output</span>
              <span className="text-white font-bold">
                {side === "buy"
                  ? `${(Number(liveQuote.amountOut) / 1e6).toLocaleString(undefined, { maximumFractionDigits: 0 })} ${pool.symbol}`
                  : `${(Number(liveQuote.amountOut) / 1e9).toFixed(4)} SOL`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Price Impact</span>
              <span className={liveQuote.priceImpactBps > 300 ? "text-launch-amber" : "text-launch-buy"}>
                {(liveQuote.priceImpactBps / 100).toFixed(2)}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Active Curve Fee</span>
              <span className="text-launch-cyan">
                {(liveQuote.activeFeeBps / 100).toFixed(2)}%{" "}
                {liveQuote.sniperTaxToPool > 0n && "(Pool-Retained Cushion)"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Sample transaction cap calculation</span>
              <span className={liveQuote.exceedsTxCap && decaySlots > 0 ? "text-launch-sell font-bold" : "text-launch-buy"}>
                {liveQuote.exceedsTxCap && decaySlots > 0 ? "Sample amount exceeds 0.50% cap" : "Within sample cap; no on-chain check"}
              </span>
            </div>
          </div>

          {liveQuote.exceedsTxCap && decaySlots > 0 && side === "buy" && (
            <div className="p-2.5 rounded-lg bg-launch-sell/15 border border-launch-sell/40 text-[11px] font-mono text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-launch-sell shrink-0" />
              <span>Reduce buy size or wait {decaySlots} slots for LaunchProtection to finish.</span>
            </div>
          )}

          <div className="space-y-2 pt-1 border-t border-white/10 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-launch-cyan" /> Optional routing (unavailable in preview)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={useJito}
                  disabled={process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true"}
                  onChange={(e) => setUseJito(e.target.checked)}
                  className="accent-cyan-400 w-4 h-4"
                />
                <input
                  type="checkbox"
                  checked={useSwqos}
                  disabled={process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true"}
                  onChange={(e) => setUseSwqos(e.target.checked)}
                  className="accent-violet-400 w-4 h-4"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 font-mono">
              {(["Fast", "Turbo", "Arcane"] as const).map((preset) => (
                <button
                  key={preset}
                  onClick={() => setPriorityPreset(preset)}
                  className={`py-1.5 rounded-lg border text-[11px] ${
                    priorityPreset === preset
                      ? "bg-launch-cyan/20 border-launch-cyan text-launch-cyan font-bold"
                      : "bg-navy-950 border-white/10 text-slate-400"
                  }`}
                >
                  {preset}
                </button>
              ))}
              <input
                value={slippagePct}
                onChange={(e) => setSlippagePct(e.target.value)}
                title="Slippage %"
                className="bg-navy-950 border border-white/10 rounded-lg text-center text-[11px] text-white"
              />
            </div>
          </div>

          <button
            disabled={submitting || process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true" || pool.dataOrigin !== "verified-onchain"}
            onClick={handleSubmitOrder}
            className={`w-full py-3.5 rounded-xl text-sm uppercase tracking-wider font-extrabold transition disabled:opacity-50 ${
              side === "buy" ? "launch-cta" : "bg-launch-sell text-white hover:brightness-110"
            }`}
          >
            {submitting
              ? "Awaiting Wallet Signature..."
              : process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true" || pool.dataOrigin !== "verified-onchain"
                ? "Trading unavailable in preview"
                : `Sign & ${side === "buy" ? "Buy" : "Sell"} $${pool.symbol}`}
          </button>

          {execStatus && (
            <div
              className={`p-3 rounded-xl border text-xs font-mono space-y-1 ${
                execStatus.ok
                  ? "bg-launch-buy/15 border-launch-buy/35 text-launch-buy"
                  : "bg-launch-sell/15 border-launch-sell/35 text-rose-200"
              }`}
            >
              <div>{execStatus.msg}</div>
              {execStatus.sig && (
                <a
                  href={`https://explorer.solana.com/tx/${execStatus.sig}?cluster=${cluster}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline text-white"
                >
                  View on Solana Explorer <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Dynamic Fee & Graduation Visualizer Card */}
        <div className="launch-card p-4 space-y-3 text-xs font-mono">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white uppercase tracking-wider">
              Graduation &amp; Fee Visualizer
            </span>
            <span className="text-launch-cyan font-bold">
              {pool.realQuoteSol} / {pool.graduationTargetSol} SOL
            </span>
          </div>

          <div className="h-3 w-full rounded-full bg-navy-950 overflow-hidden border border-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-launch-cyan via-launch-blue to-launch-violet"
              style={{ width: `${pool.graduationPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[10px] text-center">
            <div className={`p-2 rounded-lg border ${decaySlots > 0 && !pool.graduated ? "border-launch-cyan bg-launch-cyan/15 text-white" : "border-white/10 text-slate-400"}`}>
              1. Shield ({decaySlots}s)
            </div>
            <div className={`p-2 rounded-lg border ${decaySlots === 0 && !pool.graduated ? "border-launch-cyan bg-launch-cyan/15 text-white" : "border-white/10 text-slate-400"}`}>
              2. Curve (0.75%)
            </div>
            <div className={`p-2 rounded-lg border ${pool.graduated ? "border-launch-buy bg-launch-buy/15 text-launch-buy" : "border-white/10 text-slate-400"}`}>
              3. DEX + Fee Key
            </div>
          </div>
        </div>

        <SybilBubbleMap pool={pool} />
      </div>
    </div>
  );
}
