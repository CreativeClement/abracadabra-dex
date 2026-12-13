export const SCREENER_TIMEFRAMES = ["5m", "1h", "6h", "24h"] as const;
export type ScreenerTimeframe = (typeof SCREENER_TIMEFRAMES)[number];

export interface ScreenerRow {
  poolAddress: string;
  mintAddress: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  venueId: string;
  venueName: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  liquidityUsd: number | null;
  volumeUsd: number | null;
  changePct: number | null;
  change24hPct: number | null;
  txns: number | null;
  createdAt: string | null;
  holders: null;
  bundleHoldPct: null;
  sybilScore: null;
  isAbraNative: false;
  isVerified: false;
}

export interface ScreenerResponse {
  rows: ScreenerRow[];
  source: "geckoterminal" | "dexscreener";
  asOf: string;
  page: number;
  timeframe: ScreenerTimeframe;
  venueCounts: Record<string, number>;
  coverage: "public-trending-page" | "public-search-page" | "curated-solana-pools";
  /** True when an automatic lookup used the secondary provider. */
  fallback?: boolean;
  hasNextPage?: boolean;
}

export function parseCompactNumber(value: string): number | null {
  const match = value
    .trim()
    .toLowerCase()
    .match(/^(\d+(?:\.\d+)?)\s*([kmb])?$/);
  if (!match) return null;
  const scale = match[2] === "k" ? 1e3 : match[2] === "m" ? 1e6 : match[2] === "b" ? 1e9 : 1;
  const result = Number(match[1]) * scale;
  return Number.isFinite(result) ? result : null;
}

export function formatMicroPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value < 0) return "—";
  if (value === 0) return "$0";
  if (value >= 0.0001) return `$${value.toLocaleString(undefined, { maximumFractionDigits: 6 })}`;
  const fixed = value.toFixed(18);
  const match = fixed.match(/^0\.(0+)(\d{1,4})/);
  if (!match) return `$${value.toExponential(3)}`;
  const subs = "₀₁₂₃₄₅₆₇₈₉";
  const zeroCount = [...String(match[1].length)].map((digit) => subs[Number(digit)]).join("");
  return `$0.0${zeroCount}${match[2]}`;
}
