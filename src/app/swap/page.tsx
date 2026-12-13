import type { Metadata } from "next";
import { swapPair } from "@/lib/swapPair";
import { JupiterSwap } from "./JupiterSwap";

export const metadata: Metadata = {
  title: "Swap through Jupiter | Abracadabra DEX",
  description: "Check the token addresses and review a live Solana swap through Jupiter.",
};

export default async function SwapPage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string | string[] }>;
}) {
  const pair = swapPair((await searchParams).mint);
  if (!pair) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="mb-3 text-2xl font-bold">Check the token address</h1>
        <p role="alert" className="mb-4 text-slate-300">
          This swap link needs one valid Solana mint. No trade was opened.
        </p>
        <a href="/screener" className="text-launch-cyan">
          Find a token in Markets →
        </a>
      </main>
    );
  }
  return <JupiterSwap key={pair.buy} pair={pair} />;
}
