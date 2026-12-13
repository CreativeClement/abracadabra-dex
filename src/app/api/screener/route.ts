import { NextRequest, NextResponse } from "next/server";
import {
  SCREENER_TIMEFRAMES,
  type ScreenerResponse,
  type ScreenerRow,
  type ScreenerTimeframe,
} from "@/lib/screener";

import { fetchScreenerPage, invalidAddressQuery } from "@/lib/screenerProviders";

export const runtime = "nodejs";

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
  if (
    !SCREENER_TIMEFRAMES.includes(timeframe as ScreenerTimeframe) ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 10
  ) {
    return NextResponse.json({ error: "Invalid timeframe or page" }, { status: 400 });
  }
  const validSorts = ["trending", "mcap", "volume", "liquidity", "change_24h", "newest"];
  if (!validSorts.includes(sort)) {
    return NextResponse.json(
      { error: "This sort needs an Abracadabra indexer that is not live yet" },
      { status: 422 },
    );
  }
  if (params.has("min_holders") || params.has("max_bundle_pct") || params.get("hide_bundled") === "true") {
    return NextResponse.json(
      { error: "Holder and bundle filters are unavailable until an on-chain holder indexer is verified" },
      { status: 422 },
    );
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

  const search = (params.get("search") ?? "").trim();
  if (search.length > 100) return NextResponse.json({ error: "Search is too long" }, { status: 400 });
  const source = params.get("source") ?? "auto";
  if (source !== "auto" && source !== "geckoterminal" && source !== "dexscreener") {
    return NextResponse.json({ error: "Unsupported market source" }, { status: 400 });
  }
  if (invalidAddressQuery(search)) {
    return NextResponse.json(
      { error: "Enter an exact 32-byte Solana mint or pool address in Base58." },
      { status: 400 },
    );
  }
  const venues = new Set(
    [...params.getAll("venues[]"), ...(params.get("venues") ?? "").split(",")]
      .map((value) => value.trim())
      .filter(Boolean),
  );

  try {
    const result = await fetchScreenerPage({
      search,
      timeframe: timeframe as ScreenerTimeframe,
      page,
      source,
    });
    const { rows } = result;

    const venueCounts = rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.venueId] = (acc[row.venueId] ?? 0) + 1;
      return acc;
    }, Object.create(null));
    const filtered = rows.filter((row) => {
      if (venues.size > 0 && !venues.has(row.venueId)) return false;
      if (minMcap !== null && (row.marketCapUsd === null || row.marketCapUsd < minMcap)) return false;
      if (maxMcap !== null && (row.marketCapUsd === null || row.marketCapUsd > maxMcap)) return false;
      if (minLiq !== null && (row.liquidityUsd === null || row.liquidityUsd < minLiq)) return false;
      if (maxLiq !== null && (row.liquidityUsd === null || row.liquidityUsd > maxLiq)) return false;
      if (minVol !== null && (row.volumeUsd === null || row.volumeUsd < minVol)) return false;
      if (minTxns !== null && (row.txns === null || row.txns < minTxns)) return false;
      if (
        maxAgeHours !== null &&
        (!row.createdAt || Date.now() - Date.parse(row.createdAt) > maxAgeHours * 3_600_000)
      )
        return false;
      return true;
    });
    const numericKey: Record<string, keyof ScreenerRow> = {
      mcap: "marketCapUsd",
      volume: "volumeUsd",
      liquidity: "liquidityUsd",
      change_24h: "change24hPct",
    };
    if (sort === "newest")
      filtered.sort(
        (a, b) =>
          (b.createdAt ? Date.parse(b.createdAt) : -Infinity) -
          (a.createdAt ? Date.parse(a.createdAt) : -Infinity),
      );
    else if (numericKey[sort])
      filtered.sort(
        (a, b) => Number(b[numericKey[sort]] ?? -Infinity) - Number(a[numericKey[sort]] ?? -Infinity),
      );
    const body: ScreenerResponse = {
      ...result,
      rows: filtered,
      asOf: new Date().toISOString(),
      page,
      timeframe: timeframe as ScreenerTimeframe,
      venueCounts,
    };
    return NextResponse.json(body, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" },
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 });
  }
}
