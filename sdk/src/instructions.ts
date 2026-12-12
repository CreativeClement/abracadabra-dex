import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import {
  ABRA_CURVE_CORE_PROGRAM_ID,
  ABRA_FEE_DISTRIBUTOR_PROGRAM_ID,
} from "./constants.js";
import {
  deriveCreatorEscrowPda,
  deriveFeeVaultPda,
  deriveGlobalConfigPda,
  deriveLaunchPoolPda,
} from "./pda.js";

/** Precomputed Anchor SHA-256("global:<name>")[..8] discriminators (100% browser-safe, zero node:crypto). */
export const IX_DISCRIMINATORS = {
  initializeConfig: new Uint8Array([208, 127, 21, 1, 194, 190, 196, 70]),
  setProtocolPause: new Uint8Array([19, 235, 135, 250, 184, 114, 209, 89]),
  initializeLaunch: new Uint8Array([90, 201, 220, 142, 112, 253, 100, 13]),
  swapExactIn: new Uint8Array([104, 104, 131, 86, 161, 189, 180, 216]),
  claimVested: new Uint8Array([208, 190, 166, 114, 203, 225, 140, 208]),
  triggerWindDown: new Uint8Array([56, 100, 67, 160, 152, 89, 13, 192]),
  windDownRefund: new Uint8Array([165, 182, 254, 95, 83, 53, 124, 43]),
  harvestLpFees: new Uint8Array([153, 236, 19, 193, 135, 211, 138, 173]),
  migrateToDex: new Uint8Array([246, 150, 122, 141, 49, 26, 211, 26]),
} as const;

class BorshWriter {
  private chunks: Uint8Array[] = [];

  bytes(arr: Uint8Array) {
    this.chunks.push(arr);
  }
  u8(v: number) {
    this.chunks.push(new Uint8Array([v & 0xff]));
  }
  u16(v: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v, true);
    this.chunks.push(b);
  }
  u32(v: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v, true);
    this.chunks.push(b);
  }
  u64(v: bigint) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigUint64(0, v, true);
    this.chunks.push(b);
  }
  pubkey(pk: PublicKey) {
    this.chunks.push(pk.toBytes());
  }
  string(s: string) {
    const encoded = new TextEncoder().encode(s);
    this.u32(encoded.length);
    this.chunks.push(encoded);
  }
  toBuffer(): Buffer {
    const total = this.chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return Buffer.from(out);
  }
}

export interface InitializeConfigParams {
  authority: PublicKey;
  treasury: PublicKey;
  abraMint: PublicKey;
  migrationRouterProgram: PublicKey;
  allowedQuoteMints: [PublicKey, PublicKey, PublicKey, PublicKey];
  allowedQuoteCount: number;
  defaultProtocolFeeBps: number;
  abraBaseDiscountBps: number;
  abraDiscountThreshold: bigint;
  migrationBountyLamports: bigint;
  minSafeLaunchBondLamports: bigint;
  maxActivePools: number;
  programId?: PublicKey;
}

export function buildInitializeConfigIx(params: InitializeConfigParams): TransactionInstruction {
  const programId = params.programId ?? ABRA_CURVE_CORE_PROGRAM_ID;
  const [globalConfig] = deriveGlobalConfigPda(programId);

  const w = new BorshWriter();
  w.bytes(IX_DISCRIMINATORS.initializeConfig);
  w.pubkey(params.treasury);
  w.pubkey(params.abraMint);
  w.pubkey(params.migrationRouterProgram);
  for (let i = 0; i < 4; i++) {
    w.pubkey(params.allowedQuoteMints[i]);
  }
  w.u8(params.allowedQuoteCount);
  w.u16(params.defaultProtocolFeeBps);
  w.u16(params.abraBaseDiscountBps);
  w.u64(params.abraDiscountThreshold);
  w.u64(params.migrationBountyLamports);
  w.u64(params.minSafeLaunchBondLamports);
  w.u32(params.maxActivePools);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.authority, isSigner: true, isWritable: true },
      { pubkey: globalConfig, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: w.toBuffer(),
  });
}

export interface InitializeLaunchParams {
  creator: PublicKey;
  baseMint: PublicKey;
  quoteMint: PublicKey;
  treasury: PublicKey;
  quoteTokenProgram?: PublicKey;
  name: string;
  symbol: string;
  uri: string;
  launchMode: number;
  targetDex: number;
  curveType: number;
  totalSupply: bigint;
  curveAllocationTokens: bigint;
  virtualBaseReserves: bigint;
  virtualQuoteReserves: bigint;
  graduationQuoteThreshold: bigint;
  segmentPriceQ64: bigint[];
  segmentSupplyCap: bigint[];
  activeSegments?: number;
  deadlineDurationSlots: bigint;
  decayDurationSlots: bigint;
  sniperStartBps: number;
  baseFeeBps: number;
  creatorFeeShareBps: number;
  referralShareBps: number;
  antiBundleWindowSlots: bigint;
  maxTokensPerSlot: bigint;
  maxTokensPerTx: bigint;
  creatorCliffSlots: bigint;
  creatorVestingDurationSlots: bigint;
  bondLamports: bigint;
  creatorInitialQuoteIn: bigint;
  programId?: PublicKey;
}

