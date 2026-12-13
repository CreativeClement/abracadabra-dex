import {
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  type AccountInfo,
  type Connection,
  type SimulatedTransactionAccountInfo,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  AuthorityType,
  ExtensionType,
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createInitializeMetadataPointerInstruction,
  createInitializeMint2Instruction,
  createMintToCheckedInstruction,
  createSetAuthorityInstruction,
  getAccountLen,
  getAssociatedTokenAddressSync,
  getExtensionData,
  getMetadataPointerState,
  getMintLen,
  unpackAccount,
  unpackMint,
} from "@solana/spl-token";
import { createInitializeInstruction, createUpdateAuthorityInstruction, pack } from "@solana/spl-token-metadata";
import { isAddress, linkError } from "./profile";

const MAINNET = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const TOKEN = TOKEN_2022_PROGRAM_ID;
const INITIAL_SPACE = getMintLen([ExtensionType.MetadataPointer]);
const ATA_SPACE = getAccountLen([ExtensionType.ImmutableOwner]);
const U64_MAX = (1n << 64n) - 1n;

export type NativeMintInput = {
  name: string;
  symbol: string;
  supply: string;
  decimals: number;
  uri?: string;
};
type ValidInput = Required<NativeMintInput> & { amount: bigint };
export type NativeMintTerms = {
  blockhash: string;
  lastValidBlockHeight: number;
  mintRent: number;
  ataRent: number;
  fee: number;
};
export type NativeMintPlan = NativeMintTerms & {
  transaction: Transaction;
  mint: PublicKey;
  ata: PublicKey;
  creator: PublicKey;
  input: ValidInput;
  seed: string;
  totalLamports: number;
};

function field(text: string, label: string, maxBytes: number) {
  if (typeof text !== "string" || text.length > 512 || /[\p{C}\p{Zl}\p{Zp}]/u.test(text)) {
    throw Error("Invalid " + label + ".");
  }
  const cleaned = text.trim();
  if (new TextEncoder().encode(cleaned).length > maxBytes) {
    throw Error(label + " exceeds " + maxBytes + " UTF-8 bytes.");
  }
  return cleaned;
}

export function validateNativeMint(input: NativeMintInput): ValidInput {
  if (!input || typeof input !== "object") throw Error("Missing token details.");
  const name = field(input.name, "Token name", 32);
  const symbol = field(input.symbol, "Ticker", 10);
  const uri = field(input.uri === undefined ? "" : input.uri, "Metadata URL", 200);
  if (!name) throw Error("Enter a token name.");
  if (!/^[a-zA-Z0-9]{1,10}$/.test(symbol)) throw Error("Use 1–10 letters or numbers for the ticker.");
  if (uri && linkError("website", uri)) throw Error("Use a public HTTPS metadata URL without credentials.");
  const { decimals, supply } = input;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 9) throw Error("Use 0–9 decimals.");
  if (typeof supply !== "string" || supply.length > 30 || !/^(0|[1-9]\d*)(\.\d+)?$/.test(supply)) {
    throw Error("Enter the supply as plain digits with an optional decimal point.");
  }
  const [whole, fraction = ""] = supply.split(".");
  if (fraction.length > decimals) throw Error("Supply has more fractional digits than the selected decimals.");
  const amount = BigInt(whole + fraction.padEnd(decimals, "0"));
  if (!amount || amount > U64_MAX) throw Error("Supply must be positive and fit in a 64-bit token amount.");
  return { name, symbol: symbol.toUpperCase(), uri, supply, decimals, amount };
}

async function checkNetwork(connection: Connection) {
  if ((await connection.getGenesisHash()) !== MAINNET) throw Error("Token creation requires Solana mainnet-beta.");
}

function metadataBytes(input: ValidInput, mint: PublicKey) {
  const { name, symbol, uri } = input;
  // Omitting updateAuthority encodes the final immutable, zero-authority state.
  return pack({ name, symbol, uri, mint, additionalMetadata: [] });
}

function finalMintSpace(input: ValidInput) {
  // Include both TLV headers and the Token-2022 multisig-size padding rule.
  return getMintLen([ExtensionType.MetadataPointer], {
    [ExtensionType.TokenMetadata]: metadataBytes(input, PublicKey.default).length,
  });
}

