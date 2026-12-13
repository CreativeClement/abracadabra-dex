import { Connection, PublicKey, type AccountInfo } from "@solana/web3.js";
import { validAddress } from "../solanaAddress";
import { genesis } from "./mint";

export type GenesisSale = {
  genesis: string;
  mint: string;
  name: string;
  symbol: string;
  type: "launchpool" | "presale";
  status: "upcoming" | "live" | "ended";
  startTime: string;
  endTime: string;
  graduatedAt: string | null;
  // Verification binds the mint and sale accounts, never the project or its promoters.
  verified: boolean;
  url: string | null;
  authority: string | null;
  saleBucket: string | null;
  depositedSol: number | null;
  minimumSol: number | null;
  lpBucket: string | null;
  lpDurationSeconds: number | null;
  lpPeriodSeconds: number | null;
  lpHasBalance: boolean | null;
};

export type FundingResponse = {
  sales: GenesisSale[];
  asOf: string;
  slot: number | null;
  source: "Metaplex Genesis";
  network: "mainnet-beta";
  warning: string | null;
};

const PROGRAM = new PublicKey("GNS1S5J5AspKXgpjz6SvKL66kPaKWAhaGRhCqPRxii2B");
const WSOL = new PublicKey("So11111111111111111111111111111111111111112");
const feed = "https://api.metaplex.com/v1/launches";
const tokenPage = (mint: string) => "https://www.metaplex.com/token/" + mint;
const record = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : {};
const clean = (x: unknown, limit: number) =>
  typeof x === "string" ? x.replace(/[\p{C}]/gu, "").trim().slice(0, limit) : "";
function date(x: unknown) {
  return typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) && Number.isFinite(Date.parse(x))
    ? new Date(x).toISOString() : null;
}

// The public feed also includes persistent bonding curves. These aren't funding windows.
export function selectSales(payload: unknown, now: number): GenesisSale[] {
  const data = record(payload).data;
  if (!Array.isArray(data)) throw Error("Invalid Genesis listing response.");
  const seen = new Set<string>();
  const sales: GenesisSale[] = [];
  for (const item of data) {
    const row = record(item), launch = record(row.launch), token = record(row.baseToken);
    const { type, genesisAddress: address } = launch;
    const mint = token.address;
    if ((type !== "launchpool" && type !== "presale") || launch.mechanic !== type + "V2") continue;
    if (typeof address !== "string" || !validAddress(address) || seen.has(address)) continue;
    if (typeof mint !== "string" || !validAddress(mint) || launch.launchPage !== tokenPage(mint)) continue;
    const startTime = date(launch.startTime), endTime = date(launch.endTime);
    if (!startTime || !endTime || startTime >= endTime) continue;
    const graduatedAt = date(launch.graduatedAt);
    const closed = launch.status === "graduated" || launch.status === "ended" || graduatedAt || Date.parse(endTime) <= now;
    const status = closed ? "ended" : Date.parse(startTime) > now ? "upcoming" : "live";
    // A stale or unfamiliar listing must never open an active deposit window.
    if (!closed && launch.status !== status) continue;
    seen.add(address);
    sales.push({
      genesis: address, mint, type, name: clean(token.name, 64) || "Unnamed token",
      symbol: clean(token.symbol, 16) || "?", status, startTime, endTime, graduatedAt,
      verified: false, authority: null, url: null, saleBucket: null, depositedSol: null,
      minimumSol: null, lpBucket: null, lpDurationSeconds: null, lpPeriodSeconds: null, lpHasBalance: null,
    });
  }
  // Bound a batch to 33 sales (99 accounts) so all balances share one finalized slot.
  const active = sales.filter(s => s.status !== "ended").sort((a, b) => a.startTime.localeCompare(b.startTime));
  const ended = sales.filter(s => s.status === "ended").sort((a, b) => b.endTime.localeCompare(a.endTime));
  return [...active, ...ended.slice(0, 6)].slice(0, 33);
}

// Fixed offsets and PDA seeds from @metaplex-foundation/genesis 0.44.0,
// generated/accounts/{genesisAccountV2,launchPoolBucketV2,presaleBucketV2,raydiumCpmmBucketV2}
// and generated/types/{bucketBase,launchPoolV2Extensions,presaleV2Extensions,raydiumCpmmV2Extensions,claimSchedule}.
const layouts = {
  launchpool: { seed: "launch_pool_v2", key: 26, base: 80, deposits: 32, minimum: 1536, start: 280, size: 1712 },
  presale: { seed: "presale_v2", key: 19, base: 48, deposits: 24, minimum: 1128, start: 256, size: 1264 },
};
type Account = AccountInfo<Buffer> | null;
function readAccount(info: Account, key: number, minimumLength: number) {
  if (!info || info.executable || !info.owner.equals(PROGRAM) || info.data[0] !== key ||
      info.data.length < minimumLength) return null;
  return info.data;
}
export function saleAddresses(sale: GenesisSale) {
  const account = new PublicKey(sale.genesis);
  const bucket = (seed: string) =>
    PublicKey.findProgramAddressSync([Buffer.from(seed), account.toBuffer(), Buffer.from([0])], PROGRAM)[0];
  return [account, bucket(layouts[sale.type].seed), bucket("raydium_cpmm_v2")];
}
function sol(value: bigint) {
  // All-one bytes denote a missing minimum. Do not round unsafe lamport counts.
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) / 1e9 : null;
}

