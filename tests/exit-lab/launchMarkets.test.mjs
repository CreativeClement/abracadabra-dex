import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(
      ["./screenerProviders", "./solanaAddress"].includes(specifier) ? specifier + ".ts" : specifier,
      context,
    );
  },
});
const { recentPools, openingFeed } = await import("../../src/lib/launchMarkets.ts");
hook.deregister();

test("launches reject invalid responses and omit missing timestamps", () => {
  assert.throws(() => recentPools("geckoterminal", {}));
  assert.throws(() => recentPools("dexscreener", null));
  assert.deepEqual(recentPools("dexscreener", [null, {}]), []);
  assert.deepEqual(recentPools("geckoterminal", { data: [] }), []);
});

// Run with LIVE_LAUNCH_FEED=1 only when the two public providers are available.
for (const source of ["geckoterminal", "dexscreener"]) {
  test(
    "checks " + source + " live opening times and deduplication",
    {
      skip: process.env.LIVE_LAUNCH_FEED !== "1",
    },
    async (t) => {
      if (source === "dexscreener") {
        const request = globalThis.fetch;
        t.mock.method(globalThis, "fetch", (url, options) => {
          if (new URL(url).hostname === "api.geckoterminal.com") throw new Error("Primary unavailable");
          return request(url, options);
        });
      }
      const feed = await openingFeed();
      assert.equal(feed.source, source);
      assert.ok(feed.rows.length > 0);
      assert.equal(new Set(feed.rows.map((row) => row.poolAddress)).size, feed.rows.length);
      for (const [i, row] of feed.rows.entries()) {
        const age = Date.parse(feed.retrieved) - Date.parse(row.createdAt);
        assert.ok(age >= 0 && age <= 86_400_000);
        assert.ok(i === 0 || row.createdAt <= feed.rows[i - 1].createdAt);
        assert.ok(row.liquidityUsd === null || (Number.isFinite(row.liquidityUsd) && row.liquidityUsd >= 0));
      }
    },
  );
}
