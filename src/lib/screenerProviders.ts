import type { ScreenerResponse, ScreenerRow, ScreenerTimeframe } from "./screener";
import { validAddress } from "./solanaAddress";

type Source = ScreenerResponse["source"];
type Query = { search: string; timeframe: ScreenerTimeframe; page: number; source: Source | "auto" };
type Page = Pick<ScreenerResponse, "source" | "coverage" | "fallback" | "hasNextPage" | "rows">;
const periods = { "5m": "m5", "1h": "h1", "6h": "h6", "24h": "h24" };

// Identifiers only. All displayed market numbers come from the provider's response.
// This small fallback universe cannot reproduce GeckoTerminal's trend ranking.
const CURATED = new Set([
  "So11111111111111111111111111111111111111112", // Wrapped SOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // Jupiter
  "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // Bonk
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", // JTO
  "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", // Kamino
  "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", // JLP
  "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", // Render
  "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", // Popcat
]);

export function invalidAddressQuery(q: string) {
  return /^[A-Za-z0-9]{32,}$/.test(q) && !validAddress(q);
}

type Raw = Record<string, unknown>;
const obj = (x: unknown): Raw => (x && typeof x === "object" && !Array.isArray(x) ? (x as Raw) : {});
const label = (x: unknown, n = 64) =>
  typeof x === "string"
    ? x
        .slice(0, n)
        .replace(/[\p{C}]/gu, "")
        .trim()
    : "";
const address = (x: unknown) => (typeof x === "string" && validAddress(x) ? x : "");
function number(x: unknown, signed = false): number | null {
  if (typeof x === "string" && x.length <= 128 && /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(x))
    x = Number(x);
  return typeof x === "number" && Number.isFinite(x) && (signed || x >= 0) ? x : null;
}
function created(x: unknown): string | null {
  const stamp = typeof x === "string" ? Date.parse(x) : typeof x === "number" ? x : NaN;
  return stamp > 0 && stamp <= Date.now() + 60_000 ? new Date(stamp).toISOString() : null;
}

export function normalizePools(
  source: Source,
  payload: unknown,
  timeframe: ScreenerTimeframe,
  query: string,
): ScreenerRow[] {
  const gecko = source === "geckoterminal";
  const body = obj(payload);
  const data = gecko ? body.data : Array.isArray(payload) ? payload : body.pairs === null ? [] : body.pairs;
  if (!Array.isArray(data) || data.length > 1000) throw new Error("Invalid pool listing");
  const included = new Map<unknown, Raw>();
  if (gecko && Array.isArray(body.included)) {
    for (const entry of body.included) {
      const item = obj(entry);
      if (typeof item.id === "string") included.set(item.id, obj(item.attributes));
    }
  }
  const period = periods[timeframe];
  const exact = validAddress(query);
  const result = new Map<string, ScreenerRow>();
  for (const raw of data) {
    const pool = obj(raw);
    const attrs = gecko ? obj(pool.attributes) : pool;
    const poolAddress = address(gecko ? attrs.address : pool.pairAddress);
    if (!poolAddress || result.has(poolAddress)) continue;
    const relation = (key: string) => obj(obj(obj(pool.relationships)[key]).data).id;
    const base = gecko ? included.get(relation("base_token")) : obj(pool.baseToken);
    const mintAddress = address(base?.address);
    if (!mintAddress || poolAddress === mintAddress) continue;
    if (gecko) {
      if (pool.id !== "solana_" + poolAddress || relation("base_token") !== "solana_" + mintAddress) continue;
    } else if (pool.chainId !== "solana") continue;
    if (exact && query !== mintAddress && query !== poolAddress) continue;
    const liquidityUsd = number(gecko ? attrs.reserve_in_usd : obj(pool.liquidity).usd);
    if (!gecko && !query && (!CURATED.has(mintAddress) || !liquidityUsd)) continue;
    const venueId = label(gecko ? relation("dex") : pool.dexId) || "unknown";
    const changes = obj(gecko ? attrs.price_change_percentage : pool.priceChange);
    const counts = obj(obj(gecko ? attrs.transactions : pool.txns)[period]);
    const buys = number(counts.buys),
      sells = number(counts.sells);
    const txns =
      buys !== null &&
      sells !== null &&
      Number.isSafeInteger(buys) &&
      Number.isSafeInteger(sells) &&
      Number.isSafeInteger(buys + sells)
        ? buys + sells
        : null;
    result.set(poolAddress, {
      poolAddress,
      mintAddress,
      name: label(base?.name) || label(attrs.name).split(" / ")[0],
      symbol: label(base?.symbol, 20) || "?",
      imageUrl: null,
      venueId,
      venueName: label(included.get(venueId)?.name) || venueId,
      priceUsd: number(gecko ? attrs.base_token_price_usd : pool.priceUsd),
      marketCapUsd: number(gecko ? attrs.market_cap_usd : pool.marketCap),
      liquidityUsd,
      volumeUsd: number(obj(gecko ? attrs.volume_usd : pool.volume)[period]),
      changePct: number(changes[period], true),
      change24hPct: number(changes.h24, true),
      txns,
      createdAt: created(gecko ? attrs.pool_created_at : pool.pairCreatedAt),
      holders: null,
      bundleHoldPct: null,
      sybilScore: null,
      isAbraNative: false,
      isVerified: false,
    });
  }
  return [...result.values()];
}

