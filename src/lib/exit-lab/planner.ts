import { proceeds, type Pool } from "./exit-model";

export type TradeParams = {
  pools: Pool[];
  size: number;
  entry: number;
  stop: number;
  target: number;
  budget: number;
  drain: number;
};

const positive = (value: number) => Number.isFinite(value) && value > 0;

/**
 * Signed USD P&L after a modeled exit. Entry is the all-in cost per token.
 * Only the position mark changes with price. Stressed USD depth stays fixed.
 * A price of zero, unusable price input or no liquidity implies zero proceeds.
 */
export function pnlAt(pools: Pool[], size: number, entry: number, price: number, drain: number): number {
  if (!positive(size)) return 0;
  if (!positive(entry) || !positive(price)) return -size;
  const mark = Math.min(Number.MAX_VALUE, size * (price / entry));
  return proceeds(pools, mark, drain) - size;
}

function maximumAtStop({ pools, entry, stop, budget, drain }: TradeParams): number {
  if (!positive(entry) || !(stop >= 0 && stop < entry) || !positive(budget)) return 0;
  // Each additional dollar can recover at most stop/entry dollars at the stop.
  // Loss is monotone, so bisect directly in cents. Every returned nonzero size
  // has passed the budget check using exactly the same P&L as the chart.
  let lo = 0;
  let hi = Number.MAX_SAFE_INTEGER;
  while (lo < hi) {
    const cents = lo + Math.ceil((hi - lo) / 2);
    if (-pnlAt(pools, cents / 100, entry, stop, drain) <= budget) lo = cents;
    else hi = cents - 1;
  }
  return lo / 100;
}

function recoveryPrice({ pools, size, entry, drain }: TradeParams): number | null {
  if (!positive(size) || !positive(entry)) return null;
  // The combined quote-side reserve is an asymptote, never a finite fill.
  // Probe the same model at saturation, preserving its pool validation rules.
  if (size >= proceeds(pools, Number.MAX_VALUE, drain)) return null;
  const recovered = (price: number) => pnlAt(pools, size, entry, price, drain) >= 0;
  if (recovered(entry)) return entry;
  let lo = entry;
  let hi = entry;
  while (!recovered(hi)) {
    if (hi === Number.MAX_VALUE) return null;
    lo = hi;
    hi = Math.min(Number.MAX_VALUE, hi * 2);
  }
  // Search in price units so the returned price itself recovers principal,
  // including tiny-price tokens where cents precision would be inappropriate.
  for (let i = 0; i < 60; i++) {
    const mid = lo + (hi - lo) / 2;
    if (mid === hi || mid === lo) break;
    if (recovered(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** The stop and gap are hypothetical prices, not guaranteed executions. */
export function planTrade(params: TradeParams) {
  const { pools, size, entry, stop, target, drain } = params;
  const validStop = positive(entry) && stop >= 0 && stop < entry;
  const gap = validStop ? Math.max(0, stop - (entry - stop)) : 0;
  const atStop = pnlAt(pools, size, entry, validStop ? stop : 0, drain);
  const atTarget = pnlAt(pools, size, entry, target, drain);
  const atGap = pnlAt(pools, size, entry, gap, drain);
  const reward = validStop && target > entry && atTarget > 0 && atStop < 0 ? atTarget / -atStop : null;
  return {
    qty: positive(size) && positive(entry) ? Math.min(Number.MAX_VALUE, size / entry) : 0,
    maxSize: maximumAtStop(params),
    breakEven: recoveryPrice(params),
    atStop,
    atTarget,
    atGap,
    gap,
    ratio: reward !== null && Number.isFinite(reward) ? reward : null,
  };
}
