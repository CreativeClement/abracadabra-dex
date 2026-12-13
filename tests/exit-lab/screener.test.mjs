import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const hook = registerHooks({
  resolve(s, c, next) {
    return next(s.endsWith("/solanaAddress") ? s + ".ts" : s, c);
  },
});
const { normalizePools, fetchScreenerPage, invalidAddressQuery } = await import(
  "../../src/lib/screenerProviders.ts"
);
hook.deregister();

const mint = "So11111111111111111111111111111111111111112";
const pool = "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
const pair = {
  chainId: "solana",
  dexId: "orca",
  pairAddress: pool,
  baseToken: { name: "Wrapped SOL", symbol: "SOL", address: mint },
  liquidity: { usd: 5 },
  priceUsd: "10.12345678",
  fdv: 99,
  priceChange: { m5: -2, h24: 3 },
  volume: { m5: 0, h24: 152 },
  txns: { m5: { buys: 2, sells: 7 }, h24: { buys: 3 } },
  pairCreatedAt: 1690000000000,
};
const query = { timeframe: "5m", source: "auto", page: 1, search: "" };

test("DexScreener excludes wrong chains, malformed addresses, duplicate pools and different mint case", () => {
  const rows = normalizePools(
    "dexscreener",
    [
      { ...pair, chainId: "ethereum" },
      { ...pair, pairAddress: "x" },
      { ...pair, baseToken: { address: "0".repeat(44) } },
      { ...pair, baseToken: { address: mint.toLowerCase() } },
      pair,
      { ...pair, priceUsd: "1000" },
    ],
    "5m",
    mint,
  );
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.equal(r.priceUsd, 10.12345678);
  assert.equal(r.txns, 9);
  assert.equal(r.volumeUsd, 0);
  assert.equal(r.changePct, -2);
  assert.equal(r.change24hPct, 3);
  assert.equal(r.marketCapUsd, null);
  assert.equal(r.bundleHoldPct, null);
  assert.equal(r.isVerified, false);
  assert.equal(r.mintAddress, mint);
  assert.equal(r.createdAt, new Date(1690000000000).toISOString());
  assert.equal(normalizePools("dexscreener", [pair], "24h", pool)[0].txns, null);
  assert.equal(normalizePools("dexscreener", { pairs: null }, "24h", mint).length, 0);
  assert.equal(invalidAddressQuery(mint), false);
  assert.equal(invalidAddressQuery("0".repeat(44)), true);
});

test("GeckoTerminal respects chain, base relationship, timeframe and exact mint spelling", async (t) => {
  const payload = {
    included: [
      { id: "solana_" + mint, attributes: { address: mint, name: "Wrapped SOL", symbol: "SOL" } },
      { id: "orca", attributes: { name: "Orca" } },
    ],
    data: [
      {
        id: "solana_" + pool,
        attributes: {
          address: pool,
          base_token_price_usd: "2.15",
          reserve_in_usd: "24000",
          transactions: { m5: { buys: 2, sells: 3 } },
        },
        relationships: { base_token: { data: { id: "solana_" + mint } }, dex: { data: { id: "orca" } } },
      },
    ],
  };
  let asked;
  t.mock.method(globalThis, "fetch", async (url) => {
    asked = url;
    return Response.json(payload);
  });
  const result = await fetchScreenerPage({ ...query, search: mint });
  assert.equal(asked.searchParams.get("query"), mint);
  assert.equal(result.source, "geckoterminal");
  assert.equal(result.coverage, "public-search-page");
  assert.equal(result.rows[0].txns, 5);
  assert.equal(result.rows[0].venueName, "Orca");
  assert.equal(normalizePools("geckoterminal", payload, "1h", mint.toLowerCase()).length, 0);
  payload.data[0].id = "other_" + pool;
  assert.equal(normalizePools("geckoterminal", payload, "5m", mint).length, 0);
});

test("automatic fallback labels curated liquidity, never fabricates pages or admits lookalike mints", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async (url) =>
    url.hostname.includes("geckoterminal")
      ? new Response(null, { status: 429 })
      : Response.json([{ ...pair, baseToken: { address: "1".repeat(32) } }, pair]),
  );
  const fallback = await fetchScreenerPage(query);
  assert.equal(fallback.source, "dexscreener");
  assert.equal(fallback.fallback, true);
  assert.equal(fallback.hasNextPage, false);
  assert.equal(fallback.coverage, "curated-solana-pools");
  assert.equal(fallback.rows.length, 1);
  assert.equal(fallback.rows[0].mintAddress, mint);
  const page2 = await fetchScreenerPage({ ...query, source: "dexscreener", page: 2 });
  assert.deepEqual(page2.rows, []);
  assert.equal(mock.mock.callCount(), 2);
});

test("pool-address lookup and keyword search return only Solana matches", async (t) => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    urls.push(url);
    if (url.pathname.startsWith("/token-pairs/")) return Response.json([]);
    return Response.json({ pairs: [{ ...pair, chainId: "base" }, pair] });
  });
  const r = await fetchScreenerPage({ ...query, source: "dexscreener", search: pool });
  assert.equal(r.rows.length, 1);
  assert.ok(urls[1].pathname.endsWith("/" + pool));
  assert.equal(r.coverage, "public-search-page");
  await fetchScreenerPage({ ...query, source: "dexscreener", search: "Wrapped SOL" });
  assert.equal(urls[2].searchParams.get("q"), "Wrapped SOL");
});

test("simultaneous outages fail visibly without sample data", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  await assert.rejects(fetchScreenerPage(query), /No public Solana/);
  assert.equal(mock.mock.callCount(), 2);
  await assert.rejects(fetchScreenerPage({ ...query, source: "geckoterminal" }), /GeckoTerminal/);
  assert.equal(mock.mock.callCount(), 3);
});
