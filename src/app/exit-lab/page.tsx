import type { Metadata } from "next";
import { TradeLab } from "@/components/exit-lab/TradeLab";
import "@/components/exit-lab/workspace.css";

export const metadata: Metadata = {
  title: "Trade Lab | Abracadabra",
  description: "Analyze Solana pool liquidity, estimate hypothetical exit costs and stress-test a position.",
};

export default async function LabPage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string | string[] }>;
}) {
  const { mint } = await searchParams;
  // A malformed or repeated address must never silently open a different market.
  const initialMint = Array.isArray(mint) ? "" : mint?.trim();
  return (
    <div className="lab">
      <main className="lab-wrap">
        <TradeLab key={initialMint ?? "default"} initialMint={initialMint} />
      </main>
    </div>
  );
}
