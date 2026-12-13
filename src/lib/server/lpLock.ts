import { createHash } from "node:crypto";
import { PublicKey, type AccountInfo, type Connection } from "@solana/web3.js";
import {
  ACCOUNT_SIZE,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  unpackAccount,
  unpackMint,
} from "@solana/spl-token";
import { validAddress } from "../solanaAddress";

// Raydium SDK program IDs, locked_liquidity PDA and shared LP token account:
// https://github.com/raydium-io/raydium-sdk-V2/blob/master/src/common/programId.ts
// https://github.com/raydium-io/raydium-sdk-V2/tree/master/src/raydium/cpmm
const CPMM = new PublicKey("CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C");
const LOCK = new PublicKey("LockrWmn6K5twhz3y9w1dQERbmgSaRkfnTeTKbpofwE");
const CUSTODY = new PublicKey("3f7GcQFG397GAaEnv51zR6tsTVihYRydnydDD1cXekxH");
const [poolAuthority, bump] = PublicKey.findProgramAddressSync(
  [Buffer.from("vault_and_lp_mint_auth_seed")],
  CPMM,
);
const lockFor = (key: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("locked_liquidity"), key.toBuffer()], LOCK)[0];
const lpFor = (pool: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("pool_lp_mint"), pool.toBuffer()], CPMM)[0];

type Account = AccountInfo<Buffer> | null;
type Query = { type: "pool" | "key" | "lock"; address: PublicKey };
export class LockError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 422 = 422,
  ) {
    super(message);
  }
}

export function lockQuery(params: URLSearchParams): Query {
  const entries = Array.from(params);
  const [type, id] = entries[0] ?? [];
  if (entries.length !== 1 || (type !== "pool" && type !== "key" && type !== "lock") || !validAddress(id))
    throw new LockError("Provide exactly one Solana address using pool, lock or key.", 400);
  return { type, address: new PublicKey(id) };
}

function state(account: Account, owner: PublicKey, name: string, size: number) {
  const discriminator = createHash("sha256")
    .update("account:" + name)
    .digest()
    .subarray(0, 8);
  if (
    !account ||
    account.executable ||
    !account.owner.equals(owner) ||
    account.data.length !== size ||
    !account.data.subarray(0, 8).equals(discriminator)
  )
    throw new LockError(
      owner.equals(LOCK)
        ? "No supported Raydium CPMM lock record at this address."
        : "This address is not a supported Raydium CPMM pool.",
    );
  return account.data;
}

const keyAt = (data: Buffer, at: number) => new PublicKey(data.subarray(at, at + 32));

// Mainnet Anchor IDL HzLkUWn57cdtyQNQLJpyu2EPF8qQAiGt4iuiEo1XnEFK,
// owned by LockrWmn…ofwE. LockedCpLiquidityState is distinct from a CLMM NFT.
function position(address: PublicKey, account: Account) {
  const data = state(account, LOCK, "LockedCpLiquidityState", 256);
  const key = keyAt(data, 96);
  if (!lockFor(key).equals(address)) throw new LockError("The fee key does not derive this lock address.");
  return {
    address,
    pool: keyAt(data, 64),
    key,
    owner: keyAt(data, 128),
    lp: keyAt(data, 160),
    amount: data.readBigUInt64LE(8),
    claimed: data.readBigUInt64LE(16),
    unclaimed: data.readBigUInt64LE(24),
  };
}

function mintAt(address: PublicKey, account: Account) {
  if (
    !account ||
    account.executable ||
    !account.owner.equals(TOKEN_PROGRAM_ID) ||
    account.data.length !== MINT_SIZE ||
    account.data[45] !== 1
  )
    throw new LockError("An expected SPL mint could not be verified.");
  return unpackMint(address, account);
}

