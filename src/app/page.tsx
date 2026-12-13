"use client";

import { useEffect, useState } from "react";
import { Navbar, type ActiveTab } from "@/components/Navbar";
import { DiscoveryBoard } from "@/components/DiscoveryBoard";
import { TradingTerminal } from "@/components/TradingTerminal";
import { SummoningStudio } from "@/components/SummoningStudio";
import { FeeKeyVault } from "@/components/FeeKeyVault";
import { INITIAL_POOLS, type TokenPoolSummary } from "@/lib/mockData";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("discovery");
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "terminal" || tab === "studio" || tab === "vault") setActiveTab(tab);
  }, []);
  const [selectedPool, setSelectedPool] = useState<TokenPoolSummary>(INITIAL_POOLS[0]);

  const handleOpenTerminal = (pool: TokenPoolSummary) => {
    setSelectedPool(pool);
    setActiveTab("terminal");
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar activeTab={activeTab} onSelectTab={setActiveTab} />

      <div className="bg-amber-950/80 px-4 py-2 text-center text-sm text-amber-100">
        Sample preview. No verified AbraCadabra Devnet deployment or LP custody proof. Launches and trades are disabled.
      </div>

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 py-6">
        {activeTab === "discovery" && (
          <DiscoveryBoard
            pools={INITIAL_POOLS}
            onOpenTerminal={handleOpenTerminal}
            onOpenStudio={() => setActiveTab("studio")}
          />
        )}
        {activeTab === "terminal" && <TradingTerminal pool={selectedPool} />}
        {activeTab === "studio" && <SummoningStudio />}
        {activeTab === "vault" && <FeeKeyVault />}
      </main>
    </div>
  );
}
