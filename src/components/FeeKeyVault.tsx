"use client";

import { useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import {
  AbracadabraClient,
  WSOL_MINT,
  buildClaimVestedIx,
  buildHarvestLpFeesIx,
  deriveCreatorEscrowPda,
  deriveFeeKeyMintPda,
  deriveFeeVaultPda,
  deriveLaunchPoolPda,
} from "@abracadabra/sdk";
import { KeyRound, Coins, ShieldCheck, Sparkles, ExternalLink } from "lucide-react";

export function FeeKeyVault() {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  const [baseMintInput, setBaseMintInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string; sig?: string } | null>(null);

  const execAction = async (kind: "harvest" | "claim") => {
    if (process.env.NEXT_PUBLIC_ENABLE_LIVE_TRADING !== "true") {
      setStatus({ ok: false, msg: "Preview only: claims are disabled until Devnet verification passes." });
      return;
    }
    if (!publicKey || !signTransaction) {
      setStatus({ ok: false, msg: "Connect Phantom or Solflare in the top bar first." });
      return;
    }
    setBusy(true);
    setStatus(null);
    try {
      const baseMint = new PublicKey(baseMintInput.trim());
      const [pool] = deriveLaunchPoolPda(baseMint);
      const [creatorEscrow] = deriveCreatorEscrowPda(pool);
      const [feeVault] = deriveFeeVaultPda(pool);
      const [feeKeyMint] = deriveFeeKeyMintPda(pool);
      const treasury = new PublicKey(
        process.env.NEXT_PUBLIC_PROTOCOL_TREASURY || publicKey.toBase58()
      );

      const ix =
        kind === "claim"
          ? buildClaimVestedIx({
              creator: publicKey,
              baseMint,
              escrowTokenVault: getAssociatedTokenAddressSync(baseMint, creatorEscrow, true, TOKEN_2022_PROGRAM_ID),
              creatorBaseAta: getAssociatedTokenAddressSync(baseMint, publicKey, false, TOKEN_2022_PROGRAM_ID),
              baseTokenProgram: TOKEN_2022_PROGRAM_ID,
            })
          : buildHarvestLpFeesIx({
              caller: publicKey,
              launchPool: pool,
              rewardMint: WSOL_MINT,
              feeCollectionVault: getAssociatedTokenAddressSync(WSOL_MINT, feeVault, true, TOKEN_PROGRAM_ID),
              feeKeyHolderNftAta: getAssociatedTokenAddressSync(feeKeyMint, publicKey, false, TOKEN_2022_PROGRAM_ID),
              feeKeyHolderRewardAta: getAssociatedTokenAddressSync(WSOL_MINT, publicKey, false, TOKEN_PROGRAM_ID),
              referrerOrHoldersRewardAta: getAssociatedTokenAddressSync(WSOL_MINT, treasury, true, TOKEN_PROGRAM_ID),
              treasuryRewardAta: getAssociatedTokenAddressSync(WSOL_MINT, treasury, true, TOKEN_PROGRAM_ID),
              rewardTokenProgram: TOKEN_PROGRAM_ID,
            });

      const client = new AbracadabraClient(connection);
      const opts = {
        useJitoBundle: false,
        useSwqosDualSubmit: true,
        jitoTipLamports: 0,
        priorityFeeMicroLamports: 100_000,
      };
      const tx = await client.prepareTransaction(publicKey, [ix], opts);
      const signed = await signTransaction(tx);
      const { signature } = await client.sendSignedTransaction(signed, opts);

      setStatus({
        ok: true,
        msg:
          kind === "harvest"
            ? "Submitted harvest_lp_fees transaction!"
            : "Submitted claim_vested transaction!",
        sig: signature,
      });
    } catch (err) {
      setStatus({
        ok: false,
        msg: err instanceof Error ? err.message : "Enter a valid deployed Base Mint pubkey first.",
      });
    } finally {
      setBusy(false);
    }
  };

  const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <section className="launch-card p-6 space-y-3 border-launch-cyan/25" aria-labelledby="fee-pulse-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="fee-pulse-title" className="text-lg font-extrabold text-launch-cyan">Fee Pulse concept</h2>
          <span className="rounded-full border border-amber-400/40 px-2.5 py-1 text-[11px] font-mono text-amber-200">NOT ACTIVE</span>
        </div>
        <p className="text-sm text-slate-300">
          Creators could opt to direct a bounded share of fees they actually earn toward transparent token purchases and burns.
          Every action would link to a confirmed transaction and the fee source. No fixed trade interval or return is promised.
        </p>
        <div className="grid gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-navy-950 p-3"><strong className="block text-white">1. Verify fees</strong><span className="text-slate-400">Prove the DEX fee claim and vault deposit.</span></div>
          <div className="rounded-lg border border-white/10 bg-navy-950 p-3"><strong className="block text-white">2. Opt in with limits</strong><span className="text-slate-400">Cap spend, slippage, cadence, and routes on-chain.</span></div>
          <div className="rounded-lg border border-white/10 bg-navy-950 p-3"><strong className="block text-white">3. Show proof</strong><span className="text-slate-400">Publish fee, purchase, burn, and paused-state evidence.</span></div>
        </div>
        <p className="text-xs text-amber-200">Fee collection and automated trades are not implemented. Locked liquidity principal would never fund this feature.</p>
      </section>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="launch-card p-5 space-y-1">
          <div className="text-xs font-mono text-slate-400">Creator Fee Key Model</div>
          <div className="text-2xl font-extrabold font-mono text-launch-cyan">1-of-1 NFT</div>
          <div className="text-[11px] text-slate-400">Fee collection route pending verification</div>
        </div>
        <div className="launch-card p-5 space-y-1">
          <div className="text-xs font-mono text-slate-400">Proposed deposit split</div>
          <div className="text-2xl font-extrabold font-mono text-white">50 / 25 / 25</div>
          <div className="text-[11px] text-launch-buy">Creator / Community &amp; Referrers / $ABRA Treasury</div>
        </div>
        <div className="launch-card p-5 space-y-1">
          <div className="text-xs font-mono text-slate-400">LP custody proof</div>
          <div className="text-2xl font-extrabold font-mono text-amber-300">Pending</div>
          <div className="text-[11px] text-slate-400">Verify deployed bytes and LP vault before trusting a launch</div>
        </div>
      </div>

      <div className="launch-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-launch-cyan" />
            <h3 className="font-extrabold text-base">Fee Key &amp; CreatorEscrow Preview</h3>
          </div>
          <span className="text-xs font-mono text-launch-buy flex items-center gap-1">
            <ShieldCheck className="w-4 h-4" /> LP custody unverified
          </span>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-mono text-slate-400">
            Graduated Pool Base Mint Address (Token-2022)
          </label>
          <input
            value={baseMintInput}
            onChange={(e) => setBaseMintInput(e.target.value)}
            placeholder="Paste a launched Base Mint pubkey..."
            className="w-full bg-navy-950 border border-white/15 rounded-xl px-4 py-2.5 text-xs font-mono text-white focus:outline-none focus:border-launch-cyan"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            disabled={busy}
            onClick={() => execAction("harvest")}
            className="px-5 py-2.5 rounded-xl text-xs launch-cta flex items-center gap-1.5 disabled:opacity-50"
          >
            <Coins className="w-4 h-4" /> Fee Claim Preview
          </button>
          <button
            disabled={busy}
            onClick={() => execAction("claim")}
            className="px-5 py-2.5 rounded-xl text-xs bg-navy-800 border border-launch-cyan/40 text-launch-cyan hover:bg-navy-700 font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" /> Sign &amp; Claim Vested Escrow + Bond
          </button>
        </div>

        {status && (
          <div
            className={`p-3 rounded-xl border text-xs font-mono space-y-1 ${
              status.ok
                ? "bg-launch-buy/15 border-launch-buy/35 text-launch-buy"
                : "bg-launch-sell/15 border-launch-sell/35 text-rose-200"
            }`}
          >
            <div>{status.msg}</div>
            {status.sig && (
              <a
                href={`https://explorer.solana.com/tx/${status.sig}?cluster=${cluster}`}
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
    </div>
  );
}
