"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { Compass, LineChart, Sparkles, KeyRound } from "lucide-react";
import { BrandEmblemButton } from "./BrandEmblem";

const WalletMultiButtonDynamic = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false }
);

export type ActiveTab = "discovery" | "terminal" | "studio" | "vault";

interface NavbarProps {
  activeTab: ActiveTab | "profile";
  onSelectTab: (tab: ActiveTab) => void;
}

export function Navbar({ activeTab, onSelectTab }: NavbarProps) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";

  useEffect(() => {
    if (!publicKey) {
      setSolBalance(null);
      return;
    }
    let cancelled = false;
    connection
      .getBalance(publicKey, "confirmed")
      .then((lamports) => {
        if (!cancelled) setSolBalance(lamports / LAMPORTS_PER_SOL);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey]);

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: "discovery", label: "LaunchLab Feed", icon: <Compass className="w-4 h-4" /> },
    { id: "terminal", label: "Trade Terminal", icon: <LineChart className="w-4 h-4" /> },
    { id: "studio", label: "Launch Token", icon: <Sparkles className="w-4 h-4" /> },
    { id: "vault", label: "Fee Keys & Vaults", icon: <KeyRound className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-950/90 backdrop-blur-xl">
      <div className="max-w-[1600px] mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandEmblemButton size={46} />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold tracking-wide text-base bg-gradient-to-r from-launch-cyan via-launch-blue to-launch-violet bg-clip-text text-transparent">
                ABRACADABRA
              </span>
              <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-launch-cyan/15 border border-launch-cyan/30 text-[10px] font-mono text-launch-cyan">
                LAUNCHLAB
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              Wallet · {cluster.toUpperCase()}
            </div>
          </div>
        </div>

        <nav className="hidden xl:flex items-center gap-1 bg-navy-900 border border-white/10 p-1 rounded-xl">
          <a href="/screener" className="flex items-center px-3.5 py-2 rounded-lg text-xs font-semibold text-launch-cyan hover:bg-white/5">Screener</a>
          <a href="/enhanced-data" aria-current={activeTab === "profile" ? "page" : undefined} className="flex items-center px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-white/5 aria-[current=page]:bg-launch-cyan/15 aria-[current=page]:text-launch-cyan">Token Data</a>
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === item.id
                  ? "bg-gradient-to-r from-launch-cyan/20 to-launch-violet/25 text-launch-cyan border border-launch-cyan/35"
                  : "text-slate-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          {solBalance !== null && (
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-900 border border-white/10 text-xs font-mono text-launch-buy">
              {solBalance.toFixed(3)} SOL
            </div>
          )}
          <WalletMultiButtonDynamic className="!bg-gradient-to-r !from-launch-cyan !via-launch-blue !to-launch-violet !text-navy-950 !font-mono !text-xs !font-bold !rounded-xl !h-9 !px-4" />
        </div>
      </div>

      {/* Mobile Bottom/Sub Navigation */}
      <div className="xl:hidden grid grid-cols-6 border-t border-white/10 bg-navy-900/95">
        <a href="/screener" className="py-2.5 flex flex-col items-center gap-1 text-[10px] font-semibold text-launch-cyan"><Compass className="w-4 h-4" /><span>Screener</span></a>
        <a href="/enhanced-data" aria-current={activeTab === "profile" ? "page" : undefined} className="py-2.5 flex flex-col items-center gap-1 text-[10px] font-semibold text-slate-300 aria-[current=page]:text-launch-cyan"><Sparkles className="w-4 h-4" /><span>Token Data</span></a>
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onSelectTab(item.id)}
            className={`py-2.5 flex flex-col items-center gap-1 text-[10px] font-semibold ${
              activeTab === item.id ? "text-launch-cyan" : "text-slate-400"
            }`}
          >
            {item.icon}
            <span className="hidden sm:block">{item.label}</span>
            <span className="sm:hidden">{{discovery:"Feed",terminal:"Trade",studio:"Launch",vault:"Vault"}[item.id]}</span>
          </button>
        ))}
      </div>
    </header>
  );
}
