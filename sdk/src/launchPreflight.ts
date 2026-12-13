import { MINT_SIZE, TOKEN_PROGRAM_ID, unpackMint } from "@solana/spl-token";
import { Connection, PublicKey, type AccountInfo } from "@solana/web3.js";
import { RAYDIUM_CPMM_PROGRAM_ID, WSOL_MINT } from "./constants.js";
import { deriveGlobalConfigPda } from "./pda.js";

export const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
// Isolated staging binaries. These addresses are not evidence of deployment.
export const DEVNET_PROGRAMS = {
  core: new PublicKey("75hEMbsdH1jpWE2XWGFZ3TUq6SwesDjXh44mJ9roti7z"),
  router: new PublicKey("FSYNnVHWNu2pkX44FCFh8gW2D87tLRF8F549p7fS6mj8"),
  fees: new PublicKey("DUVXvvBJ6CE2eNvZVAmGRkipSTS5RPfbMgNMhHoRordg"),
} as const;
const stagingAuthority = new PublicKey("91ZosTY55m2LnEbMuVkoXxqvrnXVL6QPEorNFQaV85Dt");
const configDiscriminator = [149, 8, 156, 202, 160, 252, 176, 217];

/** Read-only checks required before offering a Devnet launch for signing. */
export async function verifyDevnetLaunchReadiness(connection: Connection, quoteMint: PublicKey) {
  const genesis = await connection.getGenesisHash();
  if (genesis !== DEVNET_GENESIS) throw new Error("Launches are enabled only on Solana Devnet.");

  if (!quoteMint.equals(WSOL_MINT)) throw new Error("Devnet staging only supports wrapped SOL.");
  const [configAddress] = deriveGlobalConfigPda(DEVNET_PROGRAMS.core);
  const addresses = [
    DEVNET_PROGRAMS.core,
    DEVNET_PROGRAMS.router,
    DEVNET_PROGRAMS.fees,
    configAddress,
    quoteMint,
    RAYDIUM_CPMM_PROGRAM_ID,
  ];
  const accounts = await connection.getMultipleAccountsInfo(addresses, "finalized");
  for (const [index, label] of ["core", "router", "fee distributor"].entries()) {
    if (!accounts[index]?.executable) throw new Error(`The ${label} program is not deployed on Devnet.`);
  }
  if (!accounts[4]?.owner.equals(TOKEN_PROGRAM_ID) || accounts[4].data.length !== MINT_SIZE ||
      !unpackMint(quoteMint, accounts[4]).isInitialized) {
    throw new Error("The quote mint is missing or is not a classic SPL token mint.");
  }
  if (!accounts[5]?.executable) throw new Error("Raydium CPMM is unavailable on Devnet.");
  const treasury = readDevnetConfig(accounts[3]);
  return { treasury, configAddress, programId: DEVNET_PROGRAMS.core };
}

export function readDevnetConfig(config: AccountInfo<Buffer> | null) {
  const [, bump] = deriveGlobalConfigPda(DEVNET_PROGRAMS.core);
  // #[repr(C)] GlobalConfig is 328 bytes after Anchor's 8-byte discriminator.
  if (!config || config.executable || !config.owner.equals(DEVNET_PROGRAMS.core) || config.data.length !== 336 ||
      !configDiscriminator.every((byte,i) => config.data[i] === byte) || config.data[8+294] !== bump) {
    throw new Error("Protocol GlobalConfig is missing or invalid on Devnet.");
  }
  const authority = new PublicKey(config.data.subarray(8, 40));
  const treasury = new PublicKey(config.data.subarray(8 + 32, 8 + 64));
  if (!authority.equals(stagingAuthority) || !treasury.equals(stagingAuthority))
    throw new Error("Unexpected Devnet config authority or staging treasury.");
  const router = new PublicKey(config.data.subarray(8 + 96, 8 + 128));
  if (!router.equals(DEVNET_PROGRAMS.router)) {
    throw new Error("GlobalConfig points to a different migration router.");
  }
  const quoteCount = config.data[8 + 292];
  if (quoteCount < 1 || quoteCount > 4) throw new Error("Invalid quote mint count.");
  const fields = new DataView(config.data.buffer, config.data.byteOffset + 8, 328);
  if (fields.getUint32(280,true) >= fields.getUint32(284,true)) throw new Error("No active pool capacity.");
  const paused = config.data[8 + 293] ?? 1;
  if (paused !== 0) throw new Error("Protocol launches are paused on Devnet.");
  let quoteAllowed = false;
  for (let i = 0; i < quoteCount; i++) {
    const start = 8 + 128 + i * 32;
    quoteAllowed ||= new PublicKey(config.data.subarray(start, start + 32)).equals(WSOL_MINT);
  }
  if (!quoteAllowed) throw new Error("This quote mint is not allowed by the Devnet protocol config.");
  return treasury;
}
