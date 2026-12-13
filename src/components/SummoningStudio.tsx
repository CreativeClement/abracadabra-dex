"use client";

import { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Keypair, LAMPORTS_PER_SOL, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { AbracadabraClient, CurveType, LaunchMode, Q64_ONE, TargetDex, WSOL_MINT, verifyDevnetLaunchReadiness } from "@abracadabra/sdk";
import { ShieldCheck, Layers, Lock, ExternalLink } from "lucide-react";
import Image from "next/image";

const SLOTS_PER_DAY = 216_000n;

export function SummoningStudio() {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();

  const [name, setName] = useState("Arcane Rabbit");
  const [symbol, setSymbol] = useState("RABBIT");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const uri = "";
  const [launchMode, setLaunchMode] = useState<"SafeLaunch" | "Unverified">("Unverified");
  const [curveType, setCurveType] = useState<"VirtualXYK" | "Piecewise">("VirtualXYK");
  const [bondSol, setBondSol] = useState(1.5);
  const [cliffDays, setCliffDays] = useState(3);
  const [slot0BuySol, setSlot0BuySol] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; msg: string; sig?: string; mint?: string } | null>(null);

  const detailsValid = !!name.trim() && !!symbol.trim() && new TextEncoder().encode(name.trim()).length <= 32 &&
    new TextEncoder().encode(symbol.trim()).length <= 10;
  const [networkStatus,setNetworkStatus] = useState("");
  const [checking,setChecking] = useState(false);
  const checkNetwork = async () => {
    setChecking(true);
    try {
      await verifyDevnetLaunchReadiness(connection, WSOL_MINT);
      setNetworkStatus("Program and configuration checks passed. Lifecycle verification is separate.");
    } catch (e) {
      setNetworkStatus(e instanceof Error ? e.message : "Devnet check unavailable.");
    } finally { setChecking(false); }
  };

  const handleSummon = async () => {
    if (process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true") {
      setResult({ ok: false, msg: "Preview only: launches are disabled until Devnet program and custody verification passes." });
      return;
    }
    if (!publicKey || !signTransaction) {
      setResult({ ok: false, msg: "Connect Phantom or Solflare in the top bar to sign initialize_launch." });
      return;
    }

    setSubmitting(true);
    setResult(null);

    try {
      if (!detailsValid) {
        throw new Error("Enter a name up to 32 bytes and a symbol up to 10 bytes.");
      }
      if (uri.trim()) {
        throw new Error("Metadata URI is not supported by the deployed launch program yet.");
      }
      const readiness = await verifyDevnetLaunchReadiness(connection, WSOL_MINT);
      const baseMintKp = Keypair.generate();
      const treasury = readiness.treasury;
      const totalSupply = 1_000_000_000_000_000n; // 1B @ 6 decimals
      const curveAlloc = 960_000_000_000_000n;  // 96% on curve, 4% locked in CreatorEscrow (<=5% cap!)
      const initialQuoteLamports = BigInt(Math.floor(slot0BuySol * LAMPORTS_PER_SOL));

      const creatorQuoteAta = getAssociatedTokenAddressSync(
        WSOL_MINT,
        publicKey,
        false,
        TOKEN_PROGRAM_ID
      );
      const treasuryQuoteAta = getAssociatedTokenAddressSync(
        WSOL_MINT,
        treasury,
        true,
        TOKEN_PROGRAM_ID
      );
      const preIxs: TransactionInstruction[] = [
        createAssociatedTokenAccountIdempotentInstruction(
          publicKey,
          creatorQuoteAta,
          publicKey,
          WSOL_MINT,
          TOKEN_PROGRAM_ID
        ),
      ];
      if (!treasuryQuoteAta.equals(creatorQuoteAta)) {
        preIxs.push(createAssociatedTokenAccountIdempotentInstruction(
          publicKey,
          treasuryQuoteAta,
          treasury,
          WSOL_MINT,
          TOKEN_PROGRAM_ID
        ));
      }
      if (initialQuoteLamports > 0n) {
        preIxs.push(
          SystemProgram.transfer({
            fromPubkey: publicKey,
            toPubkey: creatorQuoteAta,
            lamports: Number(initialQuoteLamports),
          }),
          createSyncNativeInstruction(creatorQuoteAta, TOKEN_PROGRAM_ID)
        );
      }

      const segmentSupplyCap = [
        240_000_000_000_000n,
        480_000_000_000_000n,
        720_000_000_000_000n,
        960_000_000_000_000n,
        0n,
        0n,
        0n,
        0n,
      ];
      const segmentPriceQ64 = [
        Q64_ONE / 16_000n,
        Q64_ONE / 10_000n,
        Q64_ONE / 6_000n,
        Q64_ONE / 3_500n,
        0n,
        0n,
        0n,
        0n,
      ];

      const client = new AbracadabraClient(connection);
      const execOpts = {
        useJitoBundle: false,
        useSwqosDualSubmit: false,
        jitoTipLamports: 0,
        priorityFeeMicroLamports: 0,
      };

      const tx = await client.prepareLaunchTransaction(
        {
          creator: publicKey,
          baseMint: baseMintKp.publicKey,
          quoteMint: WSOL_MINT,
          treasury,
          programId: readiness.programId,
          name: name.trim(),
          symbol: symbol.trim(),
          uri,
          launchMode: launchMode === "SafeLaunch" ? LaunchMode.SafeLaunch : LaunchMode.Unverified,
          targetDex: TargetDex.RaydiumCpmm,
          curveType: curveType === "VirtualXYK" ? CurveType.VirtualXYK : CurveType.PiecewiseLinear,
          totalSupply,
          curveAllocationTokens: curveAlloc,
          virtualBaseReserves: 1_073_000_000_000_000n,
          virtualQuoteReserves: 30_000_000_000n,
          graduationQuoteThreshold: 85_000_000_000n,
          segmentPriceQ64,
          segmentSupplyCap,
          activeSegments: 4,
          deadlineDurationSlots: 14n * SLOTS_PER_DAY,
          decayDurationSlots: 50n,
          sniperStartBps: 1_500,
          baseFeeBps: 75,
          creatorFeeShareBps: 4_000,
          referralShareBps: 2_000,
          antiBundleWindowSlots: 100n,
          maxTokensPerSlot: 15_000_000_000_000n, // 1.50%
          maxTokensPerTx: 5_000_000_000_000n,    // 0.50%
          creatorCliffSlots: BigInt(cliffDays) * SLOTS_PER_DAY,
          creatorVestingDurationSlots: 7n * SLOTS_PER_DAY,
          bondLamports:
            launchMode === "SafeLaunch" ? BigInt(Math.floor(bondSol * LAMPORTS_PER_SOL)) : 0n,
          creatorInitialQuoteIn: initialQuoteLamports,
        },
        execOpts,
        preIxs
      );

      if (tx.serialize().length > 1232) {
        throw new Error("The launch transaction exceeds Solana's packet limit. Shorten the token name or symbol.");
      }

      tx.sign([baseMintKp]);
      const fullySigned = await signTransaction(tx);
      const { signature } = await client.sendSignedTransaction(fullySigned, execOpts);

      setResult({
        ok: true,
        msg: `Devnet launch confirmed. Mint: ${baseMintKp.publicKey.toBase58()}. Token metadata display is not implemented yet.`,
        sig: signature,
        mint: baseMintKp.publicKey.toBase58(),
      });
    } catch (err) {
      setResult({
        ok: false,
        msg: err instanceof Error ? err.message : "Launch transaction failed",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";

  return (
    <div className="max-w-4xl mx-auto launch-card observatory-panel p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3.5">
          <Image src="/brand/abracadabra-mascot.webp" alt="Abracadabra black cat magician logo" width={60} height={60} className="rounded-xl" />
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-launch-cyan">Launch setup</div>
            <h2 className="text-xl font-extrabold">Create your token</h2>
            <p className="text-xs text-slate-400">
              Three steps to prepare a Devnet launch. Review the configuration before a wallet signature is available.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-launch-cyan/15 border border-launch-cyan/35 text-launch-cyan font-mono text-xs">
          Devnet staging only
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-3" aria-label="Summoning steps">
        {[
          [1, "Token details", "Name and ticker"],
          [2, "Launch rules", "Curve and vesting"],
          [3, "Review", "Check before signing"],
        ].map(([stepNumber, title, detail]) => (
          <button type="button" key={stepNumber} disabled={stepNumber !== 1 && !detailsValid} onClick={() => setStep(stepNumber as 1 | 2 | 3)} className={`ritual-step flex items-center gap-3 rounded-xl px-3 py-3 text-left disabled:opacity-40 ${step === stepNumber ? "border-launch-cyan/60 bg-launch-cyan/10" : ""}`} aria-current={step === stepNumber ? "step" : undefined}>
            <span className="font-mono text-sm font-bold text-launch-cyan">0{stepNumber}</span>
            <div><div className="text-xs font-bold text-white">{title}</div><div className="text-[11px] text-slate-400">{detail}</div></div>
          </button>
        ))}
      </div>

      {step === 1 && <section className="space-y-5" aria-label="Token details">
      <div className="flex items-baseline gap-3"><span className="font-mono text-launch-cyan">01</span><h3 className="text-sm font-bold">Token details</h3></div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-mono text-slate-400">Token Name</label>
          <input
            value={name}
            maxLength={32}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-navy-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-mono text-slate-400">Ticker Symbol</label>
          <input
            value={symbol}
            maxLength={10}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            className="w-full bg-navy-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm font-mono"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-mono text-slate-400">Metadata JSON URI (unavailable)</label>
          <input
            value={uri}
            disabled
            className="w-full bg-navy-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs font-mono"
          />
        </div>
      </div>
      <p className="text-xs text-amber-200 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3">Token name and symbol are a setup draft. On-chain display metadata is not implemented yet, so wallets may show the mint address.</p>
      {!detailsValid && <p role="alert" className="text-xs text-rose-300">Enter a name up to 32 UTF-8 bytes and a ticker up to 10 bytes.</p>}
      <div className="flex justify-end"><button type="button" onClick={() => setStep(2)} disabled={!detailsValid} className="launch-cta rounded-xl px-5 py-2.5 text-sm disabled:opacity-40">Continue to launch rules →</button></div>
      </section>}

      {step === 2 && <section className="space-y-5" aria-label="Launch rules">
      <div className="flex items-baseline gap-3"><span className="font-mono text-launch-cyan">02</span><h3 className="text-sm font-bold">Launch rules</h3><span className="text-xs text-slate-400">Curve, vesting, and supported route.</span></div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-navy-950 p-4 rounded-xl border border-white/10 space-y-2">
          <div className="font-bold flex items-center gap-1.5 text-launch-buy">
            <ShieldCheck className="w-4 h-4" /> Launch Tier
          </div>
          {(["SafeLaunch", "Unverified"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setLaunchMode(m)}
              className={`w-full py-2 rounded-lg font-mono border ${
                launchMode === m
                  ? "bg-launch-buy/15 border-launch-buy text-launch-buy font-bold"
                  : "border-white/10 text-slate-400"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="bg-navy-950 p-4 rounded-xl border border-white/10 space-y-2">
          <div className="font-bold flex items-center gap-1.5 text-launch-cyan">
            <Layers className="w-4 h-4" /> Bonding Curve
          </div>
          {(["VirtualXYK", "Piecewise"] as const).map((c) => (
            <button
              key={c}
              onClick={() => { setCurveType(c); setSlot0BuySol(0); }}
              className={`w-full py-2 rounded-lg font-mono border ${
                curveType === c
                  ? "bg-launch-cyan/20 border-launch-cyan text-white font-bold"
                  : "border-white/10 text-slate-400"
              }`}
            >
              {c === "Piecewise" ? "Piecewise (4 segments)" : "Virtual X·Y = K"}
            </button>
          ))}
        </div>

        <div className="bg-navy-950 p-4 rounded-xl border border-white/10 space-y-2">
          <div className="font-bold text-white">Graduation DEX</div>
          <div className="w-full py-2 rounded-lg font-mono border bg-launch-violet/25 border-launch-violet text-launch-cyan font-bold">Raydium CPMM (Devnet)</div>
          <p className="text-slate-400">Meteora graduation is unavailable.</p>
        </div>
      </div>

      <div className="bg-navy-950 p-4 rounded-xl border border-white/10 space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-launch-cyan flex items-center gap-2">
          <Lock className="w-4 h-4" /> CreatorEscrow Vesting &amp; SafeLaunch Bond
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs font-mono">
          <label className="space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">SafeLaunch Bond</span>
              <span className="text-launch-buy">{bondSol} SOL</span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              disabled={launchMode !== "SafeLaunch"}
              step={0.5}
              value={bondSol}
              onChange={(e) => setBondSol(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </label>

          <label className="space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">Post-Grad Cliff</span>
              <span className="text-launch-cyan">{cliffDays} Days (min 3d)</span>
            </div>
            <input
              type="range"
              min={3}
              max={30}
              value={cliffDays}
              onChange={(e) => setCliffDays(Number(e.target.value))}
              className="w-full accent-violet-400"
            />
          </label>

          <label className="space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">Slot-0 Escrow Buy</span>
              <span className="text-white">{slot0BuySol.toFixed(2)} SOL (includes 4% allocation in cap)</span>
            </div>
            <input
              type="range"
              min={0}
              max={curveType === "VirtualXYK" ? 0.30 : 0.70}
              step={0.05}
              value={slot0BuySol}
              onChange={(e) => setSlot0BuySol(Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </label>
        </div>
      </div>
      <div className="flex justify-between gap-3"><button type="button" onClick={() => setStep(1)} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm text-slate-300">← Back</button><button type="button" onClick={() => setStep(3)} className="launch-cta rounded-xl px-5 py-2.5 text-sm">Review launch →</button></div>
      </section>}

      {step === 3 && <section className="space-y-5" aria-label="Review launch">
      <div className="flex items-baseline gap-3"><span className="font-mono text-launch-cyan">03</span><h3 className="text-sm font-bold">Review launch</h3><span className="text-xs text-slate-400">Check the setup before signing.</span></div>
      <dl className="grid gap-3 sm:grid-cols-2 text-sm">
        {[["Token", `${name.trim() || "Unnamed"} ($${symbol.trim() || "?"})`], ["Network", "Solana Devnet"], ["Launch mode", launchMode], ["Bonding curve", curveType], ["Graduation target", "85 SOL → Raydium CPMM"], ["Creator allocation", "4% in CreatorEscrow"], ["Vesting cliff", `${cliffDays} days`], ["SafeLaunch bond", launchMode === "SafeLaunch" ? `${bondSol} SOL` : "None"], ["Initial escrow buy", `${slot0BuySol.toFixed(2)} SOL`], ["Metadata", "Unavailable"]].map(([label, value]) => <div key={label} className="rounded-xl border border-white/10 bg-navy-950 p-3"><dt className="text-xs text-slate-400">{label}</dt><dd className="mt-1 font-semibold text-white">{value}</dd></div>)}
      </dl>
      <p className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-amber-100">This is a setup preview. The public Devnet program and launch flow have not been verified, so no wallet signature or transaction will be requested.</p>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="button" className="profile-secondary" onClick={checkNetwork} disabled={checking}>{checking ? "Checking…" : "Check Devnet readiness"}</button>
        <span role="status" className="text-slate-300">{networkStatus}</span>
      </div>
      <button
        disabled={submitting || !detailsValid || process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true"}
        onClick={handleSummon}
        className="w-full py-3.5 rounded-xl text-sm uppercase tracking-wider launch-cta disabled:opacity-50"
      >
        {submitting ? "Awaiting Wallet Signature..." : process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING === "true" ? `Sign & Launch $${symbol}` : "Devnet launch unavailable"}
      </button>
      <button type="button" onClick={() => setStep(2)} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm text-slate-300">← Edit launch rules</button>
      </section>}

      {result && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-mono space-y-1 ${
            result.ok
              ? "bg-launch-buy/15 border-launch-buy/35 text-launch-buy"
              : "bg-launch-sell/15 border-launch-sell/35 text-rose-200"
          }`}
        >
          <div>{result.msg}</div>
          {result.mint && <div className="text-slate-300">Base Mint: {result.mint}</div>}
          {result.sig && (
            <a
              href={`https://explorer.solana.com/tx/${result.sig}?cluster=${cluster}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline text-white"
            >
              Inspect Launch Tx on Solana Explorer <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
