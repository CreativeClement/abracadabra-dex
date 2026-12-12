import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";
import {
  ABRA_CURVE_CORE_PROGRAM_ID,
  ABRA_FEE_DISTRIBUTOR_PROGRAM_ID,
  ABRA_MIGRATION_ROUTER_PROGRAM_ID,
  RAYDIUM_CPMM_PROGRAM_ID,
} from "./constants.js";
import { deriveGlobalConfigPda } from "./pda.js";

const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";

/** Read-only checks required before offering a Devnet launch for signing. */
export async function verifyDevnetLaunchReadiness(connection: Connection, quoteMint: PublicKey) {
  const genesis = await connection.getGenesisHash();
  if (genesis !== DEVNET_GENESIS) throw new Error("Launches are enabled only on Solana Devnet.");

  const [configAddress] = deriveGlobalConfigPda(ABRA_CURVE_CORE_PROGRAM_ID);
  const addresses = [
    ABRA_CURVE_CORE_PROGRAM_ID,
    ABRA_MIGRATION_ROUTER_PROGRAM_ID,
    ABRA_FEE_DISTRIBUTOR_PROGRAM_ID,
    configAddress,
    quoteMint,
    RAYDIUM_CPMM_PROGRAM_ID,
  ];
  const accounts = await connection.getMultipleAccountsInfo(addresses, "confirmed");
  for (const [index, label] of ["core", "router", "fee distributor"].entries()) {
    if (!accounts[index]?.executable) throw new Error(`The ${label} program is not deployed on Devnet.`);
  }
  const config = accounts[3];
  if (!config || !config.owner.equals(ABRA_CURVE_CORE_PROGRAM_ID) || config.data.length < 336) {
    throw new Error("Protocol GlobalConfig is missing or invalid on Devnet.");
  }
  if (!accounts[4]?.owner.equals(TOKEN_PROGRAM_ID)) {
    throw new Error("The quote mint is missing or is not a classic SPL token mint.");
  }
  if (!accounts[5]?.executable) throw new Error("Raydium CPMM is unavailable on Devnet.");

  const treasury = new PublicKey(config.data.subarray(8 + 32, 8 + 64));
  const router = new PublicKey(config.data.subarray(8 + 96, 8 + 128));
  if (!router.equals(ABRA_MIGRATION_ROUTER_PROGRAM_ID)) {
    throw new Error("GlobalConfig points to a different migration router.");
  }
  const quoteCount = Math.min(config.data[8 + 292] ?? 0, 4);
  const paused = config.data[8 + 293] ?? 1;
  if (paused !== 0) throw new Error("Protocol launches are paused on Devnet.");
  let quoteAllowed = false;
  for (let i = 0; i < quoteCount; i++) {
    const start = 8 + 128 + i * 32;
    quoteAllowed ||= new PublicKey(config.data.subarray(start, start + 32)).equals(quoteMint);
  }
  if (!quoteAllowed) throw new Error("This quote mint is not allowed by the Devnet protocol config.");
  return { treasury, configAddress };
}
