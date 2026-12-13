import { NextResponse } from "next/server";
import { openingFeed } from "@/lib/launchMarkets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await openingFeed(), {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30" },
    });
  } catch {
    return NextResponse.json(
      { error: "Recent pool data is temporarily unavailable. Try again in a minute." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
