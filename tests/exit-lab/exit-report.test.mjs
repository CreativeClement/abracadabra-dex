import { registerHooks } from "node:module";
const resolveTs = registerHooks({
  resolve(s, c, next) {
    return next(s === "./exit-model" || s === "./launches" ? s + ".ts" : s, c);
  },
});
import test from "node:test";
import assert from "node:assert/strict";
const { makeReport } = await import("../../src/lib/exit-lab/exit-report.ts");
resolveTs.deregister();
const pool = (id, tvl, enabled = true) => ({
  id,
  tvl,
  enabled,
  feeBps: 0,
  venue: "AMM",
  quote: "USDC",
});
const data = {
  symbol: "TEST",
  mint: "sampleMint",
  asOf: "2026-12-13T03:05:17Z",
  source: "GeckoTerminal snapshot",
  size: 100,
  drain: 0.2,
  tolerance: 0.05,
  pools: [pool("A", 500), pool("B", 3000, false), pool("C", 1500)],
};
const csv = makeReport(data);
const row = (label, text = csv) =>
  text
    .split("\r\n")
    .find((line) => line.startsWith('"' + label + '",'))
    .split(",");

test("exports the snapshot, assumptions and USD amounts", () => {
  for (const value of [
    data.mint,
    data.asOf,
    data.source,
    "Simulation only",
    "constant product",
    "USD",
    "bps",
  ]) {
    assert.ok(csv.includes(value));
  }
  assert.equal(row("Maximum loss (%)")[1], "5");
  assert.equal(row("Position at spot (USD)")[1], "100");
  assert.equal(csv, makeReport(data));
});

test("stress rows match independent constant-product calculations", () => {
  for (const [name, removed] of [
    ["Baseline", 0],
    ["Selected", 20],
    ["Stress 25%", 25],
    ["Stress 50%", 50],
    ["Stress 75%", 75],
  ]) {
    const result = row(name);
    const reserve = 1000 * (1 - removed / 100);
    assert.equal(+result[1], removed);
    assert.ok(Math.abs(+result[2] - (100 * reserve) / (100 + reserve)) < 1e-6);
    assert.ok(Math.abs(+result[7] - reserve / 19) < 1e-6);
  }
  const disabled = row("Largest active pool disabled");
  assert.equal(disabled[9], '"C"');
  assert.equal(+disabled[1], 20);
  assert.ok(Math.abs(+disabled[2] - 200 / 3) < 1e-6);
});

test("split rows preserve order and reconcile with selected proceeds", () => {
  assert.deepEqual(
    ["A", "B", "C"].map((id) => +row(id)[6]),
    [25, 0, 75],
  );
  assert.equal(row("B")[3], '"No"');
  const total = ["A", "B", "C"].reduce((sum, id) => sum + Number(row(id)[7]), 0);
  assert.ok(Math.abs(total - Number(row("Selected")[2])) < 1e-6);
});

test("quotes user strings and prevents new rows or spreadsheet formulas", () => {
  const risky = makeReport({
    ...data,
    symbol: " \t=2+3",
    mint: "+12",
    source: 'A,"B"\nC',
    pools: [{ ...pool("@x", 200), venue: "-foo", quote: "\u200B=unsafe" }],
  });
  for (const escaped of ["'=2+3", "'+12", "'@x", "'-foo", "'\u200B=unsafe", 'A,""B"" C']) {
    assert.ok(risky.includes('"' + escaped + '"'));
  }
  assert.equal(risky.split("\n").length, csv.split("\n").length - 2);
});

test("reports zero proceeds for absent liquidity or a sole pool disabled", () => {
  const empty = makeReport({ ...data, pools: [] });
  assert.equal(+row("Selected", empty)[2], 0);
  assert.ok(!empty.includes("Largest active pool disabled"));
  const single = makeReport({ ...data, pools: [pool("A", 1000)] });
  assert.equal(+row("Largest active pool disabled", single)[2], 0);
});
