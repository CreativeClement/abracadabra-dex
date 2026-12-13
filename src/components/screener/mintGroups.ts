import { validAddress } from "../../lib/solanaAddress";
export { validAddress };

export type PoolRow = {
  symbol: string;
  mintAddress: string;
  poolAddress: string;
  venueName: string;
  liquidityUsd: number | null;
  name: string;
};

export type MintGroup = {
  mint: string;
  name: string;
  pools: PoolRow[];
  liquidity: number | null;
  partial: boolean;
};

export function ticker(value: string): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function groupMints(rows: PoolRow[], symbol: string): MintGroup[] {
  const key = ticker(symbol);
  if (!key || key === "?") return [];

  const groups = new Map<string, MintGroup>();
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || ticker(row.symbol) !== key) continue;
    const { mintAddress: mint, poolAddress: pool, liquidityUsd } = row;
    if (seen.has(pool) || !validAddress(mint) || !validAddress(pool)) continue;
    seen.add(pool);
    let group = groups.get(mint);
    if (!group) {
      group = { mint, name: row.name, pools: [], liquidity: null, partial: false };
      groups.set(mint, group);
    }
    group.pools.push(row);
    if (liquidityUsd !== null && Number.isFinite(liquidityUsd) && liquidityUsd >= 0) {
      group.liquidity = (group.liquidity ?? 0) + liquidityUsd;
    } else {
      group.partial = true;
    }
  }
  return [...groups.values()];
}
