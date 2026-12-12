"use client";

import { parseCompactNumber } from "@/lib/screener";

export interface ScreenerFilters {
  minMcap: string;
  maxMcap: string;
  minLiq: string;
  minVol: string;
  minTxns: string;
  maxAgeHours: string;
  venues: string[];
}

export const EMPTY_FILTERS: ScreenerFilters = {
  minMcap: "", maxMcap: "", minLiq: "", minVol: "", minTxns: "", maxAgeHours: "", venues: [],
};

export function FilterDrawer({
  value, onChange, venueCounts,
}: {
  value: ScreenerFilters;
  onChange: (next: ScreenerFilters) => void;
  venueCounts: Record<string, number>;
}) {
  const set = (key: keyof ScreenerFilters, next: string) => onChange({ ...value, [key]: next });
  const numberInput = (label: string, key: keyof ScreenerFilters) => (
    <label className="text-xs text-slate-400 space-y-1" key={key}>
      <span>{label}</span>
      <input
        value={value[key] as string}
        onChange={(event) => set(key, event.target.value)}
        placeholder="25k"
        inputMode="decimal"
        className={`w-full rounded-lg bg-navy-950 border px-3 py-2 text-white ${
          value[key] && parseCompactNumber(value[key] as string) === null ? "border-rose-400" : "border-white/15"
        }`}
      />
    </label>
  );

  return (
    <div className="launch-card p-4 space-y-4" aria-label="Screener filters">
      <div className="flex items-center justify-between"><h3 className="text-sm font-bold">Refine the constellation</h3><button className="text-xs text-launch-cyan" onClick={() => onChange(EMPTY_FILTERS)}>Clear filters</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {numberInput("Min market cap", "minMcap")}
        {numberInput("Max market cap", "maxMcap")}
        {numberInput("Min liquidity", "minLiq")}
        {numberInput("Min volume", "minVol")}
        {numberInput("Min transactions", "minTxns")}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400">Age:</span>
        {[["<1h", "1"], ["<6h", "6"], ["<24h", "24"], ["<7d", "168"]].map(([label, hours]) => (
          <button key={hours} className={`rounded-lg border px-2.5 py-1.5 ${value.maxAgeHours === hours ? "border-launch-cyan text-launch-cyan" : "border-white/15 text-slate-400"}`} onClick={() => set("maxAgeHours", value.maxAgeHours === hours ? "" : hours)}>{label}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-400">Venues in this page:</span>
        {Object.entries(venueCounts).map(([venue, count]) => (
          <label key={venue} className="flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-slate-300">
            <input type="checkbox" checked={value.venues.includes(venue)} onChange={() => onChange({ ...value, venues: value.venues.includes(venue) ? value.venues.filter((v) => v !== venue) : [...value.venues, venue] })} />
            {venue} <span className="text-slate-500">{count}</span>
          </label>
        ))}
      </div>
      <p className="text-[11px] text-amber-200">Holder count, bundle %, and Sybil filters need a verified on-chain indexer. Unknown values are never treated as zero.</p>
    </div>
  );
}
