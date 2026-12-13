import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { PublicKey, SystemProgram, Transaction, type Connection, type VersionedTransactionResponse } from "@solana/web3.js";
import { createTransferCheckedInstruction, getAssociatedTokenAddressSync, unpackAccount } from "@solana/spl-token";
import { artPrefix, fields, isAddress, linkError, readDraft, totalUsd, type Draft, type MintInfo, type Profile } from "../profile";
import { ProfileError, validateArt } from "./art";
import { loadMint } from "./mint";
import { getQuery, recordProfile } from "./receipts";

export const devUsdc = new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
const solFeed = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
export type Order = {
  network: "devnet"; mint: string; editor: string; reference: string; digest: string;
  method: "SOL" | "USDC" | "FREE"; amount: string; recipient: string;
  issued: number; expires: number; blockhash: string; slot: number;
};
function settings() {
  const key = process.env.ABRA_DEVNET_QUOTE_SECRET;
  if (process.env.ABRA_DEVNET_PROFILES !== "enabled" || !key || key.length < 32 || !process.env.ABRA_DEVNET_DATABASE_URL)
    throw new ProfileError("Devnet checkout is unavailable.");
  return key;
}
export function enabled() {
  try { settings(); return true; } catch { return false; }
}
export function checkEditor(info: MintInfo, payer: string) {
  if (info.network !== "devnet" || !info.editor || info.editor !== payer || !PublicKey.isOnCurve(new PublicKey(payer)))
    throw new ProfileError("This wallet is not the supported profile editor on Devnet.");
}

export function solLamports(usd: number, feed: {id:string;price:{price:string;conf:string;expo:number;publish_time:number}}, now: number) {
  const p = feed?.price;
  if (feed?.id !== solFeed || !p || !Number.isSafeInteger(p.publish_time) || !Number.isInteger(p.expo) ||
      p.expo < -16 || p.expo > 0 || now - p.publish_time > 60 || p.publish_time > now + 5 ||
      !/^\d{1,20}$/.test(p.price) || !/^\d{1,20}$/.test(p.conf) ||
      BigInt(p.price) <= 0n || BigInt(p.conf) * 100n > BigInt(p.price))
    throw new ProfileError("A current SOL price is unavailable.");
  const price = BigInt(p.price);
  const units = (BigInt(usd) * 10n ** BigInt(9 - p.expo) + price - 1n) / price;
  if (units > 18446744073709551615n) throw new ProfileError("Invalid quote.");
  return units;
}