function checkLamports(value: number | null, cap: number, label: string): asserts value is number {
  if (value === null || !Number.isSafeInteger(value) || value <= 0 || value > cap) {
    throw Error("Invalid or excessive " + label + ". Refresh the network estimate.");
  }
}

async function compose(
  creator: PublicKey,
  input: ValidInput,
  seed: string,
  terms: Omit<NativeMintTerms, "fee">,
) {
  if (TOKEN.toBase58() !== "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" ||
      ASSOCIATED_TOKEN_PROGRAM_ID.toBase58() !== "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL") {
    throw Error("Unexpected Solana token program.");
  }
  if (creator.equals(PublicKey.default) || !PublicKey.isOnCurve(creator.toBytes())) {
    throw Error("Use an on-curve creator wallet.");
  }
  if (typeof seed !== "string" || !/^[0-9a-f]{32}$/.test(seed)) throw Error("Invalid mint seed.");
  const { blockhash, lastValidBlockHeight, mintRent, ataRent } = terms;
  if (!isAddress(blockhash) || blockhash === PublicKey.default.toBase58() ||
      !Number.isSafeInteger(lastValidBlockHeight) || lastValidBlockHeight <= 0) {
    throw Error("Invalid recent blockhash or expiry.");
  }
  checkLamports(mintRent, 10_000_000, "mint rent");
  checkLamports(ataRent, 5_000_000, "token account rent");

  // A public random seed and the creator's signature authorize account creation.
  // No mint private key or additional signer is required.
  const mint = await PublicKey.createWithSeed(creator, seed, TOKEN);
  const ata = getAssociatedTokenAddressSync(mint, creator, false, TOKEN);
  const transaction = new Transaction({ feePayer: creator, blockhash, lastValidBlockHeight });
  const { name, symbol, uri, decimals, amount } = input;
  transaction.add(
    // Pre-fund final rent but allocate only fixed-size extensions. The metadata
    // instruction expands the initialized mint to include its variable-length TLV.
    SystemProgram.createAccountWithSeed({
      fromPubkey: creator, basePubkey: creator, newAccountPubkey: mint, seed,
      lamports: mintRent, space: INITIAL_SPACE, programId: TOKEN,
    }),
    createInitializeMetadataPointerInstruction(mint, null, mint, TOKEN),
    createInitializeMint2Instruction(mint, decimals, creator, null, TOKEN),
    createInitializeInstruction({
      programId: TOKEN, mint, metadata: mint, mintAuthority: creator, updateAuthority: creator, name, symbol, uri,
    }),
    createUpdateAuthorityInstruction({ programId: TOKEN, metadata: mint, oldAuthority: creator, newAuthority: null }),
    createAssociatedTokenAccountInstruction(creator, ata, creator, mint, TOKEN),
    createMintToCheckedInstruction(mint, ata, creator, amount, decimals, [], TOKEN),
    createSetAuthorityInstruction(mint, creator, AuthorityType.MintTokens, null, [], TOKEN),
  );
  return { creator, input, seed, blockhash, lastValidBlockHeight, mintRent, ataRent, mint, ata, transaction };
}

function withFee(plan: Awaited<ReturnType<typeof compose>>, fee: number | null): NativeMintPlan {
  checkLamports(fee, 100_000, "network fee");
  return { ...plan, fee, totalLamports: plan.mintRent + plan.ataRent + fee };
}

/** Reconstruct the exact same unsigned message locally from public inputs only. */
export async function buildNativeMint(
  creator: PublicKey, input: NativeMintInput, seed: string, terms: NativeMintTerms,
): Promise<NativeMintPlan> {
  return withFee(await compose(creator, validateNativeMint(input), seed, terms), terms.fee);
}

function randomSeed() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** Fetch read-only network terms. Never requests a signature or broadcasts. */
export async function prepareNativeMint(
  connection: Connection, creator: PublicKey, input: NativeMintInput, seed = randomSeed(),
): Promise<NativeMintPlan> {
  const details = validateNativeMint(input);
  await checkNetwork(connection);
  const [mintRent, ataRent, block] = await Promise.all([
    connection.getMinimumBalanceForRentExemption(finalMintSpace(details), "confirmed"),
    connection.getMinimumBalanceForRentExemption(ATA_SPACE, "confirmed"),
    connection.getLatestBlockhash("confirmed"),
  ]);
  const plan = await compose(creator, details, seed, { ...block, mintRent, ataRent });
  const { value } = await connection.getFeeForMessage(plan.transaction.compileMessage(), "confirmed");
  return withFee(plan, value);
}

