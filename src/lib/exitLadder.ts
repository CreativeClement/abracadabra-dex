import { proceeds, type Pool } from "./exit-lab/exit-model";

export type LadderMarket = {
  pools: (Pool & { enabled?: boolean })[];
  entry: number;
  size: number;
  drain: number;
};
export type LadderSettings = {
  first: number;
  firstPct: number;
  second: number;
  secondPct: number;
  peak: number;
  trail: number;
};

function market({ pools, entry, size, drain }: LadderMarket) {
  if (![entry, size, drain].every(Number.isFinite) || entry <= 0 || size <= 0 || drain < 0 || drain > 1)
    throw Error("Check the position, entry price and liquidity reduction.");
  return pools.filter((pool) => pool.enabled !== false);
}

// Search whole basis points of the original position, rounding the necessary
// sale UP to avoid promising full recovery for an insufficient rounded amount.
export function recoveryAtDouble(data: LadderMarket) {
  const pools = market(data);
  const net = (bps: number) => proceeds(pools, 2 * data.size * (bps / 10_000), data.drain);
  let low = 5_000,
    high = 10_000;
  if (net(high) < data.size) return null;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (net(mid) >= data.size) high = mid;
    else low = mid + 1;
  }
  return { pct: low / 100, remainingPct: (10_000 - low) / 100, net: net(low) };
}

// Hypothetical path: price rises to peak, then falls through the trailing
// level. Every leg uses the same stressed USD depth at its own price.
export function exitLadder(data: LadderMarket, settings: LadderSettings) {
  const pools = market(data);
  const { first, firstPct, second, secondPct, peak, trail } = settings;
  if (![first, firstPct, second, secondPct, peak, trail].every(Number.isFinite))
    throw Error("Enter numbers in all six fields.");
  if (first <= 1 || second <= first || peak < 1 || Math.max(second, peak) > 1_000_000)
    throw Error("Set increasing targets above 1× and a peak of at least 1×. Maximum 1,000,000×.");
  const a = Math.round(firstPct * 100),
    b = Math.round(secondPct * 100);
  if (a / 100 !== firstPct || b / 100 !== secondPct || a < 0 || b < 0 || a + b > 10_000)
    throw Error("Use nonnegative sale percentages with up to two decimals totaling at most 100%.");
  if (trail <= 0 || trail >= 100) throw Error("Set the trailing distance above 0% and below 100%.");
  if (proceeds(pools, data.size, data.drain) <= 0)
    throw Error("No modeled liquidity. The position stays unsold and the entire cost is at risk.");
  function leg(multiple: number, bps: number) {
    const share = bps / 10_000;
    const gross = data.size * multiple * share;
    const net = proceeds(pools, gross, data.drain);
    return {
      price: data.entry * multiple,
      pct: bps / 100,
      qty: (data.size / data.entry) * share,
      net,
      cost: gross - net,
    };
  }
  const soldA = peak >= first ? a : 0,
    soldB = peak >= second ? b : 0;
  const tp1 = leg(first, soldA);
  const tp2 = leg(second, soldB);
  const remainder = leg(peak * (1 - trail / 100), 10_000 - soldA - soldB);
  const total = tp1.net + tp2.net + remainder.net;
  return {
    tp1,
    tp2,
    remainder,
    total,
    profit: total - data.size,
    costs: tp1.cost + tp2.cost + remainder.cost,
    unrecovered: Math.max(0, data.size - tp1.net - tp2.net),
  };
}
