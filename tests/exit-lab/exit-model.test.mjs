import { test } from "node:test";
import assert from "node:assert/strict";
import { model, proceeds } from "../../src/lib/exit-lab/exit-model.ts";

const pool = (id, tvl, feeBps = 0) => ({ id, venue: "Test", tvl, feeBps });
const evaluate = (pools, size = 1000, drain = 0, tolerance = 0.05) =>
  model({ pools, size, drain, tolerance });

function near(actual, expected, epsilon = 1e-10) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon * Math.max(1, Math.abs(expected)),
    "got " + actual + ", expected " + expected,
  );
}

function single(p, x, drain = 0) {
  const r = (p.tvl * (1 - drain)) / 2;
  const afterFee = x - (x * p.feeBps) / 10000;
  return (r * afterFee) / (r + afterFee);
}

test("one pool matches x*y=k, with distinct fee, impact and loss", () => {
  const venue = pool("a", 40_000, 30);
  const m = evaluate([venue], 2_000, 0.5, 0.01);
  near(m.out, (10_000 * 1_994) / 11_994);
  near(m.bestSingle, m.out);
  near(m.fee, 6);
  near(m.impact, 1_994 - m.out);
  near(m.loss, 2_000 - m.out);
  near(m.limit, (10_000 * (0.01 - 0.003)) / (0.99 * 0.997));
  near(evaluate([venue], 2000, 0, 0.003).limit, 0);
  near(evaluate([venue], 2000, 0, 0.001).limit, 0);
});

test("equal fee allocation follows TVL; a proportional drain scales capacity", () => {
  const pools = [pool("a", 60_000), pool("b", 20_000), pool("c", 120_000)];
  const m = evaluate(pools);
  near(m.splits[0].input, 300);
  near(m.splits[1].input, 100);
  near(m.splits[2].input, 600);
  near(m.limit, 100_000 / 19);
  near(m.out, 100_000 / 101);
  near(evaluate(pools, 1000, 0.8).limit, m.limit * 0.2);
  assert.ok(m.out > m.bestSingle);
});

test("different fee tiers can be skipped, and original order is stable", () => {
  const pools = [pool("b", 100_000, 100), pool("c", 90_000, 80), pool("a", 40_000, 10)];
  const m = evaluate(pools, 10);
  assert.deepEqual(
    m.splits.map((s) => s.id),
    ["b", "c", "a"],
  );
  near(m.splits[0].input, 0);
  near(m.splits[1].input, 0);
  near(m.splits[2].input, 10);
  near(m.out, m.bestSingle);
  const larger = evaluate(pools, 5000);
  assert.ok(larger.splits.every((s) => s.input > 0));
  near(larger.out, proceeds([...pools].reverse(), 5000, 0));
});

test("optimal routes agree with an independent exhaustive two-pool grid", () => {
  for (const [q1, q2, size, drain] of [
    [0, 90, 2, 0],
    [35, 1, 1250, 0.2],
    [0, 500, 90_000, 0.9],
    [35, 35, 10_000, 0],
    [0.1, 1, 10, 0.95],
  ]) {
    const pools = [pool("a", 75_000, q1), pool("b", 4_000, q2)];
    const m = evaluate(pools, size, drain);
    const steps = 25_000;
    let best = 0;
    let at = 0;
    for (let n = 0; n <= steps; n++) {
      const x = (size * n) / steps;
      const result = single(pools[0], x, drain) + single(pools[1], size - x, drain);
      if (result > best) {
        best = result;
        at = x;
      }
    }
    assert.ok(m.out >= best - 1e-9);
    assert.ok(Math.abs(m.splits[0].input - at) <= size / steps);
    near(m.out, best, 1e-7);
  }
});

test("nonexistent, completely drained and malformed pools contribute nothing", () => {
  const good = pool("a", 10_000);
  for (const [pools, drain] of [
    [[], 0],
    [[good], 1],
    [[good], -0.2],
    [[good], NaN],
    [[pool("a", 0), pool("b", NaN), pool("c", -1), pool("d", 1e6, -1), pool("e", 1e6, 10_000)], 0],
  ]) {
    const m = evaluate(pools, 50, drain);
    assert.deepEqual([m.out, m.fee, m.bestSingle, m.limit, m.impact, m.loss], [0, 0, 0, 0, 50, 50]);
    assert.ok(m.splits.every((s) => !s.input && !s.out));
  }
  const deduped = evaluate([good, good, pool("b", Infinity)]);
  near(deduped.out, evaluate([good]).out);
  near(deduped.splits[1].input, 0);
  for (const amount of [0, -1, Infinity, NaN]) {
    const m = evaluate([good], amount);
    assert.deepEqual([m.out, m.loss, m.fee, m.impact], [0, 0, 0, 0]);
    assert.ok(m.limit > 0);
  }
});

test("split accounting, marginal prices, loss limit and stress monotonicity across 300 markets", () => {
  let state = 49;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32;
  for (let trial = 0; trial < 300; trial++) {
    const pools = Array.from({ length: 1 + (trial % 12) }, (_, i) =>
      pool(String(i), 100 + random() * 1e7, Math.round(random() * 250)),
    );
    const drain = random() * 0.999;
    const size = 10 ** (random() * 10 - 2);
    const tolerance = 0.03 + random() * 0.22;
    const m = evaluate(pools, size, drain, tolerance);
    assert.ok(m.out >= m.bestSingle - 1e-7);
    assert.ok(m.out <= size && m.out >= 0);
    assert.ok(m.fee >= 0 && m.impact >= 0 && m.loss >= 0);
    near(m.loss, m.impact + m.fee);
    near(m.loss, size - m.out);
    near(m.out, proceeds(pools, size, drain));
    near(
      m.out,
      m.splits.reduce((n, s) => n + s.out, 0),
    );
    near(
      size,
      m.splits.reduce((n, s) => n + s.input, 0),
    );
    near(
      m.fee,
      m.splits.reduce((n, s, i) => n + (s.input * pools[i].feeBps) / 1e4, 0),
    );
    near(m.bestSingle, Math.max(...pools.map((p) => single(p, size, drain))));
    near(proceeds(pools, m.limit, drain) / m.limit, 1 - tolerance);
    const beyond = m.limit * 1.0001;
    assert.ok(proceeds(pools, beyond, drain) < beyond * (1 - tolerance));
    assert.ok(proceeds(pools, size, (1 + drain) / 2) <= m.out + 1e-8);
    const marginals = m.splits.map((s, i) => {
      const q = 1 - pools[i].feeBps / 10_000;
      const r = (pools[i].tvl * (1 - drain)) / 2;
      return q / (1 + (q * s.input) / r) ** 2;
    });
    const highest = Math.max(...marginals);
    m.splits.forEach((s, i) => {
      if (s.input > 0) near(marginals[i], highest);
    });
  }
});

test("an enormous expensive pool cannot erase a small low-fee pool's capacity", () => {
  const pools = [pool("a", 1), pool("b", 1e30, 1000)];
  near(evaluate(pools, 1).limit, 0.5 / 19);
});
