import { NextResponse } from "next/server";
import { getRaises } from "@/lib/server/raises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    return NextResponse.json(await getRaises(), { headers });
  } catch {
    return NextResponse.json(
      { error: "Current MetaDAO raises are temporarily unavailable." },
      { status: 502, headers },
    );
  }
}
