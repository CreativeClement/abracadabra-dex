import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const hook = registerHooks({
  resolve(s, c, next) {
    return next(s.endsWith("/solanaAddress") ? s + ".ts" : s, c);
  },
});
const { validMint, normalizeMarket, fetchMarket } = await import("../../src/lib/exit-lab/exit-markets.ts");
hook.deregister();

const mint = "So11111111111111111111111111111111111111112";
const asOf = "2026-01-01T00:00:00Z";
const id = (digit) => "1".repeat(31) + digit;
const pair = (digit, tvl = 1000, price = "123.40", edits = {}) => ({
  chainId: "solana",
  baseToken: { address: mint, name: "Wrapped SOL", symbol: "SOL" },
  quoteToken: { symbol: "USDC" },
  pairAddress: id(digit),
  dexId: "orca",
  priceUsd: price,
  liquidity: { usd: tvl },
  ...edits,
});

test("Base58 byte length includes leading zero bytes", () => {
  for (const value of [mint, "1".repeat(32), id("4"), "2".repeat(44)]) assert.equal(validMint(value), true);
  for (const value of [
    null,
    "",
    "Z".repeat(32),
    "1".repeat(33),
    "z".repeat(44),
    mint + " ",
    id("0"),
    id("O"),
    id("I"),
    id("l"),
  ]) {
    assert.equal(validMint(value), false);
  }
});

test("exact Solana base mint only, case-sensitive pool IDs and deduplication after validation", () => {
  const market = normalizeMarket(
    mint,
    [
      null,
      pair("a", -1),
      pair("z", 12, "123", { chainId: "ethereum" }),
      pair("z", 12, "234", { baseToken: { address: "so" + mint.slice(2) }, quoteToken: { address: mint } }),
      pair("a"),
      pair("a", 1000000, "10000"),
      pair("A", "800.2", "1"),
      pair("0"),
      pair("2", "0x4000"),
      pair("3", {}),
      pair("6", null),
      pair("7", Infinity),
      pair("8", 0),
    ],
    asOf,
  );
  assert.deepEqual(
    market.pools.map((p) => p.id),
    [id("a"), id("A")],
  );
  assert.equal(market.price, 123.4);
  assert.equal(market.omitted, 11);
  assert.equal(market.asOf, asOf);
  assert.equal(market.symbol, "SOL");
});

test("prices use only priced liquidity and the lower weighted median", () => {
  const market = normalizeMarket(
    mint,
    [pair("a", 20, "1e-6"), pair("b", 50, "2e-6"), pair("c", 29, "1000"), pair("d", 1000, null)],
    asOf,
  );
  assert.equal(market.price, 0.000002);
  assert.deepEqual(
    market.pools.map((p) => p.tvl),
    [1000, 50, 29, 20],
  );
  assert.equal(normalizeMarket(mint, [pair("a", 1, 9), pair("b", 1, 10)], asOf).price, 9);
  assert.equal(
    normalizeMarket(mint, [pair("a", 100, "-0.1"), pair("b", 92, "Infinity"), pair("c", 2, null)], asOf)
      .price,
    null,
  );
});

test("provider metadata is bounded, directional overrides stripped and missing quotes labeled", () => {
  const market = normalizeMarket(
    mint,
    [
      pair("a", 1000, 50, {
        baseToken: { address: mint, name: "x".repeat(100), symbol: "S\u202eO\x00L" },
        quoteToken: undefined,
        dexId: "a".repeat(80),
      }),
    ],
    asOf,
  );
  assert.equal(market.name.length, 60);
  assert.equal(market.symbol, "SOL");
  assert.equal(market.pools[0].venue.length, 32);
  assert.equal(market.pools[0].quote, "?");
});

test("rejects missing, malformed or unusable markets", () => {
  assert.throws(() => normalizeMarket(mint, [], asOf), /no pools/);
  assert.throws(() => normalizeMarket(mint, {}, asOf), /invalid pool list/);
  assert.throws(() => normalizeMarket(mint, [pair("A", 0)], asOf), /positive USD liquidity/);
  assert.throws(() => normalizeMarket(mint, Array(1001), asOf), /too many/);
});

test("rejects invalid input before sending anything and uses only the public endpoint", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.dexscreener.com/token-pairs/v1/solana/" + mint);
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    return Response.json([pair("5")]);
  });
  await assert.rejects(fetchMarket(mint + "/bad"), /Base58/);
  await assert.rejects(fetchMarket(mint, AbortSignal.abort()), { name: "AbortError" });
  assert.equal(mock.mock.callCount(), 0);
  const market = await fetchMarket(mint);
  assert.equal(market.price, 123.4);
  assert.equal(mock.mock.callCount(), 1);
});

test("uses a smaller public listing only after HTTP 404", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("/token-pairs/") ? new Response(null, { status: 404 }) : Response.json([pair("8")]),
  );
  assert.equal((await fetchMarket(mint)).pools.length, 1);
  assert.equal(mock.mock.calls[1].arguments[0], "https://api.dexscreener.com/tokens/v1/solana/" + mint);
});

test("rate limits, upstream errors, oversized responses and broken JSON stay visible", async (t) => {
  const responses = [
    new Response(null, { status: 429 }),
    new Response(null, { status: 502 }),
    new Response("x".repeat(1048577)),
    new Response("error"),
  ];
  const mock = t.mock.method(globalThis, "fetch", async () => responses.shift());
  for (const message of [/rate limit/, /HTTP 502/, /oversized/, /valid JSON/])
    await assert.rejects(fetchMarket(mint), message);
  assert.equal(mock.mock.callCount(), 4);
});