export function buildInitializeLaunchIx(params: InitializeLaunchParams): TransactionInstruction {
  const programId = params.programId ?? ABRA_CURVE_CORE_PROGRAM_ID;
  const quoteTokenProgram = params.quoteTokenProgram ?? TOKEN_PROGRAM_ID;
  const [globalConfig] = deriveGlobalConfigPda(programId);
  const [pool] = deriveLaunchPoolPda(params.baseMint, programId);
  const [creatorEscrow] = deriveCreatorEscrowPda(pool, programId);

  const baseVault = getAssociatedTokenAddressSync(
    params.baseMint,
    pool,
    true,
    TOKEN_2022_PROGRAM_ID
  );
  const escrowTokenVault = getAssociatedTokenAddressSync(
    params.baseMint,
    creatorEscrow,
    true,
    TOKEN_2022_PROGRAM_ID
  );
  const quoteVault = getAssociatedTokenAddressSync(
    params.quoteMint,
    pool,
    true,
    quoteTokenProgram
  );
  const creatorQuoteAta = getAssociatedTokenAddressSync(
    params.quoteMint,
    params.creator,
    false,
    quoteTokenProgram
  );
  const treasuryQuoteAta = getAssociatedTokenAddressSync(
    params.quoteMint,
    params.treasury,
    true,
    quoteTokenProgram
  );

  const mask64 = (1n << 64n) - 1n;
  const w = new BorshWriter();
  w.bytes(IX_DISCRIMINATORS.initializeLaunch);
  w.string(params.name);
  w.string(params.symbol);
  w.string(params.uri);
  w.u8(params.launchMode);
  w.u8(params.targetDex);
  w.u8(params.curveType);
  w.u64(params.totalSupply);
  w.u64(params.curveAllocationTokens);
  w.u64(params.virtualBaseReserves);
  w.u64(params.virtualQuoteReserves);
  w.u64(params.graduationQuoteThreshold);
  // Split [u64; 8] lo and [u64; 8] hi limbs matching Anchor 1.2.2 zero-copy LaunchPool layout!
  for (let i = 0; i < 8; i++) {
    const p = params.segmentPriceQ64[i] ?? 0n;
    w.u64(p & mask64);
  }
  for (let i = 0; i < 8; i++) {
    const p = params.segmentPriceQ64[i] ?? 0n;
    w.u64(p >> 64n);
  }
  for (let i = 0; i < 8; i++) {
    w.u64(params.segmentSupplyCap[i] ?? 0n);
  }
  w.u8(params.activeSegments ?? 4);
  w.u64(params.deadlineDurationSlots);
  w.u64(params.decayDurationSlots);
  w.u16(params.sniperStartBps);
  w.u16(params.baseFeeBps);
  w.u16(params.creatorFeeShareBps);
  w.u16(params.referralShareBps);
  w.u64(params.antiBundleWindowSlots);
  w.u64(params.maxTokensPerSlot);
  w.u64(params.maxTokensPerTx);
  w.u64(params.creatorCliffSlots);
  w.u64(params.creatorVestingDurationSlots);
  w.u64(params.bondLamports);
  w.u64(params.creatorInitialQuoteIn);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.creator, isSigner: true, isWritable: true },
      { pubkey: globalConfig, isSigner: false, isWritable: true },
      { pubkey: params.baseMint, isSigner: true, isWritable: true },
      { pubkey: params.quoteMint, isSigner: false, isWritable: false },
      { pubkey: pool, isSigner: false, isWritable: true },
      { pubkey: creatorEscrow, isSigner: false, isWritable: true },
      { pubkey: baseVault, isSigner: false, isWritable: true },
      { pubkey: escrowTokenVault, isSigner: false, isWritable: true },
      { pubkey: quoteVault, isSigner: false, isWritable: true },
      { pubkey: creatorQuoteAta, isSigner: false, isWritable: true },
      { pubkey: treasuryQuoteAta, isSigner: false, isWritable: true },
      { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: quoteTokenProgram, isSigner: false, isWritable: false },
      { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: w.toBuffer(),
  });
}

export interface SwapExactInParams {
  trader: PublicKey;
  baseMint: PublicKey;
  quoteMint: PublicKey;
  baseVault: PublicKey;
  quoteVault: PublicKey;
  traderBaseAta: PublicKey;
  traderQuoteAta: PublicKey;
  treasuryQuoteAta: PublicKey;
  baseTokenProgram: PublicKey;
  quoteTokenProgram: PublicKey;
  isBuy: boolean;
  amountIn: bigint;
  minAmountOut: bigint;
  referrerQuoteAta?: PublicKey;
  traderAbraAta?: PublicKey;
  programId?: PublicKey;
}

