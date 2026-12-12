export interface SybilClusterNode {
  id: string;
  label: string;
  wallets: number;
  supplyPct: number;
  risk: "clean" | "watch" | "flagged";
  x: number;
  y: number;
  r: number;
}

export interface TokenPoolSummary {
  id: string;
  dataOrigin: "sample" | "verified-onchain";
  poolAddress: string;
  baseMint: string;
  name: string;
  symbol: string;
  tagline: string;
  launchMode: "SafeLaunch" | "Unverified";
  curveType: "VirtualXYK" | "Piecewise";
  targetDex: "Meteora DAMM v2" | "Raydium CPMM";
  priceSol: number;
  marketCapUsd: number;
  volume24hSol: number;
  realQuoteSol: number;
  graduationTargetSol: number;
  graduationPct: number;
  heatingUp: boolean;
  graduated: boolean;
  currentBuyFeeBps: number;
  decaySlotsRemaining: number;
  creatorEscrowPct: number;
  creatorCliffHours: number;
  creatorBondSol: number;
  feeKeyMinted: boolean;
  clusteredSupplyPct: number;
  sybilNodes: SybilClusterNode[];
}

export interface LiveTradeTick {
  id: string;
  slot: number;
  trader: string;
  isBuy: boolean;
  solAmount: number;
  tokenAmount: number;
  priceSol: number;
  source: "ShredProxy" | "Yellowstone";
  ts: string;
}

export const INITIAL_POOLS: TokenPoolSummary[] = [
  {
    id: "grimoire",
    dataOrigin: "sample",
    poolAddress: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    baseMint: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
    name: "Arcane Grimoire",
    symbol: "GRIMOIRE",
    tagline: "Autonomous on-chain liquidity spellbook with 8-step piecewise accumulation.",
    launchMode: "SafeLaunch",
    curveType: "Piecewise",
    targetDex: "Meteora DAMM v2",
    priceSol: 0.000084,
    marketCapUsd: 164_200,
    volume24hSol: 612.4,
    realQuoteSol: 74.8,
    graduationTargetSol: 85,
    graduationPct: 88,
    heatingUp: true,
    graduated: false,
    currentBuyFeeBps: 185,
    decaySlotsRemaining: 8,
    creatorEscrowPct: 4.0,
    creatorCliffHours: 72,
    creatorBondSol: 2.0,
    feeKeyMinted: false,
    clusteredSupplyPct: 3.1,
    sybilNodes: [
      { id: "c1", label: "CreatorEscrow PDA", wallets: 1, supplyPct: 4.0, risk: "clean", x: 50, y: 48, r: 24 },
      { id: "c2", label: "Organic Retail A", wallets: 14, supplyPct: 3.1, risk: "clean", x: 24, y: 34, r: 19 },
      { id: "c3", label: "Jupiter Flow", wallets: 9, supplyPct: 2.4, risk: "clean", x: 76, y: 38, r: 17 },
      { id: "c4", label: "2-Hop Bot Watch", wallets: 3, supplyPct: 1.4, risk: "watch", x: 68, y: 74, r: 14 },
    ],
  },
  {
    id: "runes",
    dataOrigin: "sample",
    poolAddress: "4vJ9JU1bJJE96FWSJKvHsmmFADCg4gpZQff4P3bkLKi",
    baseMint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
    name: "Solana Runes AI",
    symbol: "RUNES",
    tagline: "Sample AI agent index; live LP custody and fee payments are unverified.",
    launchMode: "SafeLaunch",
    curveType: "VirtualXYK",
    targetDex: "Raydium CPMM",
    priceSol: 0.000142,
    marketCapUsd: 289_500,
    volume24hSol: 1_840.2,
    realQuoteSol: 85.0,
    graduationTargetSol: 85,
    graduationPct: 100,
    heatingUp: true,
    graduated: true,
    currentBuyFeeBps: 75,
    decaySlotsRemaining: 0,
    creatorEscrowPct: 5.0,
    creatorCliffHours: 120,
    creatorBondSol: 3.0,
    feeKeyMinted: true,
    clusteredSupplyPct: 2.2,
    sybilNodes: [
      { id: "r1", label: "Sample LP vault", wallets: 1, supplyPct: 20.0, risk: "clean", x: 50, y: 50, r: 28 },
      { id: "r2", label: "Retail Cohort", wallets: 42, supplyPct: 2.2, risk: "clean", x: 25, y: 56, r: 18 },
    ],
  },
  {
    id: "aether",
    dataOrigin: "sample",
    poolAddress: "8sLbNZoA1cfnvMJLPfp98ZLAnFSYCFApfJKMbiXNLwxj",
    baseMint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    name: "Aether Rabbit",
    symbol: "HAT",
    tagline: "Official mascot memecoin of the LaunchLab anti-bundle arena.",
    launchMode: "SafeLaunch",
    curveType: "VirtualXYK",
    targetDex: "Meteora DAMM v2",
    priceSol: 0.000049,
    marketCapUsd: 92_400,
    volume24hSol: 318.9,
    realQuoteSol: 46.75,
    graduationTargetSol: 85,
    graduationPct: 55,
    heatingUp: false,
    graduated: false,
    currentBuyFeeBps: 340,
    decaySlotsRemaining: 19,
    creatorEscrowPct: 2.5,
    creatorCliffHours: 72,
    creatorBondSol: 1.5,
    feeKeyMinted: false,
    clusteredSupplyPct: 4.4,
    sybilNodes: [
      { id: "a1", label: "CreatorEscrow PDA", wallets: 1, supplyPct: 2.5, risk: "clean", x: 46, y: 48, r: 20 },
      { id: "a2", label: "Early Buyers", wallets: 8, supplyPct: 4.4, risk: "watch", x: 73, y: 52, r: 22 },
    ],
  },
  {
    id: "pepe2099",
    dataOrigin: "sample",
    poolAddress: "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",
    baseMint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    name: "Cyber Pepe 2099",
    symbol: "PEPE99",
    tagline: "Unverified degen launch — quarantined due to 3-hop shared funder detection.",
    launchMode: "Unverified",
    curveType: "VirtualXYK",
    targetDex: "Raydium CPMM",
    priceSol: 0.000031,
    marketCapUsd: 54_100,
    volume24hSol: 190.5,
    realQuoteSol: 22.1,
    graduationTargetSol: 85,
    graduationPct: 26,
    heatingUp: false,
    graduated: false,
    currentBuyFeeBps: 75,
    decaySlotsRemaining: 0,
    creatorEscrowPct: 0,
    creatorCliffHours: 0,
    creatorBondSol: 0,
    feeKeyMinted: false,
    clusteredSupplyPct: 16.8,
    sybilNodes: [
      { id: "p1", label: "3-Hop Sybil Ring", wallets: 7, supplyPct: 16.8, risk: "flagged", x: 52, y: 50, r: 30 },
      { id: "p2", label: "Retail", wallets: 5, supplyPct: 3.1, risk: "clean", x: 22, y: 44, r: 15 },
    ],
  },
];
