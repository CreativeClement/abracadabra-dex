import bs58 from "bs58";
import { verify } from "node:crypto";
import { PublicKey, VersionedTransaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { validAddress } from "../solanaAddress";
import { genesis } from "./mint";

// Leave headroom under the public node’s per-method quota.
const LIMIT = process.env.ABRA_READ_RPC ? 12 : 8;
const SPL = TOKEN_PROGRAM_ID.toBase58(),
  EXT = TOKEN_2022_PROGRAM_ID.toBase58();
const SPKI = Buffer.from("302a300506032b6570032100", "hex");
const METADATA = Buffer.from([210, 225, 30, 162, 88, 184, 77, 141]);

export type Creation = {
  mint: string;
  signature: string;
  slot: number;
  blockTime: number | null;
  program: "SPL Token" | "Token-2022";
  name: string | null;
  symbol: string | null;
};
type Activity = {
  signature: string;
  slot: number;
  status: "failed" | "signed" | "mentioned" | "unavailable";
  walletSignature?: string;
};
export type CreatorRecord = {
  wallet: string;
  network: "mainnet-beta";
  asOf: string;
  limit: number;
  scanned: number;
  signed: number;
  failed: number;
  unavailable: number;
  partial: boolean;
  more: boolean;
  creations: Creation[];
  notes: string[];
  transactions: Activity[];
};

type Row = { signature: string; slot: number; err: unknown; confirmationStatus?: string };
type Receipt = {
  slot: number;
  blockTime?: number;
  transaction: [string, string];
  meta: {
    err: unknown;
    loadedAddresses?: { writable: string[]; readonly: string[] };
    innerInstructions?:
      | { instructions: { programIdIndex: number; accounts: number[]; data: string }[] }[]
      | null;
  };
};
export class CreatorError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Base58 signature / inner instruction data, bounded independently of the HTTP payload.
function decode(text: string) {
  if (typeof text !== "string" || text.length > 4096) throw Error("Invalid base58.");
  return Buffer.from(bs58.decode(text));
}

function metadata(data: Buffer) {
  // spl_token_metadata_interface::initialize_account, then three Borsh strings.
  let offset = 8;
  function read() {
    const length = data.readUInt32LE(offset);
    offset += 4;
    if (offset + length > data.length) throw Error("Truncated metadata.");
    const value = data.toString("utf8", offset, offset + length);
    offset += length;
    return value.replace(/[\p{C}]/gu, "").trim();
  }
  try {
    const name = read().slice(0, 64),
      symbol = read().slice(0, 16);
    read(); // Never fetch a URI from a transaction.
    return offset === data.length ? { name: name || null, symbol: symbol || null } : null;
  } catch {
    return null;
  }
}

// A matching wallet name, fee payer or token transfer alone proves no authorship.
// The finalized RPC supplies execution status, CPI records and resolved lookup keys.
// Recheck the actual wallet signature over the original bytes, including v1 messages.
export function inspectCreation(wallet: string, row: Row, receipt: Receipt) {
  if (
    row.err !== null ||
    receipt?.meta?.err !== null ||
    receipt.slot !== row.slot ||
    receipt.transaction?.[1] !== "base64" ||
    receipt.transaction[0].length > 32768
  )
    throw Error("Missing or inconsistent receipt.");
  const wire = Buffer.from(receipt.transaction[0], "base64");
  const tx = VersionedTransaction.deserialize(wire);
  if (row.signature.length > 88 || !decode(row.signature).equals(tx.signatures[0]))
    throw Error("Signature mismatch.");
  const keys = tx.message.staticAccountKeys.map((k) => k.toBase58());
  const n = tx.message.header.numRequiredSignatures;
  const signer = keys.indexOf(wallet);
  if (signer < 0 || signer >= n) return { signed: false, creations: [] };
  // Legacy/v0 use a one-byte count and leading signatures. v1 signatures trail the message.
  if (tx.version !== 1 && wire[0] !== n) throw Error("Noncanonical signature count.");
  const message = tx.version === 1 ? wire.subarray(0, -64 * n) : wire.subarray(1 + 64 * n);
  const key = Buffer.concat([SPKI, tx.message.staticAccountKeys[signer].toBuffer()]);
  if (!verify(null, message, { key, format: "der", type: "spki" }, tx.signatures[signer]))
    throw Error("Invalid signer.");

  const lookups = receipt.meta.loadedAddresses;
  if (tx.message.addressTableLookups.length) {
    if (!lookups) throw Error("Missing lookup table addresses.");
    keys.push(...lookups.writable, ...lookups.readonly);
  }
  const creations = new Map<string, Creation>();
  const details = new Map<string, Pick<Creation, "name" | "symbol">>();
  function visit(program: string, accounts: number[], data: Buffer) {
    if (program !== SPL && program !== EXT) return;
    const mint = keys[accounts[0]];
    if (!validAddress(mint)) return;
    // InitializeMint and InitializeMint2 have identical payloads after the opcode.
    if (
      (data[0] === 0 || data[0] === 20) &&
      data.length >= 35 &&
      new PublicKey(data.subarray(2, 34)).toBase58() === wallet
    ) {
      creations.set(mint, {
        mint,
        signature: row.signature,
        slot: row.slot,
        blockTime: Number.isSafeInteger(receipt.blockTime) ? receipt.blockTime! : null,
        program: program === SPL ? "SPL Token" : "Token-2022",
        name: null,
        symbol: null,
      });
    } else if (
      program === EXT &&
      data.subarray(0, 8).equals(METADATA) &&
      keys[accounts[2]] === mint &&
      keys[accounts[3]] === wallet
    ) {
      const info = metadata(data);
      if (info) details.set(mint, info);
    }
  }
  for (const ix of tx.message.compiledInstructions)
    visit(keys[ix.programIdIndex], ix.accountKeyIndexes, Buffer.from(ix.data));
  for (const group of receipt.meta.innerInstructions ?? []) {
    for (const ix of group.instructions) {
      const pid = keys[ix.programIdIndex];
      if (pid === SPL || pid === EXT) visit(pid, ix.accounts, decode(ix.data));
    }
  }
  // Initializing metadata on an already existing token cannot create a record.
  for (const item of creations.values()) {
    if (item.program === "Token-2022") Object.assign(item, details.get(item.mint));
  }
  return {
    signed: true,
    walletSignature: bs58.encode(tx.signatures[signer]),
    creations: [...creations.values()],
  };
}

const busy = () => new CreatorError(429, "Mainnet history is rate limited. Try again shortly.");
const unavailable = () => new CreatorError(503, "Mainnet history is unavailable right now. Try again later.");
async function rpc<T>(method: string, params: unknown[], deadline: number): Promise<T> {
  if (deadline <= Date.now()) throw unavailable();
  const response = await fetch(process.env.ABRA_READ_RPC || "https://api.mainnet-beta.solana.com", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(Math.max(1, Math.min(3500, deadline - Date.now()))),
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (response.status === 429) throw busy();
  if (!response.ok || Number(response.headers.get("content-length")) > 2_097_152) throw unavailable();
  const body = (await response.json()) as { result: T; error?: { code?: number } };
  if (body.error?.code === 429 || body.error?.code === -32429) throw busy();
  if (body.error || body.result == null) throw unavailable();
  return body.result;
}

export async function readCreatorRecord(wallet: string): Promise<CreatorRecord> {
  if (
    !validAddress(wallet) ||
    wallet === PublicKey.default.toBase58() ||
    !PublicKey.isOnCurve(new PublicKey(wallet))
  )
    throw new CreatorError(400, "Enter a valid Solana signing wallet address.");
  const deadline = Date.now() + 9500;
  if ((await rpc<string>("getGenesisHash", [], deadline)) !== genesis["mainnet-beta"])
    throw new CreatorError(502, "The configured provider could not confirm Solana mainnet.");
  const rows = await rpc<Row[]>(
    "getSignaturesForAddress",
    [wallet, { limit: LIMIT + 1, commitment: "finalized" }],
    deadline,
  );
  if (!Array.isArray(rows) || rows.length > LIMIT + 1) throw unavailable();
  const window = rows.slice(0, LIMIT);
  let failed = 0,
    signed = 0,
    missing = 0,
    i = 0,
    limited = false,
    missingInner = false;
  const found = new Map<string, Creation>();
  const seen = new Set<string>();
  const transactions: Activity[] = [];
  async function worker() {
    while (i < window.length) {
      const row = window[i++];
      if (
        !row ||
        !Number.isSafeInteger(row.slot) ||
        row.slot < 0 ||
        typeof row.signature !== "string" ||
        !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(row.signature) ||
        seen.has(row.signature) ||
        (row.confirmationStatus && row.confirmationStatus !== "finalized") ||
        row.err === undefined
      ) {
        missing++;
        continue;
      }
      seen.add(row.signature);
      const audit: Activity = { signature: row.signature, slot: row.slot, status: "unavailable" };
      transactions.push(audit);
      if (row.err !== null) {
        audit.status = "failed";
        failed++;
        continue;
      }
      if (limited || Date.now() >= deadline) {
        missing++;
        continue;
      }
      try {
        const tx = await rpc<Receipt>(
          "getTransaction",
          [
            row.signature,
            {
              encoding: "base64",
              commitment: "finalized",
              maxSupportedTransactionVersion: 1,
            },
          ],
          deadline,
        );
        const result = inspectCreation(wallet, row, tx);
        audit.status = result.signed ? "signed" : "mentioned";
        if (!result.signed) continue;
        audit.walletSignature = result.walletSignature;
        signed++;
        if (tx.meta.innerInstructions == null) missingInner = true;
        for (const c of result.creations)
          if (!found.has(c.mint) || found.get(c.mint)!.slot < c.slot) found.set(c.mint, c);
      } catch (err) {
        if (err instanceof CreatorError && err.status === 429) limited = true;
        missing++;
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  if (window.length > failed && missing === window.length - failed) throw limited ? busy() : unavailable();
  const more = rows.length > LIMIT;
  const notes = [
    "Only successful finalized transactions signed by this wallet with the wallet as initial SPL mint authority count. Metadata initialization alone does not count.",
    "This sample cannot establish a developer’s identity, trustworthiness, ownership today or complete launch history.",
  ];
  if (more) notes.push("Older address activity exists outside the sample.");
  if (limited) notes.push("The provider rate limited some transaction lookups.");
  if (missing) notes.push(missing + " transaction records could not be checked.");
  if (missingInner) notes.push("Some historical transactions omit inner instructions.");
  return {
    wallet,
    network: "mainnet-beta",
    asOf: new Date().toISOString(),
    limit: LIMIT,
    scanned: window.length,
    signed,
    failed,
    unavailable: missing,
    partial: more || missing > 0 || missingInner,
    more,
    creations: [...found.values()].sort((a, b) => b.slot - a.slot || a.mint.localeCompare(b.mint)),
    notes,
    transactions,
  };
}