export function buildSwapExactInIx(params: SwapExactInParams): TransactionInstruction {
  const programId = params.programId ?? ABRA_CURVE_CORE_PROGRAM_ID;
  const [globalConfig] = deriveGlobalConfigPda(programId);
  const [pool] = deriveLaunchPoolPda(params.baseMint, programId);

  const w = new BorshWriter();
  w.bytes(IX_DISCRIMINATORS.swapExactIn);
  w.u8(params.isBuy ? 1 : 0);
  w.u64(params.amountIn);
  w.u64(params.minAmountOut);

  const keys = [
    { pubkey: params.trader, isSigner: true, isWritable: true },
    { pubkey: globalConfig, isSigner: false, isWritable: false },
    { pubkey: pool, isSigner: false, isWritable: true },
    { pubkey: params.baseMint, isSigner: false, isWritable: false },
    { pubkey: params.quoteMint, isSigner: false, isWritable: false },
    { pubkey: params.baseVault, isSigner: false, isWritable: true },
    { pubkey: params.quoteVault, isSigner: false, isWritable: true },
    { pubkey: params.traderBaseAta, isSigner: false, isWritable: true },
    { pubkey: params.traderQuoteAta, isSigner: false, isWritable: true },
    { pubkey: params.treasuryQuoteAta, isSigner: false, isWritable: true },
    { pubkey: params.baseTokenProgram, isSigner: false, isWritable: false },
    { pubkey: params.quoteTokenProgram, isSigner: false, isWritable: false },
  ];

  if (params.referrerQuoteAta) {
    keys.push({ pubkey: params.referrerQuoteAta, isSigner: false, isWritable: true });
  }
  if (params.traderAbraAta) {
    keys.push({ pubkey: params.traderAbraAta, isSigner: false, isWritable: false });
  }

  return new TransactionInstruction({
    programId,
    keys,
    data: w.toBuffer(),
  });
}

export function buildClaimVestedIx(params: {
  creator: PublicKey;
  baseMint: PublicKey;
  escrowTokenVault: PublicKey;
  creatorBaseAta: PublicKey;
  baseTokenProgram: PublicKey;
  programId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? ABRA_CURVE_CORE_PROGRAM_ID;
  const [pool] = deriveLaunchPoolPda(params.baseMint, programId);
  const [creatorEscrow] = deriveCreatorEscrowPda(pool, programId);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.creator, isSigner: true, isWritable: true },
      { pubkey: pool, isSigner: false, isWritable: false },
      { pubkey: creatorEscrow, isSigner: false, isWritable: true },
      { pubkey: params.baseMint, isSigner: false, isWritable: false },
      { pubkey: params.escrowTokenVault, isSigner: false, isWritable: true },
      { pubkey: params.creatorBaseAta, isSigner: false, isWritable: true },
      { pubkey: params.baseTokenProgram, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(IX_DISCRIMINATORS.claimVested),
  });
}

export function buildHarvestLpFeesIx(params: {
  caller: PublicKey;
  launchPool: PublicKey;
  rewardMint: PublicKey;
  feeCollectionVault: PublicKey;
  feeKeyHolderNftAta: PublicKey;
  feeKeyHolderRewardAta: PublicKey;
  referrerOrHoldersRewardAta: PublicKey;
  treasuryRewardAta: PublicKey;
  rewardTokenProgram: PublicKey;
  programId?: PublicKey;
  coreProgramId?: PublicKey;
}): TransactionInstruction {
  const programId = params.programId ?? ABRA_FEE_DISTRIBUTOR_PROGRAM_ID;
  const [feeVault] = deriveFeeVaultPda(params.launchPool, programId);
  const [creatorEscrow] = deriveCreatorEscrowPda(params.launchPool, params.coreProgramId);

  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: params.caller, isSigner: true, isWritable: false },
      { pubkey: feeVault, isSigner: false, isWritable: true },
      { pubkey: creatorEscrow, isSigner: false, isWritable: false },
      { pubkey: params.rewardMint, isSigner: false, isWritable: false },
      { pubkey: params.feeCollectionVault, isSigner: false, isWritable: true },
      { pubkey: params.feeKeyHolderNftAta, isSigner: false, isWritable: false },
      { pubkey: params.feeKeyHolderRewardAta, isSigner: false, isWritable: true },
      { pubkey: params.referrerOrHoldersRewardAta, isSigner: false, isWritable: true },
      { pubkey: params.treasuryRewardAta, isSigner: false, isWritable: true },
      { pubkey: params.rewardTokenProgram, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(IX_DISCRIMINATORS.harvestLpFees),
  });
}
