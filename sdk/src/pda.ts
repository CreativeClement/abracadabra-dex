import { PublicKey } from "@solana/web3.js";
import {
  ABRA_CURVE_CORE_PROGRAM_ID,
  ABRA_FEE_DISTRIBUTOR_PROGRAM_ID,
  ABRA_MIGRATION_ROUTER_PROGRAM_ID,
  SEEDS,
} from "./constants.js";

export function deriveGlobalConfigPda(programId = ABRA_CURVE_CORE_PROGRAM_ID): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.GLOBAL_CONFIG], programId);
}

export function deriveLaunchPoolPda(
  baseMint: PublicKey,
  programId = ABRA_CURVE_CORE_PROGRAM_ID
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.LAUNCH_POOL, baseMint.toBytes()], programId);
}

export function deriveCreatorEscrowPda(
  launchPool: PublicKey,
  programId = ABRA_CURVE_CORE_PROGRAM_ID
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.CREATOR_ESCROW, launchPool.toBytes()], programId);
}

export function deriveMigrationAuthorityPda(
  programId = ABRA_MIGRATION_ROUTER_PROGRAM_ID
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.MIGRATION_AUTH], programId);
}

export function deriveFeeVaultPda(
  launchPool: PublicKey,
  programId = ABRA_FEE_DISTRIBUTOR_PROGRAM_ID
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.FEE_VAULT, launchPool.toBytes()], programId);
}

export function deriveFeeKeyMintPda(
  launchPool: PublicKey,
  programId = ABRA_FEE_DISTRIBUTOR_PROGRAM_ID
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([SEEDS.FEE_KEY_MINT, launchPool.toBytes()], programId);
}
