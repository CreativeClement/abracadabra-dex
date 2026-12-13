import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const hook = registerHooks({
  resolve(s, c, next) {
    return next(s.endsWith("/solanaAddress") ? s + ".ts" : s, c);
  },
});
const { groupMints, ticker, validAddress } = await import("../../src/components/screener/mintGroups.ts");
hook.deregister();

const mint = "So11111111111111111111111111111111111111112";
const twin = "So1111111111111111111111111111111111111111A";
const other = twin.slice(0, -1) + "a";
const pool = (n) => "1".repeat(31) + n;
function row(n, changes = {}) {
  return {
    mintAddress: mint,
    poolAddress: pool(n),
    symbol: " Abra ",
    name: "Abra",
    venueName: "Venue",
    liquidityUsd: 11,
    ...changes,
  };
}

test("validates byte count after decoding Base58 including leading zeroes", () => {
  for (const id of [mint, twin, other, "1".repeat(32), pool(2), "2".repeat(44)]) {
    assert.equal(validAddress(id), true, id);
  }
  for (const id of [
    "",
    null,
    "1".repeat(31),
    "1".repeat(33),
    "2".repeat(32),
    "z".repeat(44),
    "1".repeat(31) + "zz",
    mint + " ",
    ...[..."0OIl"].map((x) => pool(x)),
  ]) {
    assert.equal(validAddress(id), false, String(id));
  }
});

test("matches trimmed exact tickers with no partial or unknown matches", () => {
  assert.equal(ticker(" Abra "), "ABRA");
  const rows = [row(2, { symbol: "abRA!" }), row(3, { symbol: "?" }), row(4, { symbol: " " }), row(5)];
  assert.deepEqual(groupMints(rows, " abra ")[0].pools, [rows[3]]);
  for (const query of ["?", "  ", "ABR", "$ABRA"]) assert.deepEqual(groupMints(rows, query), []);
});

test("rejects malformed addresses before deduplication and preserves case and order", () => {
  const first = row("A", { mintAddress: other, name: "First" });
  const second = row("a", { mintAddress: twin });
  const third = row(3, { mintAddress: other, name: "Alias" });
  const groups = groupMints(
    [
      row("A", { mintAddress: "z".repeat(44) }),
      row(4, { poolAddress: "invalid" }),
      first,
      second,
      third,
      row("A"),
      row("a", { mintAddress: twin, liquidityUsd: 444 }),
    ],
    "abra",
  );
  assert.deepEqual(groups, [
    { mint: other, name: "First", pools: [first, third], liquidity: 22, partial: false },
    { mint: twin, name: "Abra", pools: [second], liquidity: 11, partial: false },
  ]);
});

test("distinguishes unknown, partial, and zero liquidity", () => {
  const groups = groupMints(
    [
      row(2, { liquidityUsd: null }),
      row(3, { liquidityUsd: 0, mintAddress: twin }),
      row(4, { liquidityUsd: null, mintAddress: other }),
      row(5, { mintAddress: other }),
      row(6, { liquidityUsd: NaN }),
      row(7, { liquidityUsd: -1 }),
    ],
    "ABRA",
  );
  assert.deepEqual(
    groups.map((g) => [g.liquidity, g.partial]),
    [
      [null, true],
      [0, false],
      [11, true],
    ],
  );
});