async function load(url: URL, source: Source, query: Query) {
  const response = await fetch(url, {
    headers: {
      Accept: source === "geckoterminal" ? "application/json;version=20230203" : "application/json",
    },
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(source === "geckoterminal" ? 4000 : 5000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Provider unavailable");
  if (Number(response.headers.get("content-length")) > 2_097_152)
    throw new Error("Provider response too large");
  return normalizePools(source, await response.json(), query.timeframe, query.search);
}

async function primary(q: Query): Promise<Page> {
  const url = new URL(
    "https://api.geckoterminal.com/api/v2/" + (q.search ? "search/pools" : "networks/solana/trending_pools"),
  );
  if (q.search) {
    url.searchParams.set("query", q.search);
    url.searchParams.set("network", "solana");
  } else url.searchParams.set("duration", q.timeframe);
  url.searchParams.set("include", "base_token,dex");
  url.searchParams.set("page", String(q.page));
  const rows = await load(url, "geckoterminal", q);
  return {
    rows,
    source: "geckoterminal",
    coverage: q.search ? "public-search-page" : "public-trending-page",
    hasNextPage: q.page < 10 && rows.length > 0,
  };
}

async function secondary(q: Query): Promise<Page> {
  // DexScreener returns a bounded listing without a page parameter. Never repeat page one.
  const page: Page = {
    rows: [],
    source: "dexscreener",
    coverage: q.search ? "public-search-page" : "curated-solana-pools",
    hasNextPage: false,
  };
  if (q.page !== 1) return page;
  const root = "https://api.dexscreener.com/";
  const exact = validAddress(q.search);
  const url = new URL(
    root +
      (!q.search
        ? "tokens/v1/solana/" + [...CURATED].join(",")
        : exact
          ? "token-pairs/v1/solana/" + q.search
          : "latest/dex/search"),
  );
  if (q.search && !exact) url.searchParams.set("q", q.search);
  let rows = await load(url, "dexscreener", q);
  if (exact && !rows.length) {
    // A public key can also identify a pool rather than a token.
    rows = await load(new URL(root + "latest/dex/pairs/solana/" + q.search), "dexscreener", q);
  }
  if (!q.search && !rows.length) throw new Error("Empty public market list");
  return { ...page, rows };
}

export async function fetchScreenerPage(q: Query): Promise<Page> {
  if (q.source !== "dexscreener") {
    try {
      const page = await primary(q);
      if (page.rows.length || q.page > 1 || q.source === "geckoterminal") return page;
    } catch {
      if (q.source === "geckoterminal" || q.page > 1)
        throw new Error("GeckoTerminal is unavailable. Try again from page one.");
    }
  }
  try {
    return { ...(await secondary(q)), fallback: q.source === "auto" };
  } catch {
    throw new Error("No public Solana market data is available for this request. Try again later.");
  }
}
