import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Connection, Keypair, PublicKey, SystemInstruction, SystemProgram, VersionedTransaction,
  type AccountInfo,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID, AuthorityType, ExtensionType, TOKEN_2022_PROGRAM_ID,
  decodeInitializeMint2Instruction, decodeMintToCheckedInstruction, decodeSetAuthorityInstruction,
  getAssociatedTokenAddressSync, getMintLen, TokenInstruction,
} from "@solana/spl-token";
import { pack } from "@solana/spl-token-metadata";
import {
  buildNativeMint, prepareNativeMint, simulateNativeMint, validateNativeMint, verifyNativeMint,
  type NativeMintInput, type NativeMintPlan,
} from "../src/lib/nativeMint";

// Disposable public keys only. Every request below is served by an in-memory
// RPC fixture. No private key, real account, signature or submission is used.
const wallet = Keypair.generate().publicKey;
const seed = "1b".repeat(16);
const token = TOKEN_2022_PROGRAM_ID;
const mainnet = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const terms = {
  blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 500,
  mintRent: 3_500_000, ataRent: 2_074_080, fee: 5_000,
};
const tokenInput: NativeMintInput = {
  name: "Arcane Test", symbol: "test", decimals: 6,
  uri: "https://example.org/metadata.json", supply: "18446744073709.551615",
};
const build = () => buildNativeMint(wallet, tokenInput, seed, terms);

test("canonical input preserves exact u64 base units and bounds text in bytes", () => {
  const details = validateNativeMint(tokenInput);
  assert.equal(details.amount, (1n << 64n) - 1n);
  assert.equal(details.symbol, "TEST");
  assert.equal(validateNativeMint({ ...tokenInput, supply: "0.000001" }).amount, 1n);
  assert.equal(validateNativeMint({ ...tokenInput, decimals: 0, supply: "123" }).amount, 123n);
  assert.equal(validateNativeMint({ ...tokenInput, uri: undefined }).uri, "");
  for (const supply of ["18446744073709.551616", "1e8", "1.0000001", "0", "1,000", "-1", ".5", " 2", "0x10"]) {
    assert.throws(() => validateNativeMint({ ...tokenInput, supply }));
  }
  for (const invalid of [
    { decimals: 1.25 }, { decimals: 10 }, { decimals: -1 }, { name: "" }, { name: "🧪".repeat(9) },
    { name: "abc\u202e" }, { name: "a\0b" }, { symbol: "W$" }, { symbol: "a".repeat(11) },
    { uri: "http://example.org/logo" }, { uri: "https://user:password@example.org/" },
    { uri: "https://127.0.0.1/data" }, { uri: "https://example.org/" + "a".repeat(181) },
  ]) assert.throws(() => validateNativeMint({ ...tokenInput, ...invalid }));
});

