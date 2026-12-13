import { test } from "node:test";
import assert from "node:assert/strict";
import { exitLadder, recoveryAtDouble } from "../src/lib/exitLadder";

const pool = { id: "a", venue: "Venue", feeBps: 30, tvl: 100_000 };
const market = { size: 1000, entry: 10, drain: 0.2, pools: [pool] };
const settings = { first: 2.5, firstPct: 30, second: 6, secondPct: 40, peak: 6, trail: 20 };
const net = (value: number) => (40_000 * (value * 0.997)) / (40_000 + value * 0.997);
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8);

test("2× recovery rounds required sales up to the next basis point and excludes disabled liquidity", () => {
  const recovery = recoveryAtDouble(market)!;
  assert.ok(recovery.pct > 50);
  assert.ok(net(recovery.pct * 20) >= market.size);
  assert.ok(net((recovery.pct - 0.01) * 20) < market.size);
  close(recovery.pct + recovery.remainingPct, 100);
  const inactive = { ...pool, id: "b", tvl: 1e9, enabled: false };
  assert.deepEqual(recoveryAtDouble({ ...market, pools: [pool, inactive] }), recovery);
  assert.ok(recoveryAtDouble({ ...market, drain: 0.6 })!.pct > recovery.pct);
  assert.equal(recoveryAtDouble({ ...market, drain: 0.99 }), null);
  assert.equal(recoveryAtDouble({ ...market, pools: [inactive] }), null);
});

test("two original-position take profits and a trailing sale account for all tokens and exit costs", () => {
  const r = exitLadder(market, settings);
  close(r.tp1.net, net(750));
  close(r.tp2.net, net(2400));
  close(r.remainder.net, net(1440));
  close(r.remainder.price, 48);
  close(r.remainder.qty, 30);
  close(r.unrecovered, 0);
  close(r.profit + market.size + r.costs, 750 + 2400 + 1440);
});

test("the peak determines which targets fill before the stop", () => {
  const r = exitLadder(market, { ...settings, peak: 3 });
  close(r.tp2.net, 0);
  close(r.unrecovered, 1000 - net(750));
  close(r.remainder.qty, 70);
  close(r.remainder.price, 24);
  const early = exitLadder(market, { ...settings, peak: 1 });
  close(early.remainder.qty, 100);
  close(early.profit, net(800) - 1000);
  close(exitLadder(market, { ...settings, firstPct: 60 }).remainder.qty, 0);
});

test("invalid sizes, prices and zero liquidity never simulate a fill", () => {
  for (const invalid of [
    { firstPct: 61 },
    { firstPct: -1 },
    { second: 1.8 },
    { peak: NaN },
    { trail: 100 },
    { trail: 0 },
  ])
    assert.throws(() => exitLadder(market, { ...settings, ...invalid }));
  assert.throws(() => exitLadder({ ...market, drain: 1 }, settings), /unsold/);
  assert.throws(() => exitLadder({ ...market, size: 0 }, settings));
});
