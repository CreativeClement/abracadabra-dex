import type { Metadata } from "next";
import { BadgeCheck, CircleDollarSign, LockKeyhole, Radar, Sparkles, Waves } from "lucide-react";
import { OpeningBoard } from "./OpeningBoard";
import { CreatorPanel } from "./CreatorPanel";
import { LockPanel } from "./LockPanel";
import { FundingPanel } from "./FundingPanel";
import { Studio } from "./Studio";
import { SolanaWalletProvider } from "@/components/SolanaWalletProvider";
import "./launchpad.css";

export const metadata: Metadata = {
  title: "Launchpad · Abracadabra DEX",
  description:
    "Create a fixed-supply Solana token, review pre-launch funding, check LP locks and explore developer records.",
};

const routes = [
  ["create", "Create token", Sparkles],
  ["funding", "Pre-launch", CircleDollarSign],
  ["locks", "Lock liquidity", LockKeyhole],
  ["developers", "Dev reputation", Radar],
  ["pools", "New pools", Waves],
] as const;

export default async function Launches({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const arg = (key: string) => (typeof params[key] === "string" ? params[key].slice(0, 100) : "");
  const active = routes.find(([key]) => key === params.tab)?.[0] ?? "create";
  return (
    <div className="lp-wrap">
      <div className="lp-title">
        <div>
          <p className="lp-kicker">Abracadabra · The Citadel</p>
          <h1>Launchpad</h1>
        </div>
        <a href="/enhanced-data" className="lp-link">
          <BadgeCheck size={16} />
          Check a token mint
        </a>
      </div>
      <nav aria-label="Launchpad tools" className="lp-tabs">
        {routes.map(([id, label, Icon]) => (
          <a key={id} href={"/launches?tab=" + id} aria-current={id === active ? "page" : undefined}>
            <Icon size={17} />
            {label}
          </a>
        ))}
      </nav>
      {active === "create" && (
        <SolanaWalletProvider>
          <Studio />
        </SolanaWalletProvider>
      )}
      {active === "funding" && <FundingPanel />}
      {active === "locks" && <LockPanel pool={arg("pool")} position={arg("position")} feeKey={arg("feeKey")} />}
      {active === "developers" && <CreatorPanel wallet={arg("wallet")} />}
      {active === "pools" && <OpeningBoard />}
    </div>
  );
}
