import { NextResponse } from "next/server";
import { earnRows, type EarnFeed } from "@/lib/earn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The provider's global feed exceeds Next's 2 MB fetch cache limit.
// Keep only the normalized Solana subset and coalesce simultaneous refreshes.
let current: EarnFeed | undefined;
let pending: Promise<EarnFeed> | undefined;
async function read(): Promise<EarnFeed> {
  const response = await fetch("https://yields.llama.fi/pools", {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(14000),
  });
  if (!response.ok) throw new Error("Yield data unavailable");
  const rows = earnRows(await response.json());
  if (!rows.length) throw new Error("No eligible markets returned");
  return { retrieved: new Date().toISOString(), rows };
}

export async function GET() {
  try {
    if (!current || Date.now() - Date.parse(current.retrieved) >= 300000) {
      pending ??= read().finally(() => {
        pending = undefined;
      });
      current = await pending;
    }
    return NextResponse.json(current, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { error: "Unable to retrieve the DefiLlama pool feed." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