test("deterministic atomic message has one signer, fixed program IDs and an exact supply to its own ATA", async () => {
  const plan = await build();
  const { transaction: tx, mint, ata } = plan;
  assert.deepEqual(tx.serializeMessage(), (await build()).transaction.serializeMessage());
  assert.ok(mint.equals(await PublicKey.createWithSeed(wallet, seed, token)));
  assert.ok(ata.equals(getAssociatedTokenAddressSync(mint, wallet, false, token)));
  assert.equal(tx.compileMessage().header.numRequiredSignatures, 1);
  assert.ok(tx.feePayer?.equals(wallet));
  assert.equal(tx.signatures[0].signature, null);
  assert.equal(plan.totalLamports, terms.mintRent + terms.ataRent + terms.fee);
  assert.equal(token.toBase58(), "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
  assert.deepEqual(tx.instructions.map(ix => ix.programId.toBase58()),
    [SystemProgram.programId, token, token, token, token, ASSOCIATED_TOKEN_PROGRAM_ID, token, token].map(k => k.toBase58()));
  const [create, pointer, init, metadata, lock, associated, mintTo, revoke] = tx.instructions;
  const allocated = SystemInstruction.decodeCreateWithSeed(create);
  assert.equal(allocated.space, getMintLen([ExtensionType.MetadataPointer]));
  assert.equal(allocated.lamports, terms.mintRent);
  assert.ok(allocated.programId.equals(token) && allocated.newAccountPubkey.equals(mint));
  assert.ok(allocated.basePubkey.equals(wallet) && allocated.fromPubkey.equals(wallet));
  assert.equal(allocated.seed, seed);
  assert.equal(pointer.data[0], TokenInstruction.MetadataPointerExtension);
  assert.deepEqual(pointer.data.subarray(2, 34), Buffer.alloc(32));
  assert.deepEqual(pointer.data.subarray(34), mint.toBuffer());
  const { data } = decodeInitializeMint2Instruction(init, token);
  assert.ok(data.mintAuthority.equals(wallet));
  assert.equal(data.freezeAuthority, null);
  assert.equal(data.decimals, tokenInput.decimals);
  assert.deepEqual(metadata.keys.map(k => k.pubkey), [mint, wallet, mint, wallet]);
  assert.equal(metadata.data.subarray(0,8).toString("hex"), "d2e11ea258b84d8d");
  assert.deepEqual(lock.keys.map(k => k.pubkey), [mint, wallet]);
  assert.equal(lock.data.subarray(0,8).toString("hex"), "d7e4a6e45464567b");
  assert.deepEqual(lock.data.subarray(8), Buffer.alloc(32));
  assert.deepEqual(associated.keys.map(k => k.pubkey), [wallet, ata, wallet, mint, SystemProgram.programId, token]);
  const minted = decodeMintToCheckedInstruction(mintTo, token);
  assert.equal(minted.data.amount, plan.input.amount);
  assert.equal(minted.data.decimals, plan.input.decimals);
  assert.deepEqual(mintTo.keys.map(k => k.pubkey), [mint, ata, wallet]);
  const locked = decodeSetAuthorityInstruction(revoke, token);
  assert.equal(locked.data.authorityType, AuthorityType.MintTokens);
  assert.equal(locked.data.newAuthority, null);
  assert.deepEqual(revoke.keys.map(k => k.pubkey), [mint, wallet]);
  const longest = await buildNativeMint(wallet, {
    ...tokenInput, name: "🧪".repeat(8), symbol: "ABCDEFGHIJ", uri: "https://example.org/" + "a".repeat(180),
  }, seed, terms);
  assert.ok(longest.transaction.serialize({ requireAllSignatures: false }).length <= 1232);
});

test("malformed public parameters, out-of-bounds rent and fee, and non-wallet payers fail closed", async () => {
  for (const bad of [
    { mintRent: 0 }, { mintRent: 10_000_001 }, { ataRent: 5_000_001 }, { fee: -1 }, { fee: 100_001 },
    { fee: 1.2 }, { blockhash: "bad" }, { lastValidBlockHeight: 0 },
  ]) await assert.rejects(buildNativeMint(wallet, tokenInput, seed, { ...terms, ...bad }));
  await assert.rejects(buildNativeMint(PublicKey.default, tokenInput, seed, terms), /wallet/);
  await assert.rejects(buildNativeMint(wallet, tokenInput, "short", terms), /seed/);
});

function simulatedState(plan: NativeMintPlan) {
  // Token-2022 mint and ATA account layouts, using SPL's metadata serializer.
  const { name, symbol, uri, amount, decimals } = plan.input;
  const metadata = Buffer.from(pack({ mint: plan.mint, name, symbol, uri, additionalMetadata: [] }));
  const mint = Buffer.alloc(getMintLen([ExtensionType.MetadataPointer], { [ExtensionType.TokenMetadata]: metadata.length }));
  mint.writeBigUInt64LE(amount, 36);
  mint[44] = decimals;
  mint[45] = 1;
  mint[165] = 1;
  mint.writeUInt16LE(ExtensionType.MetadataPointer, 166);
  mint.writeUInt16LE(64, 168);
  plan.mint.toBuffer().copy(mint, 202);
  mint.writeUInt16LE(ExtensionType.TokenMetadata, 234);
  mint.writeUInt16LE(metadata.length, 236);
  metadata.copy(mint, 238);
  const account = Buffer.alloc(170);
  plan.mint.toBuffer().copy(account);
  plan.creator.toBuffer().copy(account, 32);
  account.writeBigUInt64LE(amount, 64);
  account[108] = 1;
  account[165] = 2;
  account.writeUInt16LE(ExtensionType.ImmutableOwner, 166);
  return [mint, account].map((data, i): AccountInfo<Buffer> => ({
    data, owner: token, executable: false, rentEpoch: 0, lamports: i === 0 ? plan.mintRent : plan.ataRent,
  }));
}

test("read-only RPC preparation pays final rent and simulates the exact unsigned legacy message", async () => {
  const prepared = await build();
  const state = simulatedState(prepared);
  const addresses = [prepared.mint.toBase58(), prepared.ata.toBase58()];
  const rentSizes: number[] = [];
  const connection = new Connection("https://rpc.invalid", {
    fetch: async (_url, options) => {
      const { method, id, params } = JSON.parse(String(options?.body));
      const context = {slot: 88};
      const accounts = state.map(a => ({ ...a, owner: token.toBase58(), data: [a.data.toString("base64"), "base64"] }));
      let result;
      switch (method) {
        case "getGenesisHash": result = mainnet; break;
        case "getLatestBlockhash":
          result = {context, value: {blockhash: terms.blockhash, lastValidBlockHeight: terms.lastValidBlockHeight}}; break;
        case "getMinimumBalanceForRentExemption":
          rentSizes.push(params[0]); result = params[0] === 170 ? terms.ataRent : terms.mintRent; break;
        case "getFeeForMessage":
          assert.equal(params[0], prepared.transaction.serializeMessage().toString("base64"));
          result = {context, value: terms.fee}; break;
        case "simulateTransaction": {
          const unsigned = VersionedTransaction.deserialize(Buffer.from(params[0], "base64"));
          assert.ok(unsigned.signatures.every(bytes => bytes.every(b => b === 0)));
          assert.deepEqual(Buffer.from(unsigned.message.serialize()), prepared.transaction.serializeMessage());
          assert.equal(params[1].sigVerify, false);
          assert.equal(params[1].replaceRecentBlockhash, false);
          assert.deepEqual(params[1].accounts.addresses, addresses);
          result = {context, value: {err: null, logs: [], accounts}}; break;
        }
        case "getMultipleAccounts":
          assert.deepEqual(params[0], addresses);
          assert.equal(params[1].commitment, "finalized");
          result = {context, value: accounts}; break;
        default: throw Error("Unexpected RPC " + method);
      }
      return new Response(JSON.stringify({id, jsonrpc: "2.0", result}));
    }
  });
  const plan = await prepareNativeMint(connection, wallet, tokenInput, seed);
  assert.deepEqual(rentSizes.sort(), [170, state[0].data.length]);
  assert.deepEqual(plan.transaction.serializeMessage(), prepared.transaction.serializeMessage());
  await simulateNativeMint(connection, plan);
  await verifyNativeMint(connection, plan);
});

test("reject wrong chain, changed messages, simulation errors and missing post-state", async () => {
  const plan = await build();
  const wrong = {getGenesisHash: async () => "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"} as Connection;
  await assert.rejects(prepareNativeMint(wrong, wallet, tokenInput, seed), /mainnet/);
  await assert.rejects(simulateNativeMint(wrong, plan), /mainnet/);
  await assert.rejects(verifyNativeMint(wrong, plan), /mainnet/);
  const mock = (err: unknown) => ({
    getGenesisHash: async () => mainnet, simulateTransaction: async () => ({value:{err}}),
  } as unknown as Connection);
  await assert.rejects(simulateNativeMint(mock("AccountNotFound"), plan), /AccountNotFound/);
  await assert.rejects(simulateNativeMint(mock(null), plan), /did not return/);
  plan.transaction.instructions.pop();
  await assert.rejects(simulateNativeMint(mock(null), plan), /changed/);
});

test("reject mutable, frozen, redirected, missing or mismatched mint and creator account state", async () => {
  const plan = await build();
  let rows: (AccountInfo<Buffer> | null)[] = simulatedState(plan);
  const connection = {getGenesisHash: async () => mainnet, getMultipleAccountsInfo: async () => rows} as unknown as Connection;
  await verifyNativeMint(connection, plan);
  for (const [index, offsets] of [[0, [0, 36, 44, 45, 46, 170, 202, 238, 270, 306]], [1, [0, 32, 64, 72, 108, 129, 166]]] as const) {
    for (const offset of offsets) {
      rows = simulatedState(plan);
      rows[index]!.data[offset] ^= 1;
      await assert.rejects(verifyNativeMint(connection, plan), "account " + index + " byte " + offset);
    }
  }
  rows = simulatedState(plan);
  rows[0]!.owner = wallet;
  await assert.rejects(verifyNativeMint(connection, plan), /owner/);
  rows[0] = null;
  await assert.rejects(verifyNativeMint(connection, plan), /Missing/);
});
