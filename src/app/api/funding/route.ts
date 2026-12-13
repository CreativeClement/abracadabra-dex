import { NextResponse } from "next/server";
import { fundingFeed } from "@/lib/server/genesisSales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const feed = await fundingFeed();
    return NextResponse.json(feed, {
      headers: { "Cache-Control": feed.warning ? "public, s-maxage=10" : "public, s-maxage=30, stale-while-revalidate=15" },
    });
  } catch {
    return NextResponse.json(
      { error: "Metaplex Genesis listings are unavailable. Try again shortly." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
