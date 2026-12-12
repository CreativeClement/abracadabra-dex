import { PublicKey } from "@solana/web3.js";

const ENV_CORE_ID =
  typeof process !== "undefined" ? process.env.NEXT_PUBLIC_ABRA_CORE_PROGRAM_ID : undefined;
const ENV_FEE_ID =
  typeof process !== "undefined" ? process.env.NEXT_PUBLIC_ABRA_FEE_PROGRAM_ID : undefined;
const ENV_ROUTER_ID =
  typeof process !== "undefined" ? process.env.NEXT_PUBLIC_ABRA_ROUTER_PROGRAM_ID : undefined;

export const ABRA_CURVE_CORE_PROGRAM_ID = new PublicKey(
  ENV_CORE_ID || "ABRAc11111111111111111111111111111111111111"
);
export const ABRA_FEE_DISTRIBUTOR_PROGRAM_ID = new PublicKey(
  ENV_FEE_ID || "ABRAf11111111111111111111111111111111111111"
);
export const ABRA_MIGRATION_ROUTER_PROGRAM_ID = new PublicKey(
  ENV_ROUTER_ID || "ABRAm11111111111111111111111111111111111111"
);

export const METEORA_DAMM_V2_PROGRAM_ID = new PublicKey(
  "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG"
);
export const RAYDIUM_CPMM_PROGRAM_ID = new PublicKey(
  "DRaycpLY18LhpbydsBWbVJtxpNv9oXPgjRSfpF2bWpYb"
);

export const WSOL_MINT = new PublicKey("So11111111111111111111111111111111111111112");
export const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

export const JITO_TIP_ACCOUNTS: PublicKey[] = [
  new PublicKey("96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5"),
  new PublicKey("HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe"),
  new PublicKey("Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY"),
  new PublicKey("ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49"),
  new PublicKey("DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh"),
  new PublicKey("ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt"),
  new PublicKey("DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL"),
  new PublicKey("3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT"),
];

const enc = new TextEncoder();

export const SEEDS = {
  GLOBAL_CONFIG: enc.encode("global_config"),
  LAUNCH_POOL: enc.encode("launch_pool"),
  CREATOR_ESCROW: enc.encode("creator_escrow"),
  MIGRATION_AUTH: enc.encode("migration_authority"),
  FEE_VAULT: enc.encode("fee_vault"),
  FEE_KEY_MINT: enc.encode("fee_key_mint"),
} as const;

export const BPS_DENOMINATOR = 10_000n;
export const Q64_ONE = 1n << 64n;
