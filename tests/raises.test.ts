import assert from "node:assert/strict";
import { test } from "node:test";
import { getRaises, normalizeRaises } from "../src/lib/server/raises";

// Public API capture, including a v0.7 mint/account pair.
const updatedAt = "2026-12-13T15:08:09.172Z";
const now = Date.parse(updatedAt);
const launch = {
  launchAddress: "AXAG2hTfdb7kPjuVbdwNLZhKjgh3geiyX2Qw1xuUQ5fZ",
  version: "v0.7",
  tokenAddress: "5g3MGEEfHJMWG61cfjWBdeC7wH59qvVNMyo4AHLbmeta",
  quoteMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  quoteDecimals: 6,
  committerCount: 9,
  totalCommitted: "3794.44",
  totalCommittedRaw: "3794440000",
  minimumRaise: "200000",
  minimumRaiseRaw: "200000000000",
  closeTime: 1797267615,
  tokenName: "Pepper",
  tokenSymbol: "PEPPER",
};
const data = { updatedAt, launches: [launch], count: 1 };
const normalize = (patch: Record<string, unknown>) =>
  normalizeRaises({ ...data, launches: [{ ...launch, ...patch }] }, now);

test("matches MetaDAO's launch PDA, decimal units and fixed external links", () => {
  const result = normalize({ termsUrl: "https://other.invalid", tokenSymbol: "A\u202eB" });
  assert.equal(result.raises.length, 1);
  assert.equal(result.raises[0].tokenName, "Pepper");
  assert.equal(result.raises[0].tokenSymbol, null);
  assert.equal(result.raises[0].totalCommitted, "3794.44");
  assert.equal(result.termsUrl, "https://metadao.fi/terms");
  assert.equal(result.directoryUrl, "https://metadao.fi/companies");
  assert.ok(!JSON.stringify(result).includes("other.invalid"));
});

test("filters incorrect accounts, networks, values, and wrong currencies", () => {
  for (const invalid of [
    { version: "v0.6" },
    { version: "v0.9" },
    { launchAddress: launch.tokenAddress },
    { tokenAddress: launch.launchAddress },
    { tokenAddress: "0" },
    { cluster: "devnet" },
    { quoteMint: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" },
    { quoteDecimals: 9 },
    { totalCommittedRaw: "3794440001" },
    { totalCommitted: "3794.4400001" },
    { minimumRaise: "2e5" },
    { minimumRaise: "0", minimumRaiseRaw: "0" },
    { minimumRaise: "18446744073709.551616", minimumRaiseRaw: "18446744073709551616" },
    { committerCount: -1 },
    { closeTime: now },
  ])
    assert.deepEqual(normalize(invalid).raises, [], JSON.stringify(invalid));
});

test("expires cached rounds at closing and rejects stale, future and malformed snapshots", () => {
  assert.equal(normalize({ closeTime: Math.floor(now / 1000) }).raises.length, 0);
  assert.equal(normalize({ closeTime: Math.ceil(now / 1000) }).raises.length, 1);
  assert.throws(() => normalizeRaises(data, now + 601_000));
  assert.throws(() => normalizeRaises(data, now - 61_000));
  assert.throws(() => normalizeRaises({ ...data, network: "devnet" }, now));
  assert.throws(() => normalizeRaises({ ...data, count: 2 }, now));
  assert.throws(() => normalizeRaises({ ...data, launches: [launch, launch], count: 2 }, now));
  assert.deepEqual(normalizeRaises({ updatedAt, launches: [], count: 0 }, now).raises, []);
});

test("requests the official API directly and fails closed on upstream errors", async () => {
  const result = await getRaises(async (url, init) => {
    assert.equal(url, "https://market-api.metadao.fi/v1/api/launches/live");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    return Response.json({ updatedAt: new Date().toISOString(), count: 0, launches: [] });
  });
  assert.deepEqual(result.raises, []);
  await assert.rejects(getRaises(async () => new Response("limited", { status: 429 })));
  await assert.rejects(getRaises(async () => new Response("unexpected")));
});
