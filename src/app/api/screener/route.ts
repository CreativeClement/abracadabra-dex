import { NextRequest, NextResponse } from "next/server";
import { SCREENER_TIMEFRAMES, type ScreenerResponse, type ScreenerRow, type ScreenerTimeframe } from "@/lib/screener";

export const runtime = "nodejs";

type Resource = { id: string; type: string; attributes?: Record<string, unknown> };
type Pool = Resource & { relationships?: Record<string, { data?: { id?: string } }> };

const numberOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const text = (value: unknown): string => typeof value === "string" ? value : "";

function paramNumber(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (raw === null || raw === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${key} must be a nonnegative number`);
  return parsed;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const timeframe = params.get("timeframe") ?? "24h";
  const sort = params.get("sort") ?? "trending";
  const page = Number(params.get("page") ?? "1");
  if (!SCREENER_TIMEFRAMES.includes(timeframe as ScreenerTimeframe) || !Number.isInteger(page) || page < 1 || page > 10) {
    return NextResponse.json({ error: "Invalid timeframe or page" }, { status: 400 });
  }
  const validSorts = ["trending", "mcap", "volume", "liquidity", "change_24h", "newest"];
  if (!validSorts.includes(sort)) {
    return NextResponse.json({ error: "This sort needs an Abracadabra indexer that is not live yet" }, { status: 422 });
  }
  if (params.has("min_holders") || params.has("max_bundle_pct") || params.get("hide_bundled") === "true") {
    return NextResponse.json({ error: "Holder and bundle filters are unavailable until an on-chain holder indexer is verified" }, { status: 422 });
  }

  let minMcap: number | null;
  let maxMcap: number | null;
  let minLiq: number | null;
  let maxLiq: number | null;
  let minVol: number | null;
  let minTxns: number | null;
  let maxAgeHours: number | null;
  try {
    minMcap = paramNumber(params, "min_mcap");
    maxMcap = paramNumber(params, "max_mcap");
    minLiq = paramNumber(params, "min_liq");
    maxLiq = paramNumber(params, "max_liq");
    minVol = paramNumber(params, "min_vol");
    minTxns = paramNumber(params, "min_txns");
    maxAgeHours = paramNumber(params, "max_age_hours");
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }

  // Solana addresses are case-sensitive base58 strings.
  const search = (params.get("search") ?? "").trim();
  if (search.length > 100) return NextResponse.json({ error: "Search is too long" }, { status: 400 });
  const venues = new Set([
    ...params.getAll("venues[]"),
    ...(params.get("venues") ?? "").split(","),
  ].map((value) => value.trim()).filter(Boolean));

  const endpoint = new URL(search
    ? "https://api.geckoterminal.com/api/v2/search/pools"
    : "https://api.geckoterminal.com/api/v2/networks/solana/trending_pools");
  if (search) {
    endpoint.searchParams.set("query", search);
    endpoint.searchParams.set("network", "solana");
  } else {
    endpoint.searchParams.set("duration", timeframe);
  }
  endpoint.searchParams.set("include", "base_token,dex");
  endpoint.searchParams.set("page", String(page));

  try {
    const upstream = await fetch(endpoint, {
      headers: { Accept: "application/json;version=20230203" },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) throw new Error(`Market data provider returned ${upstream.status}`);
    const payload = await upstream.json() as { data?: Pool[]; included?: Resource[] };
    if (!Array.isArray(payload.data)) throw new Error("Market data provider returned an invalid response");
    const included = new Map((payload.included ?? []).map((item) => [item.id, item]));
    const rows: ScreenerRow[] = payload.data.map((pool): ScreenerRow => {
      const attributes = pool.attributes ?? {};
      const base = included.get(pool.relationships?.base_token?.data?.id ?? "");
      const dexId = pool.relationships?.dex?.data?.id ?? "unknown";
      const dex = included.get(dexId);
      const changes = (attributes.price_change_percentage ?? {}) as Record<string, unknown>;
      const volumes = (attributes.volume_usd ?? {}) as Record<string, unknown>;
      const transactions = (attributes.transactions ?? {}) as Record<string, { buys?: number; sells?: number }>;
      const period = timeframe === "5m" ? "m5" : timeframe === "1h" ? "h1" : timeframe === "6h" ? "h6" : "h24";
      const counts = transactions[period];
      return {
        poolAddress: text(attributes.address),
        mintAddress: text(base?.attributes?.address),
        name: text(base?.attributes?.name) || text(attributes.name).split(" / ")[0],
        symbol: text(base?.attributes?.symbol) || "?",
        imageUrl: null,
        venueId: dexId,
        venueName: text(dex?.attributes?.name) || dexId,
        priceUsd: numberOrNull(attributes.base_token_price_usd),
        marketCapUsd: numberOrNull(attributes.market_cap_usd),
        liquidityUsd: numberOrNull(attributes.reserve_in_usd),
        volumeUsd: numberOrNull(volumes[period]),
        changePct: numberOrNull(changes[period]),
        change24hPct: numberOrNull(changes.h24),
        txns: counts ? Number(counts.buys ?? 0) + Number(counts.sells ?? 0) : null,
        createdAt: text(attributes.pool_created_at) || null,
        holders: null,
        bundleHoldPct: null,
        sybilScore: null,
        isAbraNative: false,
        isVerified: false,
      };
    }).filter((row) => row.poolAddress && row.mintAddress);

    const venueCounts = rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.venueId] = (acc[row.venueId] ?? 0) + 1;
      return acc;
    }, {});
    const filtered = rows.filter((row) => {
      if (venues.size > 0 && !venues.has(row.venueId)) return false;
      if (minMcap !== null && (row.marketCapUsd === null || row.marketCapUsd < minMcap)) return false;
      if (maxMcap !== null && (row.marketCapUsd === null || row.marketCapUsd > maxMcap)) return false;
      if (minLiq !== null && (row.liquidityUsd === null || row.liquidityUsd < minLiq)) return false;
      if (maxLiq !== null && (row.liquidityUsd === null || row.liquidityUsd > maxLiq)) return false;
      if (minVol !== null && (row.volumeUsd === null || row.volumeUsd < minVol)) return false;
      if (minTxns !== null && (row.txns === null || row.txns < minTxns)) return false;
      if (maxAgeHours !== null && (!row.createdAt || Date.now() - Date.parse(row.createdAt) > maxAgeHours * 3_600_000)) return false;
      return true;
    });
    const numericKey: Record<string, keyof ScreenerRow> = { mcap: "marketCapUsd", volume: "volumeUsd", liquidity: "liquidityUsd", change_24h: "change24hPct" };
    if (sort === "newest") filtered.sort((a, b) => Date.parse(b.createdAt ?? "0") - Date.parse(a.createdAt ?? "0"));
    else if (numericKey[sort]) filtered.sort((a, b) => Number(b[numericKey[sort]] ?? -Infinity) - Number(a[numericKey[sort]] ?? -Infinity));
    const body: ScreenerResponse = {
      rows: filtered,
      source: "geckoterminal",
      asOf: new Date().toISOString(),
      page,
      timeframe: timeframe as ScreenerTimeframe,
      venueCounts,
      coverage: search ? "public-search-page" : "public-trending-page",
    };
    return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 });
  }
}
