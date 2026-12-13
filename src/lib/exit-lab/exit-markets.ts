import { validAddress as validMint } from "../solanaAddress";
export { validMint };

/** Read-only Solana pool snapshots. No account data, quote requests or transaction APIs. */
export type Market = {
  mint: string;
  symbol: string;
  name: string;
  price: number | null;
  /** Client retrieval time. The provider can serve cached observations. */
  asOf: string;
  pools: { id: string; venue: string; tvl: number; quote: string }[];
  /** Rows excluded from this response. This is not an estimate of missing market coverage. */
  omitted: number;
};

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function label(value: unknown, max: number, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const text = value
    .slice(0, 300)
    .replace(/[\p{C}]/gu, "")
    .trim();
  return [...text].slice(0, max).join("") || fallback;
}

function usd(value: unknown): number | null {
  if (
    typeof value === "string" &&
    value.length <= 48 &&
    /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())
  ) {
    value = Number(value);
  }
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER
    ? value
    : null;
}

function venueName(id: unknown): string {
  const name = label(id, 32, "Unknown");
  const known = new Map([
    ["raydium", "Raydium"],
    ["orca", "Orca"],
    ["meteora", "Meteora"],
    ["pumpswap", "PumpSwap"],
    ["pumpfun", "Pump.fun"],
    ["lifinity", "Lifinity"],
  ]);
  return known.get(name.toLowerCase()) ?? name;
}

/**
 * Only the exact base mint qualifies. A pool on the quote side would need a
 * different price conversion. Never merge on a name, ticker, or abbreviated ID.
 */
export function normalizeMarket(mint: string, raw: unknown, asOf: string): Market {
  if (!validMint(mint)) throw new Error("Enter the full Solana mint address in Base58.");
  if (!Array.isArray(raw)) throw new Error("DexScreener returned an invalid pool list.");
  if (raw.length > 1000) throw new Error("The provider returned too many pool records.");
  if (!raw.length) throw new Error("DexScreener returned no pools for this mint.");
  const seen = new Set<string>();
  const pools: Market["pools"] = [];
  const prices: { price: number; weight: number }[] = [];
  let deepest = 0;
  let symbol = "TOKEN";
  let name = "Unknown token";
  for (const item of raw) {
    const row = record(item);
    const base = record(row.baseToken);
    const id = row.pairAddress;
    const tvl = usd(record(row.liquidity).usd);
    if (
      row.chainId !== "solana" ||
      base.address !== mint ||
      typeof id !== "string" ||
      !validMint(id) ||
      seen.has(id) ||
      tvl === null
    )
      continue;
    seen.add(id);
    pools.push({
      id,
      tvl,
      venue: venueName(row.dexId),
      quote: label(record(row.quoteToken).symbol, 16, "?"),
    });
    if (tvl > deepest) {
      symbol = label(base.symbol, 16, "TOKEN");
      name = label(base.name, 60, "Unknown token");
      deepest = tvl;
    }
    const price = usd(row.priceUsd);
    if (price !== null) prices.push({ price, weight: tvl });
  }
  if (pools.length === 0) {
    throw new Error("No Solana pools returned with this exact base mint and positive USD liquidity.");
  }
  // Lower TVL-weighted median over priced pools. Missing prices never count as zero.
  prices.sort((a, b) => a.price - b.price);
  const half = prices.reduce((sum, p) => sum + p.weight, 0) / 2;
  let weight = 0;
  let price: number | null = null;
  for (const entry of prices) {
    weight += entry.weight;
    if (weight >= half) {
      price = entry.price;
      break;
    }
  }
  pools.sort((a, b) => b.tvl - a.tvl);
  return { mint, symbol, name, price, asOf, pools, omitted: raw.length - pools.length };
}

async function readJson(response: Response): Promise<unknown> {
  const maxBytes = 1_048_576;
  const tooLarge = "DexScreener returned an oversized response.";
  if (Number(response.headers.get("content-length")) > maxBytes) throw new Error(tooLarge);
  if (!response.body) throw new Error("DexScreener returned an empty response.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error(tooLarge);
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("DexScreener did not return valid JSON.");
    throw error;
  } finally {
    reader.releaseLock();
  }
}

/** Public token lookup. The only user-supplied portion of the request is a validated mint. */
export async function fetchMarket(mint: string, signal?: AbortSignal): Promise<Market> {
  if (!validMint(mint)) throw new Error("Enter the full Solana mint address in Base58.");
  if (signal?.aborted) throw new DOMException("Lookup cancelled.", "AbortError");
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, 10_000);
  const get = (endpoint: "token-pairs" | "tokens") =>
    fetch("https://api.dexscreener.com/" + endpoint + "/v1/solana/" + mint, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  try {
    let response = await get("token-pairs");
    if (response.status === 404) {
      await response.body?.cancel();
      response = await get("tokens");
    }
    if (response.status === 429) throw new Error("DexScreener rate limit reached. Try again later.");
    if (!response.ok) throw new Error(`DexScreener is unavailable (HTTP ${response.status}).`);
    const rows = await readJson(response);
    return normalizeMarket(mint, rows, new Date().toISOString());
  } catch (error) {
    if (signal?.aborted) throw new DOMException("Lookup cancelled.", "AbortError");
    if (controller.signal.aborted) throw new Error("DexScreener timed out. Try again.");
    if (error instanceof TypeError) throw new Error("Could not reach DexScreener. Check your connection.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}
