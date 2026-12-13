import test from "node:test";
import assert from "node:assert/strict";
import { PublicKey } from "@solana/web3.js";
import { bindSale, fundingFeed, saleAddresses, selectSales } from "../src/lib/server/genesisSales";

const program = new PublicKey("GNS1S5J5AspKXgpjz6SvKL66kPaKWAhaGRhCqPRxii2B");
const sol = new PublicKey("So11111111111111111111111111111111111111112");
const mint = new PublicKey("Ennrh3brMnbMdEZxDQ3AD4nfgWuEDWYjgUBvyJ7QPLEX");
const url = "https://www.metaplex.com/token/" + mint.toBase58();
const start = Date.parse("2026-11-12T18:00:00Z");
const end = start + 48 * 3600 * 1000;
function fixture(presale = false, index = 0) {
  const [genesis, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from("genesis_v2"), mint.toBuffer(), Buffer.from([index, 0])], program,
  );
  const type = presale ? "presale" : "launchpool";
  const launch = {
    type, mechanic: type + "V2", status: "live", launchPage: url, genesisAddress: genesis.toBase58(),
    startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString(),
  };
  const listing = { launch, baseToken: { address: mint.toBase58(), name: "Demo\u202E", symbol: "D" } };
  const [sale] = selectSales({ data: [listing] }, start);
  const root = Buffer.alloc(136);
  root.set([18, bump, index, 0, 1]);
  program.toBuffer().copy(root, 8);
  mint.toBuffer().copy(root, 40);
  sol.toBuffer().copy(root, 72);
  const bucket = Buffer.alloc(presale ? 1264 : 1712);
  bucket[0] = presale ? 19 : 26;
  genesis.toBuffer().copy(bucket, presale ? 56 : 88);
  bucket.writeBigUInt64LE(460_000_000n, presale ? 24 : 32);
  bucket.writeBigUInt64LE(250_000_000_000n, presale ? 1128 : 1536);
  const window = presale ? 256 : 280;
  bucket[window] = 1;
  bucket[window + 64] = presale ? 6 : 1;
  bucket.writeBigInt64LE(BigInt(start / 1000), window + 48);
  bucket.writeBigInt64LE(BigInt(end / 1000), window + 112);
  bucket.writeBigInt64LE(0x7fff_ffff_ffff_ffffn, window + 120);
  const lp = Buffer.alloc(1024);
  lp[0] = 22;
  genesis.toBuffer().copy(lp, 16);
  lp.writeBigUInt64LE(31557600n, 680);
  lp.writeBigUInt64LE(7889400n, 688);
  const accounts = [root, bucket, lp].map(data => ({ owner: program, executable: false, data, lamports: 1, rentEpoch: 0 }));
  return { listing, sale, accounts, root, bucket, lp };
}

test("keeps only matching sale types and canonical mint URLs, never trusts provider verification", () => {
  const { listing, sale } = fixture();
  assert.equal(sale.name, "Demo");
  assert.equal(sale.url, null);
  const altered = (patch: Record<string, unknown>) => ({ ...listing, launch: { ...listing.launch, ...patch } });
  for (const patch of [
    { mechanic: "bondingCurveV2" }, { type: "presale" }, { genesisAddress: "garbage" },
    { launchPage: "https://www.metaplex.com.bad.example/token/" + mint },
    { launchPage: url + "?redirect=https://example.org" }, { launchPage: url + "x" },
    { startTime: "invalid" }, { endTime: listing.launch.startTime },
  ]) assert.deepEqual(selectSales({data: [altered(patch)]}, start), []);
  assert.deepEqual(selectSales({data: [altered({verified:true}), listing]}, start), [sale]);
  assert.deepEqual(selectSales({data: []}, start), []);
  assert.throws(() => selectSales({error: "down"}, start));
});

