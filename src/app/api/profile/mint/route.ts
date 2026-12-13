import { isAddress } from "@/lib/profile";
import { loadMint, MintError } from "@/lib/server/mint";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const mint = params.get("mint") || "";
  const network = params.get("network");
  if (!isAddress(mint) || (network !== "devnet" && network !== "mainnet-beta"))
    return Response.json({ error: "Enter a Solana mint and select a network." }, {status:400});
  try {
    const { info } = await loadMint(network, mint);
    return Response.json(info, {headers: {"Cache-Control":"public, max-age=15, s-maxage=30"}});
  } catch (err) {
    if (err instanceof MintError) return Response.json({error:err.message},{status:422});
    return Response.json({error:"Solana could not confirm this mint right now. Retry in a moment."},{status:503});
  }
}