async function solPrice(usd: number) {
  const apiKey = process.env.PYTH_API_KEY;
  if (!apiKey) throw new ProfileError("SOL pricing is unavailable. Select Devnet USDC.");
  const response = await fetch("https://pyth.dourolabs.app/hermes/v2/updates/price/latest?ids%5B%5D="+solFeed, {
    headers:{Authorization:"Bearer "+apiKey}, redirect:"error",
    cache:"no-store", signal:AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new ProfileError("Price feed unavailable.");
  return solLamports(usd,(await response.json()).parsed?.[0],Math.floor(Date.now()/1000));
}

export function payment(order: Order) {
  const payer = new PublicKey(order.editor), treasury = new PublicKey(order.recipient);
  const instruction = order.method === "SOL"
    ? SystemProgram.transfer({fromPubkey:payer,toPubkey:treasury,lamports:BigInt(order.amount)})
    : createTransferCheckedInstruction(getAssociatedTokenAddressSync(devUsdc,payer),devUsdc,
        getAssociatedTokenAddressSync(devUsdc,treasury),payer,BigInt(order.amount),6);
  instruction.keys.push({pubkey:new PublicKey(order.reference),isSigner:false,isWritable:false});
  return new Transaction({feePayer:payer,recentBlockhash:order.blockhash}).add(instruction);
}

export function challenge(order: Order) {
  return ["Abracadabra Devnet profile update","Free native profile",order.mint,order.editor,
    order.reference,order.digest,new Date(order.expires).toISOString()].join("\n");
}
export function validFreeSignature(order: Order, signature: string, now: number) {
  if (order.method !== "FREE" || now > order.expires || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
  const publicKey = createPublicKey({format:"der", type:"spki", key: Buffer.concat([
    Buffer.from("302a300506032b6570032100","hex"),new PublicKey(order.editor).toBuffer(),
  ])});
  return verify(null,Buffer.from(challenge(order)),publicKey,Buffer.from(signature,"base64"));
}
export function validPayment(order: Order, signature: string, result: VersionedTransactionResponse | null) {
  if (!result?.meta || result.meta.err !== null || order.method === "FREE" || result.version === 0 ||
      result.slot < order.slot || !result.blockTime || result.blockTime * 1000 > order.expires ||
      result.blockTime * 1000 < order.issued - 15_000 || result.transaction.signatures[0] !== signature) return false;
  // Match the entire legacy transaction message, including payer, token accounts,
  // amount, treasury, reference, blockhash and instruction count.
  return payment(order).serializeMessage().equals(Buffer.from(result.transaction.message.serialize()));
}

export async function checkedProfile(input: unknown) {
  let draft: Draft;
  try { draft = readDraft(input); } catch { throw new ProfileError("Invalid profile."); }
  if (!draft.description.trim() || draft.cto || draft.spotlight || draft.method === "ABRA")
    throw new ProfileError("Select a base SOL or USDC profile with a description. Add-ons and ABRA are unavailable.");
  const {method, spotlight, cto, ...profile} = draft;
  for (const field of fields) {
    const raw = profile[field];
    if (linkError(field,raw)) throw new ProfileError("Invalid profile link.");
    if ((field === "logo" || field === "banner") && raw) {
      if (!raw.startsWith(artPrefix)) throw new ProfileError("Use uploaded artwork for publication.");
      profile[field] = await validateArt(Buffer.from(raw.slice(artPrefix.length),"base64"),field);
    }
  }
  // Bind the submitted bytes, independent of any change in WebP encoder version.
  const digest = createHash("sha256").update(JSON.stringify(draft)).digest("hex");
  return {profile:profile as Profile, method, digest};
}

async function checkRecipient(connection: Connection, order: Order) {
  const treasury = new PublicKey(order.recipient);
  if (!PublicKey.isOnCurve(treasury) || order.editor === order.recipient || treasury.equals(PublicKey.default))
    throw new ProfileError("Invalid staging treasury.");
  const usd = order.method === "USDC";
  const address = usd ? getAssociatedTokenAddressSync(devUsdc,treasury) : treasury;
  const account = await connection.getAccountInfo(address, "finalized");
  if (!account || account.executable) throw new ProfileError("Treasury account is unavailable.");
  if (usd) {
    const parsed = unpackAccount(address,account);
    if (!parsed.owner.equals(treasury) || !parsed.mint.equals(devUsdc) || parsed.isFrozen || !parsed.isInitialized)
      throw new ProfileError("Invalid USDC recipient.");
  } else if (!account.owner.equals(SystemProgram.programId) || account.data.length)
    throw new ProfileError("Invalid SOL recipient.");
}

export function seal(order: Order, key: string) {
  return createHmac("sha256",key).update(JSON.stringify(order)).digest("hex");
}
export function authenticated(order: Order, tag: string, key: string) {
  return typeof tag === "string" && /^[a-f0-9]{64}$/.test(tag) &&
    timingSafeEqual(Buffer.from(tag,"hex"),Buffer.from(seal(order,key),"hex"));
}

export async function quote(body: {mint:string;editor:string;draft:unknown}) {
  const key = settings();
  if (!isAddress(body.mint) || !isAddress(body.editor)) throw new ProfileError("Invalid address.");
  const {digest,method} = await checkedProfile(body.draft);
  const {info,connection} = await loadMint("devnet",body.mint);
  checkEditor(info,body.editor);
  const db = getQuery();
  await db("SELECT p.mint FROM abra_staging.profiles p JOIN abra_staging.receipts r USING(reference) LIMIT 0",[]);
  const usd = totalUsd(method,!!info.creator,false,false);
  const treasury = process.env.ABRA_DEVNET_TREASURY || "";
  if (usd && !isAddress(treasury)) throw new ProfileError("No staging treasury configured.");
  const amount = !usd ? 0n : method === "SOL" ? await solPrice(usd) : BigInt(usd)*1_000_000n;
  const issued = Date.now();
  const order: Order = {
    network:"devnet", mint:info.mint, editor:body.editor, reference:new PublicKey(randomBytes(32)).toBase58(),
    digest, method:!usd ? "FREE" : method === "USDC" ? "USDC" : "SOL", amount:String(amount), recipient:usd ? treasury : "",
    issued, expires:issued+90_000, blockhash:usd ? (await connection.getLatestBlockhash("finalized")).blockhash : "", slot:info.slot,
  };
  if (usd) await checkRecipient(connection,order);
  return {order, tag:seal(order,key), message:usd ? null : challenge(order),
    transaction:usd ? payment(order).serialize({requireAllSignatures:false}).toString("base64") : null};
}

export async function fulfill(body: {order:Order;tag:string;signature:string;draft:unknown}) {
  const key = settings();
  const {order,tag,signature} = body;
  if (!order || !authenticated(order,tag,key) || order.network !== "devnet" || typeof signature !== "string")
    throw new ProfileError("Invalid signed quote.");
  const {profile,digest,method} = await checkedProfile(body.draft);
  if (digest !== order.digest || (order.method !== "FREE" && method !== order.method)) throw new ProfileError("Draft changed. Request another quote.");
  const {info,connection} = await loadMint("devnet",order.mint);
  checkEditor(info,order.editor);
  if (order.method === "FREE") {
    if (info.creator !== order.editor || !validFreeSignature(order,signature,Date.now()))
      throw new ProfileError("Free profile authorization is invalid or expired.");
  } else {
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)) throw new ProfileError("Invalid transaction signature.");
    const result = await connection.getTransaction(signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
    if (!result) return {status:"pending"};
    if (!validPayment(order,signature,result)) throw new ProfileError("Payment could not be matched to this quote.");
  }
  return {status:await recordProfile(getQuery(),{...order,signature},profile)};
}
