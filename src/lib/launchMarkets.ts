import { normalizePools } from "./screenerProviders";
import { validAddress } from "./solanaAddress";
import type { ScreenerRow } from "./screener";

type Opening = Pick<
  ScreenerRow,
  "mintAddress" | "poolAddress" | "symbol" | "name" | "venueName" | "liquidityUsd" | "volumeUsd" | "txns"
> & {
  createdAt: string;
  quote: string;
};
export interface OpeningFeed {
  source: "geckoterminal" | "dexscreener";
  retrieved: string;
  rows: Opening[];
}

type Raw = Record<string, unknown>;
const record = (item: unknown): Raw =>
  item && typeof item === "object" && !Array.isArray(item) ? (item as Raw) : {};
const label = (text: unknown) =>
  typeof text === "string"
    ? text
        .slice(0, 24)
        .replace(/[\p{C}]/gu, "")
        .trim()
    : "";

export function recentPools(
  source: OpeningFeed["source"],
  payload: unknown,
  profileMints: string[] = [],
  now = Date.now(),
): Opening[] {
  const quotes = new Map<string, string>();
  let rows: ScreenerRow[];
  if (source === "geckoterminal") {
    const body = record(payload);
    rows = normalizePools(source, payload, "24h", "");
    const symbols = new Map<unknown, string>();
    if (Array.isArray(body.included))
      for (const item of body.included) {
        const token = record(item);
        if (token.type === "token") symbols.set(token.id, label(record(token.attributes).symbol));
      }
    if (Array.isArray(body.data))
      for (const raw of body.data) {
        const pool = record(raw);
        const quoteId = record(record(record(pool.relationships).quote_token).data).id;
        const key = record(pool.attributes).address;
        if (typeof key === "string") quotes.set(key, symbols.get(quoteId) || "?");
      }
  } else {
    if (!Array.isArray(payload) || payload.length > 1000) throw new Error("Unexpected market data.");
    const mints = new Set(profileMints);
    rows = [];
    for (const raw of payload) {
      const pair = record(raw);
      const mint = record(pair.baseToken).address;
      if (typeof mint !== "string" || !mints.has(mint) || !validAddress(mint)) continue;
      const [pool] = normalizePools(source, [raw], "24h", mint);
      if (!pool || pool.mintAddress !== mint || quotes.has(pool.poolAddress)) continue;
      quotes.set(pool.poolAddress, label(record(pair.quoteToken).symbol) || "?");
      rows.push(pool);
    }
  }
  const result: Opening[] = [];
  for (const {
    createdAt,
    mintAddress,
    poolAddress,
    symbol,
    name,
    venueName,
    liquidityUsd,
    volumeUsd,
    txns,
  } of rows) {
    if (!createdAt) continue;
    const age = now - Date.parse(createdAt);
    if (!Number.isFinite(age) || age < 0 || age > 86_400_000) continue;
    result.push({
      createdAt,
      mintAddress,
      poolAddress,
      symbol,
      name,
      venueName,
      liquidityUsd,
      volumeUsd,
      txns,
      quote: quotes.get(poolAddress) || "?",
    });
  }
  return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function get(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(3500),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Market data unavailable.");
  return response.json() as Promise<unknown>;
}

export async function openingFeed(): Promise<OpeningFeed> {
  try {
    const payload = await get(
      "https://api.geckoterminal.com/api/v2/networks/solana/new_pools?include=base_token%2Cquote_token%2Cdex&page=1",
    );
    const rows = recentPools("geckoterminal", payload);
    if (rows.length) return { source: "geckoterminal", rows, retrieved: new Date().toISOString() };
  } catch {
    // A profile appears in the fallback only if the pool itself has a recent timestamp.
  }
  const raw = await get("https://api.dexscreener.com/token-profiles/latest/v1");
  if (!Array.isArray(raw)) throw new Error("Unexpected profile list.");
  const mints = [
    ...new Set(
      raw.slice(0, 100).flatMap((item) => {
        const { tokenAddress, chainId } = record(item);
        return chainId === "solana" && typeof tokenAddress === "string" && validAddress(tokenAddress)
          ? [tokenAddress]
          : [];
      }),
    ),
  ].slice(0, 30);
  const rows = mints.length
    ? recentPools(
        "dexscreener",
        await get("https://api.dexscreener.com/tokens/v1/solana/" + mints.join(",")),
        mints,
      )
    : [];
  return { source: "dexscreener", rows, retrieved: new Date().toISOString() };
}
