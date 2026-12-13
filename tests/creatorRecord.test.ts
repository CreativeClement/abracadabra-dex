import assert from "node:assert/strict";
import { test } from "node:test";
import bs58 from "bs58";
import { Keypair, Transaction, type TransactionInstruction, VersionedTransaction } from "@solana/web3.js";
import {
  createInitializeMintInstruction,
  createInitializeMint2Instruction,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { createInitializeInstruction } from "@solana/spl-token-metadata";
import { inspectCreation } from "../src/lib/server/creatorRecord";
import { GET } from "../src/app/api/creator/route";
import { genesis } from "../src/lib/server/mint";

const creator = Keypair.generate();
const wallet = creator.publicKey.toBase58();
const mint = Keypair.generate().publicKey;
const pk = () => Keypair.generate().publicKey;
const metadata = createInitializeInstruction({
  mint,
  metadata: mint,
  updateAuthority: creator.publicKey,
  mintAuthority: creator.publicKey,
  programId: TOKEN_2022_PROGRAM_ID,
  name: "Arcane\u202e Coin",
  symbol: "ARC",
  uri: "https://example.org/coin.json",
});
const init = createInitializeMint2Instruction(mint, 6, creator.publicKey, null, TOKEN_2022_PROGRAM_ID);
function fixture(instructions: TransactionInstruction[], payer = creator) {
  const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: pk().toBase58() }).add(
    ...instructions,
  );
  tx.sign(...(payer === creator ? [creator] : [payer, creator]));
  const row = {
    signature: bs58.encode(tx.signature!),
    slot: 255,
    err: null,
    confirmationStatus: "finalized",
  };
  const receipt = {
    slot: 255,
    blockTime: 1700000000,
    transaction: [tx.serialize().toString("base64"), "base64"] as [string, string],
    meta: { err: null, innerInstructions: [] },
  };
  return { row, receipt };
}
function request(key = wallet) {
  return new Request("https://example.org/api/creator?wallet=" + key);
}

test("Creator history verifies the signed mint authority even with a distinct fee payer", () => {
  const payer = Keypair.generate();
  const { row, receipt } = fixture([init, metadata], payer);
  const result = inspectCreation(wallet, row, receipt);
  assert.equal(result.signed, true);
  assert.notEqual(result.walletSignature, row.signature);
  const transaction = VersionedTransaction.deserialize(Buffer.from(receipt.transaction[0], "base64"));
  assert.equal(result.walletSignature, bs58.encode(transaction.signatures[1]));
  assert.deepEqual(result.creations, [
    {
      mint: mint.toBase58(),
      signature: row.signature,
      slot: row.slot,
      blockTime: receipt.blockTime,
      program: "Token-2022",
      name: "Arcane Coin",
      symbol: "ARC",
    },
  ]);
  assert.equal(inspectCreation(payer.publicKey.toBase58(), row, receipt).creations.length, 0);
  assert.equal(inspectCreation(mint.toBase58(), row, receipt).signed, false);
  const forged = Buffer.from(receipt.transaction[0], "base64");
  forged[65] ^= 1;
  assert.throws(
    () => inspectCreation(wallet, row, { ...receipt, transaction: [forged.toString("base64"), "base64"] }),
    /signer/,
  );
});

test("Creator history distinguishes SPL mint initialization, metadata-only writes and lookalike programs", () => {
  const { row, receipt } = fixture([
    createInitializeMintInstruction(mint, 6, creator.publicKey, null, TOKEN_PROGRAM_ID),
  ]);
  const creation = inspectCreation(wallet, row, receipt).creations[0];
  assert.equal(creation.program, "SPL Token");
  assert.equal(creation.symbol, null);
  for (const ix of [metadata, { ...init, programId: pk() }]) {
    const other = fixture([ix]);
    assert.equal(inspectCreation(wallet, other.row, other.receipt).creations.length, 0);
  }
  assert.throws(() => inspectCreation(wallet, { ...row, err: "Failed" }, receipt));
  assert.throws(() => inspectCreation(wallet, { ...row, slot: row.slot + 1 }, receipt));
  assert.throws(() => inspectCreation(wallet, { ...row, signature: "1".repeat(64) }, receipt));
});

test("Recognizes a signer-authority mint initialization from finalized CPI records", () => {
  const { row, receipt } = fixture([metadata]);
  const keys = VersionedTransaction.deserialize(Buffer.from(receipt.transaction[0], "base64")).message
    .staticAccountKeys;
  const inner = {
    programIdIndex: keys.findIndex((k) => k.equals(TOKEN_2022_PROGRAM_ID)),
    accounts: [keys.findIndex((k) => k.equals(mint))],
    data: bs58.encode(init.data),
  };
  const result = inspectCreation(wallet, row, {
    ...receipt,
    meta: { err: null, innerInstructions: [{ instructions: [inner] }] },
  });
  assert.equal(result.creations.length, 1);
  assert.equal(result.creations[0].symbol, "ARC");
});

test("Creator history rejects invalid inputs and the wrong cluster, returning safe throttle errors", async (t) => {
  let count = 0;
  t.mock.method(globalThis, "fetch", async () => {
    count++;
    if (count === 1) return Response.json({ result: genesis.devnet });
    return new Response("Private provider detail", { status: 429 });
  });
  assert.equal((await GET(request("bad"))).status, 400);
  assert.equal((await GET(request("1".repeat(32)))).status, 400);
  assert.equal(count, 0);
  assert.equal((await GET(request())).status, 502);
  const limited = await GET(request());
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("Retry-After"), "30");
  assert.ok(!(await limited.text()).includes("Private provider detail"));
});

test("Finalized creator history records only attributable proofs and reports failed and missing signatures", async (t) => {
  const { row, receipt } = fixture([init, metadata]);
  const other = fixture([metadata]);
  const failed = fixture([init]);
  const seen: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    const { method, params } = JSON.parse(init.body as string);
    seen.push(method);
    if (method === "getGenesisHash") return Response.json({ result: genesis["mainnet-beta"] });
    assert.equal(params[1].commitment, "finalized");
    if (method === "getSignaturesForAddress") {
      assert.equal(params[0], wallet);
      assert.ok(params[1].limit <= 13);
      return Response.json({ result: [row, other.row, { ...failed.row, err: "InstructionError" }] });
    }
    assert.equal(method, "getTransaction");
    assert.equal(params[1].maxSupportedTransactionVersion, 1);
    return Response.json({ result: params[0] === row.signature ? receipt : null });
  });
  const response = await GET(request());
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.network, "mainnet-beta");
  assert.equal(result.signed, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.scanned, 3);
  assert.equal(result.unavailable, 1);
  assert.equal(result.partial, true);
  assert.equal(result.more, false);
  assert.equal(result.creations[0].signature, row.signature);
  assert.deepEqual(
    result.transactions.map((activity: { status: string }) => activity.status),
    ["signed", "unavailable", "failed"],
  );
  assert.equal(result.transactions[0].walletSignature, row.signature);
  assert.equal(seen.length, 4);
});
