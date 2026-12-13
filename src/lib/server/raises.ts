import { PublicKey } from "@solana/web3.js";
import { validAddress } from "../solanaAddress";
import { USDC } from "../swapPair";

// Public schema: https://market-api.metadao.fi/openapi.json
const SOURCE = "https://market-api.metadao.fi/v1/api/launches/live";
// Program IDs and getLaunchAddr seeds from https://github.com/metaDAOproject/programs
// programs/v0{6,7,8}_launchpad/src/lib.rs and sdk/src/launchpad/v0.{6,7,8}/pda.ts
const PROGRAMS = new Map([
  ["v0.6", new PublicKey("MooNyh4CBUYEKyXVnjGYQ8mEiJDpGvJMdvrZx1iGeHV")],
  ["v0.7", new PublicKey("moontUzsdepotRGe5xsfip7vLPTJnVuafqdUWexVnPM")],
  ["v0.8", new PublicKey("moonDJUoHteKkGATejA5bdJVwJ6V6Dg74gyqyJTx73n")],
]);

export type Raise = {
  launchAddress: string;
  tokenAddress: string;
  tokenName: string | null;
  tokenSymbol: string | null;
  committerCount: number;
  totalCommitted: string;
  minimumRaise: string;
  closeTime: number; // Unix seconds
  version: string;
};

export type RaiseFeed = {
  updatedAt: string;
  retrievedAt: string;
  termsUrl: string;
  directoryUrl: string;
  raises: Raise[];
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mainnet(row: Record<string, unknown>) {
  return ["network", "cluster", "chain"].every(
    (key) =>
      !(key in row) ||
      (typeof row[key] === "string" &&
        ["mainnet", "mainnet-beta", "solana", "solana-mainnet"].includes(row[key])),
  );
}

function usdc(amount: unknown, raw: unknown): amount is string {
  if (
    typeof amount !== "string" ||
    !/^(0|[1-9]\d{0,13})(\.\d{1,6})?$/.test(amount) ||
    typeof raw !== "string" ||
    !/^(0|[1-9]\d{0,19})$/.test(raw)
  )
    return false;
  const [whole, fraction = ""] = amount.split(".");
  const units = BigInt(whole + fraction.padEnd(6, "0"));
  return units === BigInt(raw) && units <= 0xffff_ffff_ffff_ffffn;
}

function label(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value))
    return null;
  return value.trim() || null;
}

function openRaise(row: unknown, now: number): Raise | null {
  if (!record(row) || !mainnet(row) || row.quoteMint !== USDC || row.quoteDecimals !== 6) return null;
  const { launchAddress, tokenAddress, version, closeTime, committerCount, totalCommitted, minimumRaise } =
    row;
  if (
    typeof version !== "string" ||
    typeof tokenAddress !== "string" ||
    !validAddress(tokenAddress) ||
    tokenAddress === USDC ||
    typeof closeTime !== "number" ||
    !Number.isSafeInteger(closeTime) ||
    closeTime * 1000 <= now ||
    closeTime > 253402300799 ||
    typeof committerCount !== "number" ||
    !Number.isSafeInteger(committerCount) ||
    committerCount < 0 ||
    !usdc(totalCommitted, row.totalCommittedRaw) ||
    !usdc(minimumRaise, row.minimumRaiseRaw) ||
    row.minimumRaiseRaw === "0"
  )
    return null;

  // The API does not sign its snapshots. Check the account/mint pairing without
  // treating the API's balances or closing times as independently verified.
  const program = PROGRAMS.get(version);
  if (!program) return null;
  const [launch] = PublicKey.findProgramAddressSync(
    [Buffer.from("launch"), new PublicKey(tokenAddress).toBuffer()],
    program,
  );
  if (typeof launchAddress !== "string" || launchAddress !== launch.toBase58()) return null;
  return {
    launchAddress,
    tokenAddress,
    version,
    closeTime,
    committerCount,
    totalCommitted,
    minimumRaise,
    tokenName: label(row.tokenName, 64),
    tokenSymbol: label(row.tokenSymbol, 24),
  };
}

export function normalizeRaises(data: unknown, now = Date.now()): RaiseFeed {
  if (
    !record(data) ||
    !mainnet(data) ||
    !Array.isArray(data.launches) ||
    data.launches.length > 100 ||
    data.count !== data.launches.length ||
    typeof data.updatedAt !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(data.updatedAt)
  ) {
    throw new Error("Unexpected raise feed");
  }
  const updated = Date.parse(data.updatedAt);
  if (!Number.isFinite(updated) || updated < now - 10 * 60_000 || updated > now + 60_000) {
    throw new Error("Stale raise feed");
  }
  const unique = new Map<string, Raise>();
  for (const item of data.launches) {
    const raise = openRaise(item, now);
    if (!raise) continue;
    if (unique.has(raise.launchAddress)) throw new Error("Duplicate launch");
    unique.set(raise.launchAddress, raise);
  }
  return {
    updatedAt: data.updatedAt,
    retrievedAt: new Date(now).toISOString(),
    directoryUrl: "https://metadao.fi/companies",
    termsUrl: "https://metadao.fi/terms",
    raises: Array.from(unique.values()).sort((a, b) => a.closeTime - b.closeTime),
  };
}

export async function getRaises(request = fetch): Promise<RaiseFeed> {
  const response = await request(SOURCE, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { Accept: "application/json", "User-Agent": "AbracadabraDEX/1.0" },
  });
  if (!response.ok || !/^application\/json\b/i.test(response.headers.get("content-type") ?? "")) {
    throw new Error("Raises unavailable");
  }
  return normalizeRaises(await response.json());
}
