import { PublicKey, type Transaction } from "@solana/web3.js";
import { Buffer } from "buffer";
import bs58 from "bs58";
import { buildNativeMint, type NativeMintInput, type NativeMintPlan, type NativeMintTerms } from "./nativeMint";
import { validAddress } from "./solanaAddress";

export type Quote = {
  creator: string;
  input: NativeMintInput;
  terms: NativeMintTerms;
  seed: string;
  mint: string;
  ata: string;
};
export type Receipt = { quote: Quote; signature: string };
export type Outcome = { state: "pending" | "finalized" | "failed" | "unknown"; message: string };

export function quoteFor(plan: NativeMintPlan): Quote {
  const { name, symbol, uri, supply, decimals } = plan.input;
  const { blockhash, lastValidBlockHeight, mintRent, ataRent, fee } = plan;
  return {
    creator: plan.creator.toBase58(),
    mint: plan.mint.toBase58(),
    ata: plan.ata.toBase58(),
    seed: plan.seed,
    input: { name, symbol, uri, supply, decimals },
    terms: { blockhash, lastValidBlockHeight, mintRent, ataRent, fee },
  };
}

// The request and the response are both untrusted. Derive every instruction
// from typed inputs instead of accepting a serialized transaction from either.
export async function reconstruct(quote: Quote) {
  if (!quote || !validAddress(quote.creator) || !quote.terms) throw Error("Invalid launch details.");
  const plan = await buildNativeMint(new PublicKey(quote.creator), quote.input, quote.seed, quote.terms);
  if (plan.mint.toBase58() !== quote.mint || plan.ata.toBase58() !== quote.ata)
    throw Error("Token addresses changed. Review again.");
  return plan;
}

export function walletSignature(signed: Transaction, expected: Uint8Array) {
  if (
    !signed.signature ||
    signed.signatures.length !== 1 ||
    !Buffer.from(expected).equals(signed.serializeMessage()) ||
    !signed.verifySignatures()
  ) {
    throw Error("The wallet changed the launch or returned an invalid signature. Nothing was submitted.");
  }
  return bs58.encode(signed.signature);
}

export async function signedPlan({ quote, signature }: Receipt) {
  if (typeof signature !== "string" || signature.length > 88 || signature.length < 64)
    throw Error("Invalid signature.");
  const plan = await reconstruct(quote);
  plan.transaction.addSignature(plan.creator, Buffer.from(bs58.decode(signature)));
  if (!plan.transaction.verifySignatures()) throw Error("Signature does not authorize this launch.");
  return plan;
}