// PoolState and the LP mint constraints:
// https://github.com/raydium-io/raydium-cp-swap/tree/master/programs/cp-swap/src
// Raydium allows a random signer for a pool address, but its LP mint is always a PDA.
export async function readLock(
  connection: Pick<Connection, "getAccountInfoAndContext" | "getMultipleAccountsInfoAndContext">,
  query: Query,
) {
  const lock = query.type === "pool" ? null : query.type === "key" ? lockFor(query.address) : query.address;
  // Discovery only. Re-read the record in the same finalized snapshot as every balance.
  const found = lock ? await connection.getAccountInfoAndContext(lock, "finalized") : null;
  const initial = lock && found ? position(lock, found.value) : null;
  const pool = initial?.pool ?? query.address;
  const lp = lpFor(pool);
  const vault = getAssociatedTokenAddressSync(lp, CUSTODY, true);
  const addresses = [pool, lp, vault];
  if (initial) addresses.push(initial.address, initial.key);
  const { context, value } = await connection.getMultipleAccountsInfoAndContext(addresses, {
    commitment: "finalized",
    minContextSlot: found?.context.slot,
  });
  if (
    value.length !== addresses.length ||
    !Number.isSafeInteger(context.slot) ||
    context.slot < (found?.context.slot ?? 0)
  )
    throw new Error("Incomplete account snapshot.");
  const [poolInfo, mintInfo, custody, lockInfo, keyInfo] = value;
  const data = state(poolInfo, CPMM, "PoolState", 637);
  const mintA = keyAt(data, 168),
    mintB = keyAt(data, 200);
  const mint = mintAt(lp, mintInfo);
  if (
    !keyAt(data, 136).equals(lp) ||
    data[328] !== bump ||
    data[330] !== 9 ||
    mint.decimals !== 9 ||
    !mint.mintAuthority?.equals(poolAuthority) ||
    mint.freezeAuthority ||
    mint.supply > data.readBigUInt64LE(333) ||
    Buffer.compare(mintA.toBuffer(), mintB.toBuffer()) >= 0
  )
    throw new LockError("The pool, LP mint and Raydium authority do not match.");

  let amount = 0n;
  if (custody) {
    if (
      custody.executable ||
      !custody.owner.equals(TOKEN_PROGRAM_ID) ||
      custody.data.length !== ACCOUNT_SIZE ||
      custody.data[108] !== 1
    )
      throw new LockError("The expected LP custody account is not an active SPL token account.");
    const account = unpackAccount(vault, custody);
    if (
      !account.mint.equals(lp) ||
      !account.owner.equals(CUSTODY) ||
      account.delegate ||
      account.closeAuthority ||
      account.isNative ||
      account.amount > mint.supply
    )
      throw new LockError("The custody account could not be reconciled with this LP mint.");
    amount = account.amount;
  }

  const record = lock ? position(lock, lockInfo) : null;
  let keySupply: string | null = null;
  if (record) {
    if (
      !initial ||
      !record.key.equals(initial.key) ||
      (query.type === "key" && !record.key.equals(query.address)) ||
      !record.pool.equals(pool) ||
      !record.lp.equals(lp) ||
      !custody ||
      record.amount === 0n ||
      record.amount > amount
    )
      throw new LockError("The lock record, pool, LP mint and vault balance do not agree.");
    const feeMint = mintAt(record.key, keyInfo);
    if (feeMint.decimals !== 0 || feeMint.supply > 1n || feeMint.mintAuthority)
      throw new LockError("The fee key is not a fixed-supply NFT mint.");
    keySupply = feeMint.supply.toString();
  }
  return {
    network: "mainnet-beta",
    slot: context.slot,
    asOf: new Date().toISOString(),
    program: LOCK.toBase58(),
    cpmmProgram: CPMM.toBase58(),
    pool: pool.toBase58(),
    mintA: mintA.toBase58(),
    mintB: mintB.toBase58(),
    lpMint: lp.toBase58(),
    decimals: mint.decimals,
    vault: vault.toBase58(),
    authority: CUSTODY.toBase58(),
    vaultExists: !!custody,
    vaultAmountRaw: amount.toString(),
    lpSupplyRaw: mint.supply.toString(),
    // Truncate to avoid rounding a partial balance up to 100%. Denominator is actual SPL supply.
    sharePct: mint.supply === 0n ? null : Number((amount * 100_000_000n) / mint.supply) / 1_000_000,
    lock: record?.address.toBase58() ?? null,
    key: record?.key.toBase58() ?? null,
    keySupply,
    lockedOwner: record?.owner.toBase58() ?? null,
    lockedAmountRaw: record?.amount.toString() ?? null,
    claimedLpRaw: record?.claimed.toString() ?? null,
    unclaimedLpRaw: record?.unclaimed.toString() ?? null,
    limitation: record
      ? "The lock record and shared vault were checked at one finalized slot. The vault share covers all deposits to this shared vault. The original locker may differ from the fee key holder. Recorded fees may be stale. This does not verify token safety."
      : "The shared vault balance alone cannot prove a lock. Anyone can transfer LP tokens into it. Check a lock address or fee key to verify a position. Other forms of liquidity custody are outside this check.",
  };
}