type Account = AccountInfo<Buffer> | null;

function checkAccounts(plan: NativeMintPlan, accounts: Account[]) {
  const [mintAccount, tokenAccount] = accounts;
  if (!mintAccount || !tokenAccount) throw Error("Missing mint or creator token account.");
  if (mintAccount.executable || tokenAccount.executable || mintAccount.data.length !== finalMintSpace(plan.input) ||
      tokenAccount.data.length !== ATA_SPACE || !mintAccount.owner.equals(TOKEN) || !tokenAccount.owner.equals(TOKEN)) {
    throw Error("Unexpected Token-2022 account owner or size.");
  }
  const mint = unpackMint(plan.mint, mintAccount, TOKEN);
  if (!mint.isInitialized || mint.decimals !== plan.input.decimals || mint.supply !== plan.input.amount ||
      mint.freezeAuthority !== null || mint.mintAuthority !== null) {
    throw Error("Mint supply, decimals or authorities do not match the fixed-supply plan.");
  }
  const pointer = getMetadataPointerState(mint);
  const metadata = getExtensionData(ExtensionType.TokenMetadata, mint.tlvData);
  if (!pointer?.metadataAddress?.equals(plan.mint) || pointer.authority !== null ||
      !metadata?.equals(Buffer.from(metadataBytes(plan.input, plan.mint)))) {
    throw Error("The inline token metadata is different or mutable.");
  }
  const ata = unpackAccount(plan.ata, tokenAccount, TOKEN);
  if (!ata.isInitialized || ata.isFrozen || ata.isNative || ata.delegate || ata.closeAuthority ||
      !ata.owner.equals(plan.creator) || !ata.mint.equals(plan.mint) || ata.amount !== plan.input.amount ||
      !getExtensionData(ExtensionType.ImmutableOwner, ata.tlvData)) {
    throw Error("Creator account does not hold the exact planned supply.");
  }
}

async function checkPlan(connection: Connection, plan: NativeMintPlan) {
  await checkNetwork(connection);
  const expected = await buildNativeMint(plan.creator, plan.input, plan.seed, plan);
  if (!expected.mint.equals(plan.mint) || !expected.ata.equals(plan.ata) || expected.input.amount !== plan.input.amount ||
      expected.totalLamports !== plan.totalLamports ||
      !expected.transaction.serializeMessage().equals(plan.transaction.serializeMessage())) {
    throw Error("Mint plan changed since preparation.");
  }
  return expected;
}

function simulationAccount(value: SimulatedTransactionAccountInfo | null): Account {
  if (!value) return null;
  if (value.data[1] !== "base64" || value.data[0].length > 1024) throw Error("Invalid simulation account data.");
  return { ...value, owner: new PublicKey(value.owner), data: Buffer.from(value.data[0], "base64") };
}

/** Simulate the exact legacy message without a signature. Require both post-state accounts. */
export async function simulateNativeMint(connection: Connection, plan: NativeMintPlan): Promise<void> {
  const expected = await checkPlan(connection, plan);
  const unsigned = new VersionedTransaction(expected.transaction.compileMessage());
  const { value } = await connection.simulateTransaction(unsigned, {
    commitment: "confirmed", sigVerify: false, replaceRecentBlockhash: false,
    accounts: { encoding: "base64", addresses: [expected.mint.toBase58(), expected.ata.toBase58()] },
  });
  if (value.err !== null) throw Error("Mint simulation failed: " + JSON.stringify(value.err).slice(0, 180));
  if (!value.accounts) throw Error("RPC did not return simulated mint and token accounts.");
  checkAccounts(expected, value.accounts.map(simulationAccount));
}

/** Check both accounts at one bank slot after the wallet's transaction confirms. */
export async function verifyNativeMint(
  connection: Connection, plan: NativeMintPlan, commitment: "confirmed" | "finalized" = "finalized",
): Promise<void> {
  const expected = await checkPlan(connection, plan);
  checkAccounts(expected, await connection.getMultipleAccountsInfo([expected.mint, expected.ata], commitment));
}
