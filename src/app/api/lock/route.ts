import { lockQuery, LockError, readLock } from "@/lib/server/lpLock";
import { verifiedConnection } from "@/lib/server/mint";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const query = lockQuery(new URL(request.url).searchParams);
    const connection = await verifiedConnection("mainnet-beta");
    return Response.json(await readLock(connection, query), { headers });
  } catch (error) {
    if (error instanceof LockError)
      return Response.json({ error: error.message }, { status: error.status, headers });
    return Response.json(
      { error: "Unable to confirm the finalized Solana mainnet snapshot. Try again later." },
      { status: 503, headers },
    );
  }
}
