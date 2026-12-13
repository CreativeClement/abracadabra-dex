import { PublicKey, Connection, type AccountInfo } from "@solana/web3.js";
import { ExtensionType, getExtensionData, getMetadataPointerState, MINT_SIZE, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID, unpackMint } from "@solana/spl-token";
import { unpack } from "@solana/spl-token-metadata";
import { DEVNET_PROGRAMS, deriveLaunchPoolPda } from "@abracadabra/sdk";
import type { MintInfo, Network } from "../profile";
import { createHash } from "node:crypto";

export const genesis = {
  devnet: "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG",
  "mainnet-beta": "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
};
const metadataProgram = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
const {core} = DEVNET_PROGRAMS;
const poolDiscriminator = createHash("sha256").update("account:LaunchPool").digest().subarray(0, 8);
type Account = AccountInfo<Buffer> | null;

export class MintError extends Error {}
export async function verifiedConnection(network: Network) {
  const url = network === "devnet" ? process.env.ABRA_DEVNET_RPC || "https://api.devnet.solana.com"
    : process.env.ABRA_READ_RPC || "https://api.mainnet-beta.solana.com";
  const connection = new Connection(url, {
    commitment: "finalized", disableRetryOnRateLimit: true,
    fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(8500) }),
  });
  if (await connection.getGenesisHash() !== genesis[network]) throw Error("Wrong cluster.");
  return connection;
}

export function mintAddresses(address: PublicKey, network: Network) {
  const [metadata] = PublicKey.findProgramAddressSync([Buffer.from("metadata"), metadataProgram.toBuffer(), address.toBuffer()], metadataProgram);
  const [pool] = deriveLaunchPoolPda(address, core);
  return network === "devnet" ? [address, metadata, core, pool] : [address, metadata];
}

function clean(value: string, limit: number) {
  return value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, limit);
}

function metaplex(address: PublicKey, account: Account) {
  if (!account || !account.owner.equals(metadataProgram) || account.executable) return null;
  const data = account.data;
  if (data[0] !== 4 || !data.subarray(33,65).equals(address.toBuffer())) return null;
  let offset = 65;
  function str(max: number) {
    const n = data.readUInt32LE(offset);
    offset += 4;
    if (n > max || offset + n > data.length) throw Error("Invalid metadata");
    const result = data.toString("utf8", offset, offset+n);
    offset += n;
    return clean(result, max);
  }
  const name = str(32), symbol = str(10);
  str(200);
  offset += 2; // seller fee
  const creators = data.readUInt8(offset++);
  if (creators === 1) {
    const count = data.readUInt32LE(offset);
    if (count > 5) return null;
    offset += 4 + count * 34;
  } else if (creators !== 0) return null;
  const mutable = data.readUInt8(offset + 1) === 1;
  return {name, symbol, editor: mutable ? new PublicKey(data.subarray(1,33)).toBase58() : null};
}

export function inspectMint(address: PublicKey, network: Network, slot: number, accounts: Account[]): MintInfo {
  const [account, metadata, program, pool] = accounts;
  if (!account) throw new MintError("No account found on this network. Check the mint and network.");
  const classic = account.owner.equals(TOKEN_PROGRAM_ID);
  if (account.executable || (classic ? account.data.length !== MINT_SIZE : !account.owner.equals(TOKEN_2022_PROGRAM_ID)))
    throw new MintError("This address is not a token mint. Enter the mint address, not a wallet, pool or token account.");
  let mint;
  try {
    mint = unpackMint(address, account, account.owner);
    if (!mint.isInitialized) throw Error();
  } catch { throw new MintError("This account is not an initialized token mint."); }
  let details = null;
  try {
    const pointer = !classic && getMetadataPointerState(mint);
    if (pointer && pointer.metadataAddress?.equals(address)) {
      const raw = getExtensionData(ExtensionType.TokenMetadata, mint.tlvData);
      const embedded = raw && unpack(raw);
      if (embedded?.mint.equals(address)) {
        details = { name: clean(embedded.name, 64), symbol: clean(embedded.symbol, 16), editor: embedded.updateAuthority?.toBase58() ?? null };
      }
    } else if (!pointer || pointer.metadataAddress?.equals(mintAddresses(address,network)[1])) {
      details = metaplex(address, metadata);
    }
  } catch { /* Keep unsupported metadata ineligible for updates. */ }
  let creator = null;
  if (network === "devnet" && !classic && program?.executable && pool?.owner.equals(core) && !pool.executable &&
      pool.data.length === 640 && pool.data.subarray(0,8).equals(poolDiscriminator) &&
      pool.data.subarray(40,72).equals(address.toBuffer()) && pool.data[635] === deriveLaunchPoolPda(address,core)[1]) {
    creator = new PublicKey(pool.data.subarray(8,40)).toBase58();
  }
  return { network, slot, mint: address.toBase58(), program: classic ? "SPL Token" : "Token-2022",
    supply: mint.supply.toString(), decimals: mint.decimals,
    mintAuthority: mint.mintAuthority?.toBase58() ?? null, freezeAuthority: mint.freezeAuthority?.toBase58() ?? null,
    name: details?.name ?? "", symbol: details?.symbol ?? "", editor: creator ?? details?.editor ?? null, creator };
}

export async function loadMint(network: Network, mint: string) {
  const address = new PublicKey(mint);
  const connection = await verifiedConnection(network);
  const { context, value } = await connection.getMultipleAccountsInfoAndContext(mintAddresses(address,network), "finalized");
  return { connection, info: inspectMint(address,network,context.slot,value) };
}
