export enum LaunchMode {
  SafeLaunch = 0,
  Unverified = 1,
}

export enum TargetDex {
  MeteoraDammV2 = 0,
  RaydiumCpmm = 1,
}

export enum CurveType {
  VirtualXYK = 0,
  PiecewiseLinear = 1,
}

export enum PoolStatus {
  Active = 0,
  ReadyToGraduate = 1,
  Graduated = 2,
  WindDown = 3,
}

export interface LaunchPoolState {
  totalSupply: bigint;
  virtualBaseReserves: bigint;
  virtualQuoteReserves: bigint;
  realBaseReserves: bigint;
  realQuoteReserves: bigint;
  graduationQuoteThreshold: bigint;
  launchSlot: bigint;
  decayDurationSlots: bigint;
  sniperStartBps: number;
  baseFeeBps: number;
  creatorFeeShareBps: number;
  referralShareBps: number;
  maxTokensPerTx: bigint;
  maxTokensPerSlot: bigint;
}

export interface SwapQuote {
  amountIn: bigint;
  amountOut: bigint;
  totalFee: bigint;
  sniperTaxToPool: bigint;
  protocolFee: bigint;
  creatorFee: bigint;
  activeFeeBps: number;
  priceImpactBps: number;
  exceedsTxCap: boolean;
  reachesGraduation: boolean;
}

export interface ExecutionOptions {
  useJitoBundle: boolean;
  useSwqosDualSubmit: boolean;
  jitoTipLamports: number;
  priorityFeeMicroLamports: number;
  computeUnitLimit?: number;
  jitoEndpoint?: string;
}
