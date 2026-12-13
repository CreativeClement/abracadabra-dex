"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { ArrowUpRight, ArrowRightLeft, ShieldCheck } from "lucide-react";
import { SOL, USDC, type swapPair } from "@/lib/swapPair";

type Pair = NonNullable<ReturnType<typeof swapPair>>;
type Plugin = {
  init: (options: {
    displayMode: "integrated";
    integratedTargetId: string;
    autoConnect: false;
    formProps: { initialInputMint: string; initialOutputMint: string; fixedMint?: string };
  }) => void;
};

function Mint({ address, side }: { address: string; side: string }) {
  return (
    <div className="py-4">
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-400">{side}</span>
        <span className="text-sm font-semibold">
          {address === SOL ? "SOL (wrapped mint)" : address === USDC ? "USDC" : "Unverified token"}
        </span>
      </div>
      <a
        href={"https://solscan.io/token/" + address}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all font-mono text-xs leading-5 text-launch-cyan hover:underline"
      >
        {address} ↗
      </a>
    </div>
  );
}

function Widget({ pair }: { pair: Pair }) {
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");
  useEffect(() => {
    if (state !== "loading") return;
    const mount = document.getElementById("jupiter-swap")!;
    // Jupiter renders into a shadow root. Observe the visible widget instead
    // of looking for controls in the document outside that root.
    const observe = new ResizeObserver(() => {
      if (mount.offsetHeight > 100) setState("loaded");
    });
    observe.observe(mount);
    const cancel = window.setTimeout(() => setState("failed"), 25000);
    return () => {
      observe.disconnect();
      window.clearTimeout(cancel);
    };
  }, [state]);

  function initialize() {
    if (state !== "loading") return;
    try {
      const plugin = (window as Window & { Jupiter?: Plugin }).Jupiter;
      if (!plugin) throw new Error("Unavailable");
      plugin.init({
        displayMode: "integrated",
        integratedTargetId: "jupiter-swap",
        autoConnect: false,
        formProps: {
          initialInputMint: pair.sell,
          initialOutputMint: pair.buy,
          ...(pair.custom ? { fixedMint: pair.buy } : {}),
        },
      });
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <Script
        src="https://plugin.jup.ag/plugin-1.0.18.js"
        integrity="sha384-aPExK0yy7w5DZjkLRMWvSKhuEz9kvz/9vESgWrctox51YnSfx6WWIWrsZBHqVJSy"
        crossOrigin="anonymous"
        onReady={initialize}
        onError={() => setState("failed")}
      />
      {state === "loading" && (
        <p role="status" className="p-6 text-center text-sm text-slate-300">
          Loading Jupiter…
        </p>
      )}
      {state === "failed" && (
        <p role="alert" className="p-5 text-sm text-amber-200">
          The embedded swap is unavailable. You can open the starting pair directly on Jupiter below.
        </p>
      )}
      <div id="jupiter-swap" hidden={state === "failed"} />
    </>
  );
}

export function JupiterSwap({ pair }: { pair: Pair }) {
  const [confirmed, setConfirmed] = useState(!pair.custom);
  return (
    <main className="mx-auto grid max-w-[1050px] items-start gap-7 px-4 py-8 md:grid-cols-[1fr_1.12fr] md:py-16">
      <section className="min-w-0 space-y-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-launch-cyan">
          <ArrowRightLeft size={17} /> Solana mainnet
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight">Swap through Jupiter</h1>
        <p className="text-sm leading-6 text-slate-300">
          These swaps use real funds. Jupiter provides the quote and submits the swap after you approve it in
          your wallet. Check the final tokens, minimum received and fees before signing.
        </p>
        <div className="launch-card divide-y divide-white/10 px-5">
          <h2 className="py-4 text-sm font-semibold">Starting pair</h2>
          <Mint side="Pay" address={pair.sell} />
          <Mint side="Receive" address={pair.buy} />
        </div>
        <a
          className="inline-flex items-center gap-1 text-sm font-semibold text-launch-cyan"
          href={"/exit-lab?mint=" + (pair.buy === USDC ? SOL : pair.buy)}
        >
          Check exit liquidity in Trade Lab <ArrowUpRight size={16} />
        </a>
      </section>
      <section className="launch-card min-w-0 p-3 sm:p-5" aria-label="Jupiter swap">
        {confirmed ? (
          <>
            <Widget pair={pair} />
            <div className="mt-4 border-t border-white/10 pt-4 text-center text-xs">
              <a
                href={pair.external}
                target="_blank"
                rel="noopener noreferrer"
                className="text-launch-cyan hover:underline"
              >
                Open starting pair at jup.ag ↗
              </a>
            </div>
          </>
        ) : (
          <div className="space-y-4 p-3">
            <ShieldCheck size={28} className="text-amber-300" />
            <h2 className="text-xl font-bold">Verify the receiving mint</h2>
            <p className="text-sm leading-6 text-slate-300">
              Anyone can copy a token name or symbol. Compare this full address against a trusted source. Some
              tokens are impossible to resell.
            </p>
            <code className="block break-all rounded-lg bg-black/25 p-4 text-sm">{pair.buy}</code>
            <button
              type="button"
              className="launch-cta w-full rounded-lg px-3 py-3 text-sm"
              onClick={() => setConfirmed(true)}
            >
              I checked this mint · Load Jupiter
            </button>
            <a href="/screener" className="block text-center text-sm text-slate-300">
              Back to Markets
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
