import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const hook = registerHooks({
  resolve(s, c, next) {
    return next(s === "./solanaAddress" ? s + ".ts" : s, c);
  },
});
const { SOL, USDC, swapPair } = await import("../../src/lib/swapPair.ts");
hook.deregister();

test("swap links select the intended pair without passing signing or fee parameters", () => {
  const other = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
  for (const [mint, sell, buy] of [
    [undefined, SOL, USDC],
    [SOL, USDC, SOL],
    [USDC, SOL, USDC],
    [other, SOL, other],
  ]) {
    const pair = swapPair(mint);
    assert.equal(pair.sell, sell);
    assert.equal(pair.buy, buy);
    assert.equal(pair.custom, mint === other);
    assert.equal(pair.external, "https://jup.ag/swap?buy=" + buy + "&sell=" + sell);
  }
});
test("bad and repeated swap addresses do not fall through to SOL/USDC", () => {
  for (const mint of ["", "invalid", SOL + "&fee=99", [SOL, USDC], "1".repeat(33)])
    assert.equal(swapPair(mint), null);
});
