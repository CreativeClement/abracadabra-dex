import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Node 22.15+ requires the file suffix that a bundler supplies automatically.
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === "./exit-model" ? "./exit-model.ts" : specifier, context);
  },
});
const { planTrade, pnlAt } = await import("../../src/lib/exit-lab/planner.ts");
hook.deregister();

const base = {
  pools: [{ id: "a", venue: "Example", tvl: 200_000, feeBps: 30 }],
  entry: 10,
  stop: 8,
  target: 15,
  size: 1_000,
  budget: 90,
  drain: 0.25,
};

function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Number.isFinite(actual));
  assert.ok(
    Math.abs(actual - expected) <= tolerance * Math.max(Number.MIN_VALUE, Math.abs(expected)),
    "got " + actual + ", expected " + expected,
  );
}

function checkSize(params) {
  const { pools, entry, stop, budget, drain } = params;
  const { maxSize } = planTrade(params);
  const cents = Math.round(maxSize * 100);
  assert.equal(maxSize, cents / 100);
  assert.ok(-pnlAt(pools, maxSize, entry, stop, drain) <= budget);
  assert.ok(-pnlAt(pools, (cents + 1) / 100, entry, stop, drain) > budget);
}

test("single pool agrees with closed-form net P&L, break-even and quadratic budget limit", () => {
  const p = planTrade(base);
  const r = 75_000;
  const q = 0.997;
  const net = (price) => {
    const input = (base.size / base.entry) * price * q;
    return (r * input) / (r + input) - base.size;
  };
  assert.equal(p.qty, 100);
  assert.equal(p.gap, 6);
  near(p.atGap, net(6));
  near(p.atStop, net(8));
  near(p.atTarget, net(15));
  near(p.ratio, net(15) / -net(8));
  near(p.breakEven, (r * base.entry) / (q * (r - base.size)));
  const k = (base.stop / base.entry) * q;
  const b = r * (1 - k) - base.budget * k;
  const root = (-b + Math.sqrt(b * b + 4 * k * r * base.budget)) / (2 * k);
  assert.equal(p.maxSize, Math.floor(100 * root) / 100);
  checkSize(base);
});

test("a target above entry may still produce a loss and no reward ratio", () => {
  const p = planTrade({ ...base, target: 10.01, stop: 4 });
  assert.ok(p.atTarget < 0);
  assert.equal(p.ratio, null);
  assert.equal(p.gap, 0);
  assert.equal(p.atGap, -base.size);
});

test("unreachable recovery includes reserve equality and total liquidity loss", () => {
  for (const size of [75_000, 100_000]) {
    const p = planTrade({ ...base, size });
    assert.equal(p.breakEven, null);
    assert.equal(p.ratio, null);
  }
  for (const extra of [{ pools: [] }, { drain: 1 }]) {
    const input = { ...base, ...extra, budget: 86.239 };
    const p = planTrade(input);
    assert.equal(p.breakEven, null);
    assert.equal(p.maxSize, 86.23);
    assert.equal(p.ratio, null);
    assert.deepEqual([p.atGap, p.atStop, p.atTarget], [-base.size, -base.size, -base.size]);
    checkSize(input);
  }
});

test("same relative setup behaves consistently for tiny and large unit prices", () => {
  const normal = planTrade(base);
  for (const scale of [1e-22, 1e-8, 1e6, 1e13]) {
    const input = { ...base, entry: 10 * scale, stop: 8 * scale, target: 15 * scale };
    const p = planTrade(input);
    near(p.qty, normal.qty / scale);
    near(p.breakEven, normal.breakEven * scale);
    near(p.gap, normal.gap * scale);
    near(p.atStop, normal.atStop);
    near(p.ratio, normal.ratio);
    assert.equal(p.maxSize, normal.maxSize);
    checkSize(input);
  }
});

test("zero budget, stop and invalid inputs are handled conservatively", () => {
  assert.equal(planTrade({ ...base, budget: 0 }).maxSize, 0);
  assert.equal(planTrade({ ...base, budget: 0.29, stop: 0 }).maxSize, 0.29);
  assert.equal(planTrade({ ...base, stop: 10 }).maxSize, 0);
  assert.equal(planTrade({ ...base, stop: -1 }).maxSize, 0);
  assert.equal(planTrade({ ...base, size: 0 }).breakEven, null);
  assert.equal(planTrade({ ...base, entry: 0 }).qty, 0);
  assert.equal(pnlAt(base.pools, 500, 0, 1, 0), -500);
  assert.equal(pnlAt(base.pools, 0, 1, 1, 0), 0);
});

test("three competing fee tiers meet stop budgets to the cent and break even at recovery", () => {
  const pools = [
    ...base.pools,
    { id: "b", venue: "Example", tvl: 50_000, feeBps: 1 },
    { id: "c", venue: "Example", tvl: 300_000, feeBps: 175 },
  ];
  for (const stop of [0, 0.2, 5, 9.2, 9.9999]) {
    for (const drain of [0, 0.2, 0.5, 0.99, 1]) {
      for (const budget of [0.01, 2, 30.009, 1e6]) {
        const input = { ...base, pools, stop, drain, budget };
        const p = planTrade(input);
        checkSize(input);
        assert.ok(p.atGap <= p.atStop && p.atStop < 0);
        if (drain !== 1) {
          assert.ok(p.breakEven > input.entry);
          const pnl = (price) => pnlAt(pools, input.size, input.entry, price, drain);
          assert.ok(pnl(p.breakEven) >= 0);
          assert.ok(pnl(p.breakEven * (1 - 1e-8)) < 0);
        }
      }
    }
  }
});
