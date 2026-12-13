"use client";

import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  CandlestickChart,
  ChartNoAxesCombined,
  Compass,
  Droplets,
  Sparkles,
} from "lucide-react";
import { PrestoFamiliarSvg } from "./PrestoFamiliar";

const destinations = [
  ["/screener", "Markets", Compass],
  ["/swap", "Swap", ArrowLeftRight],
  ["/launches", "Launchpad", Sparkles],
  ["/earn", "Earn", Droplets],
  ["/exit-lab", "Trade Lab", ChartNoAxesCombined],
  ["/multicharts", "Charts", CandlestickChart],
] as const;

export function MarketNav() {
  const pathname = usePathname();
  const active = pathname === "/" ? "/screener" : pathname;
  return (
    <header className="border-b border-white/10 bg-[#080d1c]/95">
      <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:flex-nowrap">
        <a className="flex items-center gap-2 text-lg font-extrabold tracking-tight" href="/">
          <PrestoFamiliarSvg size={41} /> Abracadabra{" "}
          <span className="text-xs tracking-widest text-launch-cyan">DEX</span>
        </a>
        <nav
          aria-label="Market tools"
          className="order-3 grid w-full grid-cols-3 items-center gap-1 text-xs sm:grid-cols-6 lg:order-none lg:flex lg:w-auto xl:text-sm"
        >
          {destinations.map(([href, title, Icon]) => (
            <a
              key={href}
              href={href}
              aria-current={active === href ? "page" : undefined}
              className="flex justify-center items-center gap-1 rounded-lg px-0 py-2 lg:px-2 xl:px-3 text-slate-300 hover:bg-white/5 hover:text-white aria-[current=page]:bg-launch-cyan/10 aria-[current=page]:text-launch-cyan"
            >
              <Icon size={15} />
              {title}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
          <svg width="17" height="15" viewBox="0 0 17 15" aria-hidden>
            <path fill="#71f6c4" d="M3 0H17L14 3H0Z" />
            <path fill="#66bdee" d="M0 6H14L17 9H3Z" />
            <path fill="#b387ff" d="M3 12H17L14 15H0Z" />
          </svg>
          Solana{pathname !== "/enhanced-data" && <span className="hidden sm:inline">Mainnet</span>}
        </div>
      </div>
    </header>
  );
}