test("separates upcoming, live and expired windows and caps the recent archive", () => {
  const data = Array.from({ length: 10 }, (_, i) => fixture(false, i).listing);
  assert.equal(selectSales({ data }, end).length, 6);
  data[1].launch.status = "upcoming";
  data[1].launch.startTime = new Date(start + 60_000).toISOString();
  data[2].launch.status = "graduated";
  const sales = selectSales({ data }, start);
  assert.equal(sales.filter(s => s.status === "live").length, 8);
  assert.equal(sales.at(-2)?.status, "upcoming");
  assert.equal(sales.at(-1)?.status, "ended");
});

test("derives the known mainnet accounts and checks sale and Raydium records separately", () => {
  const { sale, accounts } = fixture();
  assert.deepEqual(saleAddresses(sale).map(a => a.toBase58()), [
    "BkKYGjG14dK9DHQe4H44rsnpgPHHwZAwSxwNniXYYLaq",
    "EJY12AcxQZZJqgnmrSTFDBSmtBVjTBRrSzt2BSkn26ko",
    "9s4EgPY783mXuWtuzNjNmi8bRkgteh4rLfopfhRYxkAr",
  ]);
  for (const presale of [false, true]) {
    const f = fixture(presale);
    const bound = bindSale(f.sale, f.accounts);
    assert.equal(bound.url, url);
    assert.equal(bound.verified, true);
    assert.equal(bound.status, "live");
    assert.equal(bound.authority, program.toBase58());
    assert.equal(bound.minimumSol, 250);
    assert.equal(bound.depositedSol, 0.46);
    assert.equal(bound.lpHasBalance, false);
    assert.equal(bound.lpDurationSeconds, 31557600);
    assert.equal(bound.lpPeriodSeconds, 7889400);
  }
  accounts[2].owner = mint;
  assert.equal(bindSale(sale, accounts).lpHasBalance, null);
  accounts[0].owner = mint;
  assert.equal(bindSale(sale, accounts).url, null);
});

test("fails closed on malformed bindings, mismatched mint, missing buckets or divergent times", () => {
  for (const [i, offset] of [[0, 0], [0, 1], [0, 2], [0, 4], [0, 40], [1, 0], [1, 88], [1, 328], [1, 392]]) {
    const { sale, accounts } = fixture();
    accounts[i].data[offset] ^= 1;
    assert.deepEqual(bindSale(sale, accounts), sale);
  }
  const { sale, accounts } = fixture();
  assert.deepEqual(bindSale(sale, [null, null]), sale);
  accounts[1].data = Buffer.alloc(5);
  assert.deepEqual(bindSale(sale, accounts), sale);
});

test("a triggered presale is closed and unknown amounts are never shown as SOL", () => {
  const { sale, accounts, bucket, root } = fixture(true);
  bucket.writeBigInt64LE(BigInt(start / 1000), 376);
  bucket.writeBigUInt64LE(0xffff_ffff_ffff_ffffn, 1128);
  const closed = bindSale(sale, accounts);
  assert.equal(closed.status, "ended");
  assert.equal(closed.minimumSol, null);
  mint.toBuffer().copy(root, 72);
  assert.equal(bindSale(sale, accounts).depositedSol, null);
});

test("wrong-network and failed mainnet lookups keep research visible without outbound sale links", async t => {
  const { listing, accounts } = fixture();
  let cluster = "wrong-network";
  t.mock.method(globalThis, "fetch", async (target: string, init: RequestInit) => {
    if (target === "https://api.metaplex.com/v1/launches") return Response.json({data: [listing]});
    const { method, id } = JSON.parse(String(init.body));
    const value = accounts.map(a => ({ ...a, owner: a.owner.toBase58(), data: [a.data.toString("base64"), "base64"] }));
    const result = method === "getGenesisHash" ? cluster : { context: {slot: 100}, value };
    return Response.json({ jsonrpc: "2.0", result, id });
  });
  const failed = await fundingFeed();
  assert.ok(failed.warning);
  assert.equal(failed.slot, null);
  assert.equal(failed.sales[0].url, null);
  cluster = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
  const passed = await fundingFeed();
  assert.equal(passed.warning, null);
  assert.equal(passed.slot, 100);
  assert.equal(passed.sales[0].url, url);
});