export function bindSale(sale: GenesisSale, accounts: Account[]): GenesisSale {
  const root = readAccount(accounts[0], 18, 136);
  const layout = layouts[sale.type];
  const bucket = readAccount(accounts[1], layout.key, layout.size);
  if (!root || !bucket || root[4] !== 1 || root.length !== 136) return sale;
  const [address, saleBucket, lpBucket] = saleAddresses(sale);
  const mint = new PublicKey(sale.mint).toBuffer();
  const [expected, bump] = PublicKey.findProgramAddressSync(
    [Buffer.from("genesis_v2"), mint, root.subarray(2, 4)], PROGRAM,
  );
  const linked = (data: Buffer, base: number) =>
    data[base + 1] === 0 && data.subarray(base + 8, base + 40).equals(address.toBuffer());
  if (!expected.equals(address) || root[1] !== bump || !root.subarray(40, 72).equals(mint) ||
      !linked(bucket, layout.base)) return sale;

  // The API reports milliseconds, Genesis stores seconds. Accept standard absolute
  // windows and presale sell-out triggers with an explicit expiry.
  const start = layout.start, end = start + 64;
  const matchesTime = (offset: number, iso: string) =>
    bucket.readBigInt64LE(offset + 48) === BigInt(Math.floor(Date.parse(iso) / 1000));
  if (bucket[start] !== 1 || ![1, 6].includes(bucket[end]) ||
      !matchesTime(start, sale.startTime) || !matchesTime(end, sale.endTime)) return sale;
  const triggered = bucket.readBigInt64LE(end + 56) !== 0x7fff_ffff_ffff_ffffn;
  const closed = triggered || bucket[layout.base + 136] === 1;
  const result: GenesisSale = {
    ...sale, verified: true, authority: new PublicKey(root.subarray(8, 40)).toBase58(),
    url: tokenPage(sale.mint), saleBucket: saleBucket.toBase58(), status: closed ? "ended" : sale.status,
  };
  if (root.subarray(72, 104).equals(WSOL.toBuffer())) {
    result.depositedSol = sol(bucket.readBigUInt64LE(layout.deposits));
    result.minimumSol = sol(bucket.readBigUInt64LE(layout.minimum));
  }
  // These are configured CPMM terms. Even a positive recorded balance alone
  // does not prove present LP custody, remaining lock time, or graduation.
  const lp = readAccount(accounts[2], 22, 1024);
  if (lp && linked(lp, 8)) {
    result.lpBucket = lpBucket.toBase58();
    result.lpHasBalance = lp.readBigUInt64LE(272) > 0n;
    const duration = Number(lp.readBigUInt64LE(680)), period = Number(lp.readBigUInt64LE(688));
    if (Number.isSafeInteger(duration) && duration >= period && period > 0 && lp.readUInt16LE(760) === 0) {
      result.lpDurationSeconds = duration;
      result.lpPeriodSeconds = period;
    }
  }
  return result;
}

export async function fundingFeed(): Promise<FundingResponse> {
  const response = await fetch(feed, {
    redirect: "error", next: { revalidate: 30 }, signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw Error("Genesis listings unavailable.");
  const data = await response.json();
  const now = Date.now();
  const result: FundingResponse = {
    sales: selectSales(data, now), asOf: new Date(now).toISOString(), slot: null,
    source: "Metaplex Genesis", network: "mainnet-beta", warning: null,
  };
  if (!result.sales.length) return result;
  try {
    const signal = AbortSignal.timeout(4500);
    const connection = new Connection(process.env.ABRA_READ_RPC || "https://api.mainnet-beta.solana.com", {
      disableRetryOnRateLimit: true,
      fetch: (url, init) => fetch(url, { ...init, redirect: "error", cache: "no-store", signal }),
    });
    const [network, batch] = await Promise.all([
      connection.getGenesisHash(),
      connection.getMultipleAccountsInfoAndContext(result.sales.flatMap(saleAddresses), "finalized"),
    ]);
    if (network !== genesis["mainnet-beta"] || batch.value.length !== result.sales.length * 3) {
      throw Error("Mainnet verification failed.");
    }
    result.sales = result.sales.map((sale, i) => bindSale(sale, batch.value.slice(i * 3, i * 3 + 3)));
    result.slot = batch.context.slot;
    if (result.sales.some(s => !s.verified)) result.warning = "Some sale accounts could not be matched on Solana mainnet. Their links are disabled.";
  } catch {
    result.warning = "Mainnet account checks are unavailable. Sale links are disabled.";
  }
  return result;
}
