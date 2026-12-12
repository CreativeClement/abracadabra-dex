"use client";

import { useState } from "react";
import { Network } from "lucide-react";
import type { SybilClusterNode, TokenPoolSummary } from "@/lib/mockData";

export function SybilBubbleMap({ pool }: { pool: TokenPoolSummary }) {
  const [selected, setSelected] = useState<SybilClusterNode | null>(pool.sybilNodes[0] ?? null);

  return (
    <div className="launch-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-launch-cyan">
          <Network className="w-4 h-4" /> 3-Hop Sybil Funding Cluster Map
        </div>
        <span
          className={`px-2 py-0.5 rounded text-[10px] font-mono ${
            pool.clusteredSupplyPct >= 10
              ? "bg-launch-sell/20 text-launch-sell"
              : "bg-launch-buy/15 text-launch-buy"
          }`}
        >
          Clustered: {pool.clusteredSupplyPct}%
        </span>
      </div>

      <svg
        viewBox="0 0 100 100"
        className="w-full h-44 rounded-xl bg-navy-950 border border-white/10"
      >
        {pool.sybilNodes.map((n) => {
          const stroke =
            n.risk === "flagged" ? "#FF4EA3" : n.risk === "watch" ? "#F59E0B" : "#22D196";
          return (
            <g
              key={n.id}
              onClick={() => setSelected(n)}
              className="cursor-pointer"
            >
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r * 0.55}
                fill={stroke}
                fillOpacity={0.18}
                stroke={stroke}
                strokeWidth={selected?.id === n.id ? 1.6 : 0.9}
              />
              <text
                x={n.x}
                y={n.y + 1}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="3.4"
                fontFamily="monospace"
              >
                {n.supplyPct}%
              </text>
            </g>
          );
        })}
      </svg>

      {selected && (
        <div className="p-2.5 rounded-lg bg-navy-950 border border-white/10 text-[11px] font-mono flex items-center justify-between">
          <div>
            <div className="text-white font-semibold">{selected.label}</div>
            <div className="text-slate-400">{selected.wallets} linked wallet(s)</div>
          </div>
          <div className="text-right">
            <div className="text-launch-cyan font-bold">{selected.supplyPct}% Supply</div>
            <div className="uppercase text-[10px] text-slate-400">{selected.risk}</div>
          </div>
        </div>
      )}
    </div>
  );
}
