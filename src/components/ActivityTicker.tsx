"use client";

import { Flame, Zap } from "lucide-react";
import type { TokenPoolSummary } from "@/lib/mockData";

interface TickerItem {
  id: string;
  poolId: string;
  symbol: string;
  action: "BOUGHT" | "SOLD" | "GRADUATED";
  sol: string;
  wallet: string;
}

export function ActivityTicker({
  pools,
  onSelectPool,
}: {
  pools: TokenPoolSummary[];
  onSelectPool: (pool: TokenPoolSummary) => void;
}) {
  const items: TickerItem[] = [
    { id: "t1", poolId: "grimoire", symbol: "GRIMOIRE", action: "BOUGHT", sol: "1.50 SOL", wallet: "8xKp...91aF" },
    { id: "t2", poolId: "runes", symbol: "RUNES", action: "GRADUATED", sol: "85.0 SOL", wallet: "Raydium CPMM" },
    { id: "t3", poolId: "aether", symbol: "HAT", action: "BOUGHT", sol: "0.75 SOL", wallet: "3mNv...44cQ" },
    { id: "t4", poolId: "pepe2099", symbol: "PEPE99", action: "SOLD", sol: "0.40 SOL", wallet: "9pLz...20xB" },
  ];

  return (
    <div className="bg-navy-950/95 border-b border-white/10 text-[11px] font-mono">
      <div className="max-w-[1600px] mx-auto px-4 h-8 flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0 text-launch-cyan">
          <Zap className="w-3.5 h-3.5" />
          <span>SAMPLE ACTIVITY</span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400">NO LIVE FEED</span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {items.map((item) => {
            const target = pools.find((p) => p.id === item.poolId);
            return (
              <button
                key={item.id}
                onClick={() => target && onSelectPool(target)}
                className="shrink-0 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-navy-900 border border-white/10 hover:border-launch-cyan/40 transition"
              >
                {item.action === "GRADUATED" && <Flame className="w-3 h-3 text-launch-amber" />}
                <span className="text-slate-400">{item.wallet}</span>
                <span
                  className={
                    item.action === "BOUGHT"
                      ? "text-launch-buy font-bold"
                      : item.action === "GRADUATED"
                        ? "text-launch-cyan font-bold"
                        : "text-launch-sell font-bold"
                  }
                >
                  {item.action}
                </span>
                <span className="text-white font-semibold">${item.symbol}</span>
                <span className="text-slate-300">({item.sol})</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
