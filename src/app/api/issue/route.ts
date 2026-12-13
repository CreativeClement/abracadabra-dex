import { PublicKey } from "@solana/web3.js";
import { prepareNativeMint, simulateNativeMint, validateNativeMint, verifyNativeMint } from "@/lib/nativeMint";
import { quoteFor, signedPlan, type Outcome, type Receipt } from "@/lib/issuance";
import { verifiedConnection } from "@/lib/server/mint";
import { validAddress } from "@/lib/solanaAddress";

export const runtime = "nodejs";
export const maxDuration = 30;
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => reply({ error }, status);
const outcome = (state: Outcome["state"], message: string) => reply({ state, message });

async function requestBody(req: Request) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    !req.body ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    throw Error();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 4096) {
      await reader.cancel();
      throw Error();
    }
    chunks.push(value);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!body || typeof body !== "object") throw Error();
  return body;
}

export async function POST(req: Request) {
  let data;
  try {
    data = await requestBody(req);
  } catch {
    return fail("Expected a small JSON launch request.");
  }
  if (data.action === "prepare") {
    if (
      !validAddress(data.creator) ||
      !PublicKey.isOnCurve(data.creator) ||
      data.creator === PublicKey.default.toBase58()
    )
      return fail("Use a Solana signing wallet.");
    try {
      validateNativeMint(data.input);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Invalid token details.");
    }
    try {
      const connection = await verifiedConnection("mainnet-beta");
      const wallet = new PublicKey(data.creator);
      const [balance, plan] = await Promise.all([
        connection.getBalance(wallet, "confirmed"),
        prepareNativeMint(connection, wallet, data.input),
      ]);
      if (balance < plan.totalLamports)
        return fail(
          "Insufficient SOL for account rent and network fees. This launch needs " +
            (plan.totalLamports / 1e9).toFixed(9) +
            " SOL.",
          422,
        );
      await simulateNativeMint(connection, plan);
      return reply(quoteFor(plan));
    } catch {
      return fail(
        "Mainnet could not verify the token creation simulation. No signature was requested. Check the wallet balance and retry.",
        503,
      );
    }
  }
  if (data.action !== "submit" && data.action !== "status") return fail("Unknown launch operation.");
  const receipt = data.receipt as Receipt;
  const plan = await signedPlan(receipt).catch(() => null);
  if (!plan) return fail("The signature or token details do not match the fixed-supply launch.");
  try {
    const connection = await verifiedConnection("mainnet-beta");
    if (data.action === "submit") {
      // Only the reconstructed, single-signer issuance is relayed. The service
      // has no signing key and does not accept arbitrary instruction bytes.
      if (!(await connection.isBlockhashValid(plan.blockhash, { commitment: "confirmed" })).value)
        return fail("The launch expired before submission. Review again.", 409);
      const signature = await connection.sendRawTransaction(plan.transaction.serialize(), {
        skipPreflight: false,
        preflightCommitment: "confirmed",
        maxRetries: 2,
      });
      if (signature !== receipt.signature) throw Error("Signature mismatch");
      return outcome("pending", "Sent to Solana. Waiting for finalization.");
    }
    const status = (
      await connection.getSignatureStatuses([receipt.signature], { searchTransactionHistory: true })
    ).value[0];
    if (!status) {
      if (!(await connection.isBlockhashValid(plan.blockhash, { commitment: "confirmed" })).value)
        return outcome(
          "unknown",
          "The blockhash expired without a known receipt. Check the transaction and mint in Explorer before launching again.",
        );
      return outcome("pending", "Waiting for a mainnet receipt.");
    }
    if (status.confirmationStatus !== "finalized")
      return outcome("pending", "Waiting for Solana to finalize the transaction.");
    if (status.err)
      return outcome("failed", "Solana finalized a failed transaction. Network fees may still apply.");
    try {
      await verifyNativeMint(connection, plan);
    } catch {
      return outcome(
        "finalized",
        "Solana finalized the signed issuance. Current accounts could not be verified against the opening balances. Transfers and burns can change them. Check Explorer for the latest state.",
      );
    }
    return outcome(
      "finalized",
      "Supply, creator balance and revoked authorities verified on finalized Solana accounts.",
    );
  } catch {
    return fail("Cannot confirm the transaction yet. Check the receipt before trying another launch.", 503);
  }
}
