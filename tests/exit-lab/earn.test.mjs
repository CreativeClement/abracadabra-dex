import { test } from "node:test";
import assert from "node:assert/strict";
import { earnRows, projectedGain, venues } from "../../src/lib/earn.ts";

const row = {
  pool: "ca7a051b-45b9-516a-9b40-8780d4cfa609",
  project: "raydium-amm",
  symbol: "A-B",
  chain: "Solana",
  exposure: "multi",
  outlier: false,
  tvlUsd: 100_000,
  apy: 5,
  apyBase: null,
  apyReward: 0,
};
const stake = {
  ...row,
  project: "jito-liquid-staking",
  symbol: "JITOSOL",
  exposure: "single",
  tvlUsd: 200_000,
  pool: "0e7d0722-9054-4907-8593-567b353c0900",
};

test("Only eligible Solana pools and staking markets with reported yields pass", () => {
  for (const bad of [
    null,
    false,
    { ...row, project: "constructor" },
    { ...row, chain: "Ethereum" },
    { ...row, tvlUsd: 99999 },
    { ...row, outlier: true },
    { ...row, exposure: "single" },
    { ...row, pool: "../../external" },
    { ...row, apy: null },
    { ...row, apy: "197" },
    { ...row, apy: Infinity },
    { ...row, apy: -101 },
  ])
    assert.deepEqual(earnRows({ data: [bad] }), []);
  assert.throws(() => earnRows({ data: null }));
});

test("Earn retains zero rewards and missing fields, deduplicates and ignores upstream links", () => {
  const data = earnRows({ data: [{ ...row, url: "https://example.org" }, stake, { ...row, apy: 17 }] });
  assert.deepEqual(
    data.map((r) => r.symbol),
    ["JITOSOL", "A-B"],
  );
  assert.equal(venues[data[1].venue].href, "https://raydium.io/liquidity-pools/");
  assert.equal(venues[data[0].venue].kind, "stake");
  assert.equal(data[1].base, null);
  assert.equal(data[1].incentives, 0);
  assert.equal(data[1].mean, null);
  assert.equal(data[1].apy, 5);
  assert.equal(earnRows({ data: [{ ...row, apy: 0 }] })[0].apy, 0);
});

test("Projected earnings use annualized effective yield rather than compounding APR", () => {
  assert.ok(Math.abs(projectedGain(1000, 5, 365) - 50) < 1e-8);
  assert.ok(Math.abs(projectedGain(1000, 21, 182.5) - 100) < 1e-8);
  assert.equal(projectedGain(1000, -100, 365), -1000);
  assert.equal(projectedGain(1000, 0, 90), 0);
  assert.equal(projectedGain(-1, 5, 365), null);
  assert.equal(projectedGain(1000, NaN, 365), null);
});
