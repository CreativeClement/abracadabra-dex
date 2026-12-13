import { enabled, fulfill, quote } from "@/lib/server/checkout";
import { ProfileError, readBody } from "@/lib/server/art";
import { MintError } from "@/lib/server/mint";
import { getQuery } from "@/lib/server/receipts";
import { isAddress } from "@/lib/profile";

type Context = { params: Promise<{action:string}> };
function respond(data: unknown, status = 200) {
  return Response.json(data, {status, headers:{"Cache-Control":"no-store"}});
}
export async function POST(request: Request, context: Context) {
  const { action } = await context.params;
  if (!["quote","verify"].includes(action)) return respond({error:"Unknown operation."},404);
  if (!enabled()) return respond({error:"Devnet checkout is unavailable."},503);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return respond({error:"Expected JSON."},415);
  try {
    const body = JSON.parse((await readBody(request,3_100_000)).toString("utf8"));
    if (!body || typeof body !== "object") throw new ProfileError("Invalid request.");
    return respond(action === "quote" ? await quote(body) : await fulfill(body));
  } catch (error) {
    if (error instanceof ProfileError || error instanceof MintError) return respond({error:error.message},422);
    if (error instanceof SyntaxError) return respond({error:"Invalid JSON."},400);
    return respond({error:"Could not verify the request. Retry in a moment."},503);
  }
}

export async function GET(request: Request, context: Context) {
  const {action} = await context.params;
  if (action === "status") return respond({devnet:enabled()});
  if (action !== "published" || !enabled()) return respond({error:"Unavailable."},404);
  const mint = new URL(request.url).searchParams.get("mint") || "";
  if (!isAddress(mint)) return respond({error:"Invalid mint."},400);
  try {
    const rows = await getQuery()("SELECT mint,editor,profile,updated_at FROM abra_staging.profiles WHERE mint=$1",[mint]);
    return rows.length ? respond({network:"devnet",...rows[0]}) : respond({error:"No published profile."},404);
  } catch { return respond({error:"Storage unavailable."},503); }
}
