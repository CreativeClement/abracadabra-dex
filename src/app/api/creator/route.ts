import { CreatorError, readCreatorRecord, type CreatorRecord } from "@/lib/server/creatorRecord";
export const runtime = "nodejs";

const inflight = new Map<string, Promise<CreatorRecord>>();

export async function GET(request: Request) {
  const wallet = (new URL(request.url).searchParams.get("wallet") ?? "").trim();
  try {
    let pending = inflight.get(wallet);
    if (!pending) {
      if (inflight.size >= 4) throw new CreatorError(429, "Creator history is busy. Retry shortly.");
      pending = readCreatorRecord(wallet).finally(() => inflight.delete(wallet));
      inflight.set(wallet, pending);
    }
    const result = await pending;
    return Response.json(result, {
      headers: { "Cache-Control": result.unavailable ? "no-store" : "public, max-age=15, s-maxage=45" },
    });
  } catch (error) {
    const status = error instanceof CreatorError ? error.status : 503;
    const message =
      error instanceof CreatorError ? error.message : "Mainnet history could not be checked right now.";
    return Response.json(
      { error: message },
      {
        status,
        headers: { "Cache-Control": "no-store", ...(status === 429 ? { "Retry-After": "30" } : {}) },
      },
    );
  }
}
