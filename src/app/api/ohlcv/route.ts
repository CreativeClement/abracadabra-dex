import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const pool = request.nextUrl.searchParams.get("pool") ?? "";
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(pool)) {
    return NextResponse.json({ error: "Invalid Solana pool address" }, { status: 400 });
  }
  const endpoint = `https://api.geckoterminal.com/api/v2/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&limit=60&currency=usd`;
  try {
    const upstream = await fetch(endpoint, {
      headers: { Accept: "application/json;version=20230203" },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) throw new Error(`Chart provider returned ${upstream.status}`);
    const payload = await upstream.json() as { data?: { attributes?: { ohlcv_list?: unknown } } };
    const list = payload.data?.attributes?.ohlcv_list;
    if (!Array.isArray(list)) throw new Error("Chart provider returned no candles");
    const candles = list.flatMap((item: unknown) => {
      if (!Array.isArray(item) || item.length < 5) return [];
      const [time, open, high, low, close] = item.map(Number);
      if (![time, open, high, low, close].every((value) => Number.isFinite(value) && value > 0)) return [];
      return [{ time, open, high, low, close }];
    }).sort((a, b) => a.time - b.time);
    return NextResponse.json({ pool, candles, source: "geckoterminal", asOf: new Date().toISOString() }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60" } });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 });
  }
}
