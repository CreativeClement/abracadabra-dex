export const venues = {
  "raydium-amm": { name: "Raydium", href: "https://raydium.io/liquidity-pools/", kind: "pool" },
  "orca-dex": { name: "Orca", href: "https://www.orca.so/pools", kind: "pool" },
  "meteora-damm-v2": { name: "Meteora DAMM", href: "https://app.meteora.ag/", kind: "pool" },
  "meteora-dlmm": { name: "Meteora DLMM", href: "https://app.meteora.ag/", kind: "pool" },
  "marinade-liquid-staking": { name: "Marinade", href: "https://marinade.finance/", kind: "stake" },
  "jito-liquid-staking": { name: "Jito", href: "https://www.jito.network/staking/", kind: "stake" },
  "jupiter-staked-sol": { name: "Jupiter", href: "https://jup.ag/stake", kind: "stake" },
  blazestake: { name: "BlazeStake", href: "https://stake.solblaze.org/", kind: "stake" },
} as const;

export type EarnRow = {
  id: string;
  symbol: string;
  venue: keyof typeof venues;
  apy: number;
  base: number | null;
  incentives: number | null;
  mean: number | null;
  tvl: number;
  meta: string;
  mints: string[];
};
export type EarnFeed = { retrieved: string; rows: EarnRow[] };
const text = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/\p{C}/gu, "").trim().slice(0, max) : "";
const number = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : null);

export function earnRows(raw: unknown): EarnRow[] {
  if (!raw || typeof raw !== "object" || !("data" in raw) || !Array.isArray(raw.data))
    throw new Error("Invalid yield feed");
  const seen = new Set<string>();
  const rows: EarnRow[] = [];
  for (const entry of raw.data) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Record<string, unknown>;
    if (
      r.chain !== "Solana" ||
      typeof r.project !== "string" ||
      !Object.hasOwn(venues, r.project) ||
      r.outlier !== false
    )
      continue;
    const venue = r.project as keyof typeof venues;
    if (r.exposure !== (venues[venue].kind === "pool" ? "multi" : "single")) continue;
    const tvl = number(r.tvlUsd),
      apy = number(r.apy),
      symbol = text(r.symbol, 60),
      id = r.pool;
    if (
      !symbol ||
      tvl === null ||
      tvl < 100000 ||
      apy === null ||
      apy < -100 ||
      typeof id !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
      seen.has(id)
    )
      continue;
    seen.add(id);
    const mints = Array.isArray(r.underlyingTokens)
      ? r.underlyingTokens
          .filter((m): m is string => typeof m === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m))
          .slice(0, 10)
      : [];
    rows.push({
      id,
      venue,
      symbol,
      apy,
      tvl,
      base: number(r.apyBase),
      incentives: number(r.apyReward),
      mean: number(r.apyMean30d),
      meta: text(r.poolMeta, 80),
      mints,
    });
  }
  return rows.sort((a, b) => b.tvl - a.tvl);
}

// A compounded annual yield is already effective. Never compound it as a nominal APR.
export function projectedGain(value: number, apy: number, days: number) {
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    !Number.isFinite(apy) ||
    apy < -100 ||
    !Number.isFinite(days) ||
    days <= 0
  )
    return null;
  const result = value * Math.expm1((Math.log1p(apy / 100) * days) / 365);
  return Number.isFinite(result) ? result : null;
}
