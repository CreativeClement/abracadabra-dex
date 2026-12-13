import assert from "node:assert/strict";
import test from "node:test";
import { Keypair, Transaction, SystemProgram } from "@solana/web3.js";
import { buildNativeMint } from "../src/lib/nativeMint";
import { quoteFor, reconstruct, signedPlan, walletSignature } from "../src/lib/issuance";

// All keys and blockhashes here are disposable, random and offline.
const owner = Keypair.generate();
const terms = {
  blockhash: Keypair.generate().publicKey.toBase58(),
  lastValidBlockHeight: 100,
  fee: 5000,
  mintRent: 2300000,
  ataRent: 1500000,
};
const input = { name: "Offline Test", symbol: "test", supply: "100000000", decimals: 6, uri: "" };
const make = () => buildNativeMint(owner.publicKey, input, "01".repeat(16), terms);
test("signed issuance round trips via a detached signature and the original plan only", async () => {
  const plan = await make();
  const quote = JSON.parse(JSON.stringify(quoteFor(plan)));
  const browser = await reconstruct(quote);
  const expected = Uint8Array.from(browser.transaction.serializeMessage());
  browser.transaction.sign(owner);
  const signature = walletSignature(browser.transaction, expected);
  const relay = await signedPlan({ quote, signature });
  assert.deepEqual(relay.transaction.serialize(), browser.transaction.serialize());
  for (const change of [
    { mint: owner.publicKey.toBase58() },
    { ata: owner.publicKey.toBase58() },
    { seed: "02".repeat(16) },
    { creator: Keypair.generate().publicKey.toBase58() },
    { input: { ...input, supply: "42" } },
    { terms: { ...terms, mintRent: terms.mintRent + 1 } },
    { terms: { ...terms, blockhash: Keypair.generate().publicKey.toBase58() } },
  ])
    await assert.rejects(() => signedPlan({ quote: { ...quote, ...change }, signature }));
  await assert.rejects(() => signedPlan({ quote, signature: "1".repeat(64) }));
});
test("wallet edits, extra recipients and unsigned messages are rejected", async () => {
  const { transaction } = await make();
  const original = Uint8Array.from(transaction.serializeMessage());
  assert.throws(() => walletSignature(transaction, original));
  const wallet = Transaction.from(transaction.serialize({ requireAllSignatures: false }));
  wallet.add(
    SystemProgram.transfer({
      fromPubkey: owner.publicKey,
      toPubkey: Keypair.generate().publicKey,
      lamports: 1,
    }),
  );
  wallet.sign(owner);
  assert.throws(() => walletSignature(wallet, original));
});
