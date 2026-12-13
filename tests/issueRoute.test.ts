import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Keypair } from "@solana/web3.js";
import { POST } from "../src/app/api/issue/route";
import { buildNativeMint } from "../src/lib/nativeMint";
import { quoteFor, walletSignature } from "../src/lib/issuance";
import { genesis } from "../src/lib/server/mint";

async function fixture(t: TestContext) {
  // Disposable offline signer, random blockhash and in-memory RPC only.
  const owner = Keypair.generate();
  const plan = await buildNativeMint(
    owner.publicKey,
    { name: "Offline Test", symbol: "TEST", supply: "1", decimals: 0 },
    "ad".repeat(16),
    {
      blockhash: Keypair.generate().publicKey.toBase58(),
      lastValidBlockHeight: 2,
      fee: 5000,
      mintRent: 2000000,
      ataRent: 1500000,
    },
  );
  const bytes = Uint8Array.from(plan.transaction.serializeMessage());
  plan.transaction.sign(owner);
  const receipt = { signature: walletSignature(plan.transaction, bytes), quote: quoteFor(plan) };
  const calls: string[] = [];
  const rpc = {
    valid: true,
    mainnet: true,
    status: null as object | null,
  };
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    const { method, id, params } = JSON.parse(String(init.body));
    calls.push(method);
    const context = { slot: 100 };
    const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
    switch (method) {
      case "getGenesisHash":
        return reply(rpc.mainnet ? genesis["mainnet-beta"] : genesis.devnet);
      case "getSignatureStatuses": {
        assert.deepEqual(params[0], [receipt.signature]);
        assert.equal(params[1].searchTransactionHistory, true);
        return reply({ context, value: [rpc.status] });
      }
      case "isBlockhashValid": {
        assert.equal(params[0], plan.blockhash);
        return reply({ context, value: rpc.valid });
      }
      case "getMultipleAccounts":
        return reply({ context, value: [null, null] });
      case "sendTransaction": {
        assert.deepEqual(Buffer.from(params[0], "base64"), plan.transaction.serialize());
        assert.ok(!params[1].skipPreflight);
        return reply(receipt.signature);
      }
      default:
        throw Error("Unexpected RPC " + method);
    }
  });
  function request(action: string, body = receipt) {
    return POST(
      new Request("https://example.org/api/issue", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, receipt: body }),
      }),
    );
  }
  return { calls, rpc, receipt, request };
}

test("issue relay checks cluster, signed blockhash, expiry and exact transaction before sending", async (t) => {
  const { request, rpc, receipt, calls } = await fixture(t);
  assert.equal((await request("submit", { ...receipt, signature: "1".repeat(64) })).status, 400);
  assert.deepEqual(calls, []);
  rpc.mainnet = false;
  assert.equal((await request("submit")).status, 503);
  rpc.mainnet = true;
  rpc.valid = false;
  assert.equal((await request("submit")).status, 409);
  assert.equal(calls.includes("sendTransaction"), false);
  rpc.valid = true;
  assert.equal((await (await request("submit")).json()).state, "pending");
  assert.equal(calls.filter((m) => m === "sendTransaction").length, 1);
});

test("missing receipt is reconciled by blockhash, never by an unsigned last valid height or a resend", async (t) => {
  const { request, rpc, receipt, calls } = await fixture(t);
  receipt.quote.terms.lastValidBlockHeight = 1;
  assert.equal((await (await request("status")).json()).state, "pending");
  rpc.valid = false;
  receipt.quote.terms.lastValidBlockHeight = Number.MAX_SAFE_INTEGER;
  assert.equal((await (await request("status")).json()).state, "unknown");
  assert.equal(calls.includes("sendTransaction"), false);
});

test("a finalized receipt is distinct from the creator's current account balances", async (t) => {
  const { request, rpc, calls } = await fixture(t);
  const status = { slot: 99, confirmations: null, err: null, confirmationStatus: "finalized" };
  rpc.status = { ...status, confirmationStatus: "confirmed" };
  assert.equal((await (await request("status")).json()).state, "pending");
  rpc.status = { ...status, err: "AccountInUse" };
  assert.equal((await (await request("status")).json()).state, "failed");
  rpc.status = status;
  const outcome = await (await request("status")).json();
  assert.equal(outcome.state, "finalized");
  assert.match(outcome.message, /could not be verified/);
  assert.ok(calls.includes("getMultipleAccounts"));
  assert.equal(calls.includes("sendTransaction"), false);
});
