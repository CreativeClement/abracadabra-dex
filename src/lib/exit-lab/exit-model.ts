/**
 * Read-only, spot-normalized, balanced constant-product model. One dollar of
 * input is worth one dollar before fees and impact. Each pool starts with half
 * its TVL on each side. Removing both reserves proportionally preserves spot.
 * No estimates for concentrated ranges, transfer taxes, gas or execution.
 */
export type Pool = { id: string; venue: string; tvl: number; feeBps: number };
export type Params = { pools: Pool[]; size: number; drain: number; tolerance: number };
export type Split = { id: string; input: number; out: number };

type Lane = {
  index: number;
  reserve: number;
  fee: number;
  weight: number;
  threshold: number;
};

const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

function prepare(pools: Pool[], drain: number): Lane[] {
  // Invalid drains fail closed. Never invent a missing TVL or fee or count a
  // pool twice. Zero allocations retain their positions in the returned list.
  if (!Number.isFinite(drain) || drain < 0 || drain >= 1) return [];
  const seen = new Set<string>();
  const lanes: Lane[] = [];
  pools.forEach((pool, index) => {
    const reserve = positive(pool?.tvl) * ((1 - drain) / 2);
    if (!reserve || typeof pool.id !== "string" || !pool.id.trim() || seen.has(pool.id)) return;
    if (!Number.isFinite(pool.feeBps) || pool.feeBps < 0 || pool.feeBps >= 10_000) return;
    seen.add(pool.id);
    const fee = pool.feeBps / 10_000;
    const weight = reserve / Math.sqrt(1 - fee);
    if (Number.isFinite(weight) && weight <= Number.MAX_VALUE / (2 * pools.length)) {
      lanes.push({ index, reserve, fee, weight, threshold: 0 });
    }
  });
  lanes.sort((a, b) => a.fee - b.fee);
  const first = Math.sqrt(1 - (lanes[0]?.fee ?? 0));
  for (const lane of lanes) {
    const root = Math.sqrt(1 - lane.fee);
    // 1/root - 1/first, rationalized to preserve differences between low fees.
    lane.threshold = (lane.fee - lanes[0].fee) / (root * first * (root + first));
  }
  return lanes;
}

function receipt(lane: Lane, input: number) {
  const net = input * (1 - lane.fee);
  const r = lane.reserve;
  // Equivalent to r * net / (r + net), avoiding the large product.
  return net <= r ? net / (1 + net / r) : r / (1 + r / net);
}

/**
 * The marginal output of a pool with fee multiplier q and reserve r is
 * q / (1 + q*x/r)^2. Equalizing it across active pools gives
 * x = (r/sqrt(q)) * max(0, z - 1/sqrt(q)). Shift z so the cheapest pool
 * starts at zero. Solve the linear sum of allocations, adding one fee tier
 * at a time. A small trade can legitimately skip the higher-fee pools.
 */
function route(lanes: Lane[], size: number, splits?: Split[]): number {
  if (!lanes.length || !size) return 0;
  let weight = 0;
  let remaining = size;
  let level = 0;
  for (const lane of lanes) {
    const step = (lane.threshold - level) * weight;
    if (step >= remaining) break;
    remaining -= step;
    level = lane.threshold;
    weight += lane.weight;
  }

  let total = 0;
  let left = size;
  for (const lane of lanes) {
    if (lane.threshold > level) break;
    const input = Math.min(left, lane.weight * (level - lane.threshold) + remaining * (lane.weight / weight));
    const out = receipt(lane, input);
    if (splits) splits[lane.index] = { id: splits[lane.index].id, input, out };
    total += out;
    left -= input;
  }
  return Math.min(size, total);
}

// The optimal output is concave and starts at zero. Average proceeds per
// dollar therefore fall monotonically. Ignoring fees supplies an upper bound.
function capacity(lanes: Lane[], tolerance: number): number {
  if (!lanes.length || tolerance <= lanes[0].fee) return 0;
  const keep = 1 - tolerance;
  const reserves = lanes.reduce((sum, lane) => sum + lane.reserve, 0);
  let hi = Math.min(Number.MAX_VALUE, reserves * (tolerance / keep));
  // The single-pool limit is a lower bound. When pool liquidity varies
  // widely, halve the exponent range first, so a huge high-fee venue can't
  // erase the capacity of a small, low-fee venue in a fixed iteration count.
  let lo = 0;
  for (const lane of lanes) {
    if (lane.fee >= tolerance) break;
    lo = Math.max(lo, lane.reserve * ((tolerance - lane.fee) / (keep * (1 - lane.fee))));
  }
  for (let i = 0; i < 64; i++) {
    const mid = lo > 0 && hi / lo > 4 ? Math.sqrt(lo) * Math.sqrt(hi) : lo + (hi - lo) / 2;
    if (mid === lo || mid === hi) break;
    if (route(lanes, mid) >= keep * mid) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Fast dollar proceeds for a chart point. No capacity search or split list. */
export function proceeds(pools: Pool[], size: number, drain: number): number {
  return route(prepare(Array.isArray(pools) ? pools : [], drain), positive(size));
}

/**
 * Monetary results are USD. Fractions are unitless (0.02 = 2%). Invalid
 * size or tolerance becomes zero. The supported loss tolerance is capped at
 * 25%. With no liquidity, proceeds and fees are zero and all value is lost
 * in the scenario. Zero splits mean no modeled allocation to that venue.
 */
export function model({ pools, size, drain, tolerance }: Params) {
  const rows = Array.isArray(pools) ? pools : [];
  const amount = positive(size);
  const lanes = prepare(rows, drain);
  const splits = rows.map((pool) => ({ id: pool?.id ?? "", input: 0, out: 0 }));
  const out = route(lanes, amount, splits);
  const loss = amount - out;
  const fee = Math.min(
    loss,
    lanes.reduce((sum, lane) => sum + splits[lane.index].input * lane.fee, 0),
  );
  const bestSingle = lanes.reduce((best, lane) => Math.max(best, receipt(lane, amount)), 0);
  const limit = capacity(lanes, Math.min(0.25, positive(tolerance)));
  return { out, loss, fee, impact: loss - fee, limit, bestSingle, splits };
}
