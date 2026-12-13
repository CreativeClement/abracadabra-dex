"use client";

import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { formatUnits, type Draft, type MintInfo } from "@/lib/profile";
import type { Order } from "@/lib/server/checkout";

type Quote = {order: Order; tag:string; message:string|null; transaction:string|null};
type Pending = {quote:Quote; signature:string; draft:Draft};
const usdc = new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");

async function post(action:string,body:unknown) {
  const res = await fetch("/api/profile/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Staging service unavailable.");
  return result;
}
export function ProfileCheckout({info,draft}:{info:MintInfo;draft:Draft}) {
  const {connection} = useConnection();
  const {publicKey,signMessage,signTransaction} = useWallet();
  const [active,setActive] = useState(false);
  const [quote,setQuote] = useState<Quote|null>(null);
  const [pending,setPending] = useState<Pending|null>(null);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  const [published,setPublished] = useState(false);
  const key = "abra-profile-receipt:"+info.mint;
  useEffect(()=>{
    if(info.network !== "devnet") return;
    let alive=true;
    fetch("/api/profile/status").then(r=>r.json()).then(data=>{if(alive)setActive(data.devnet === true)}).catch(()=>{});
    try { const item=localStorage.getItem(key); if(item) setPending(JSON.parse(item)); } catch { /* storage may be unavailable */ }
    return ()=>{alive=false};
  },[info.network,key]);
  useEffect(()=>{setQuote(null);setStatus("");setPublished(false)},[draft,publicKey]);
  const run = async (work:()=>Promise<void>)=>{
    setBusy(true);setStatus("");
    try { await work(); } catch(e) { setStatus(e instanceof Error ? e.message : "Could not complete request."); }
    finally {setBusy(false)}
  };
  async function reconcile(receipt:Pending) {
    const result = await post("verify",{order:receipt.quote.order,tag:receipt.quote.tag,signature:receipt.signature,draft:receipt.draft});
    if(result.status === "pending"){setStatus("Waiting for finalization. Check again without paying twice.");return}
    if(!["published","already-confirmed","superseded"].includes(result.status)) throw Error("Could not confirm the profile.");
    setPending(null);setQuote(null);setPublished(true);
    setStatus(result.status === "superseded" ? "A newer profile is already published." : "Devnet profile confirmed.");
    localStorage.removeItem(key);
  }
  async function authorize() {
    if(!quote || !publicKey || quote.order.editor !== publicKey.toBase58() || quote.order.mint !== info.mint ||
      quote.order.network !== "devnet" || Date.now() >= quote.order.expires ||
      await connection.getGenesisHash() !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") throw Error("Request a fresh Devnet quote.");
    const o = quote.order;
    let signature: string;
    if (o.method === "FREE") {
      const message = ["Abracadabra Devnet profile update","Free native profile",o.mint,o.editor,o.reference,o.digest,new Date(o.expires).toISOString()].join("\n");
      if (!signMessage || message !== quote.message || info.creator !== o.editor) throw Error("Creator signature unavailable.");
      signature = Buffer.from(await signMessage(new TextEncoder().encode(message))).toString("base64");
    } else {
      if (!signTransaction || o.method !== draft.method || !quote.transaction || o.recipient !== process.env.NEXT_PUBLIC_ABRA_DEVNET_TREASURY)
        throw Error("Staging recipient or wallet could not be confirmed.");
      const to = new PublicKey(o.recipient);
      const ix = o.method === "SOL" ? SystemProgram.transfer({fromPubkey:publicKey,toPubkey:to,lamports:BigInt(o.amount)})
        : createTransferCheckedInstruction(getAssociatedTokenAddressSync(usdc,publicKey),usdc,getAssociatedTokenAddressSync(usdc,to),publicKey,BigInt(o.amount),6);
      ix.keys.push({pubkey:new PublicKey(o.reference),isWritable:false,isSigner:false});
      const tx = new Transaction({feePayer:publicKey,recentBlockhash:o.blockhash}).add(ix);
      const expected = tx.serializeMessage();
      if(!expected.equals(Transaction.from(Buffer.from(quote.transaction,"base64")).serializeMessage())) throw Error("Quote mismatch.");
      const signed = await signTransaction(tx);
      if (!expected.equals(signed.serializeMessage()) || Date.now() >= o.expires) throw Error("Transaction changed or expired.");
      signature = await connection.sendRawTransaction(signed.serialize(),{skipPreflight:false});
    }
    const receipt={quote,signature,draft};
    setPending(receipt);
    try {localStorage.setItem(key,JSON.stringify(receipt))} catch {setStatus("Keep this page open until confirmation.")}
    await reconcile(receipt);
  }
  if(!active) return <p className="text-sm text-amber-200">Checkout and publication are unavailable. You can save or download this draft.</p>;
  const eligible = publicKey?.toBase58() === info.editor && draft.method !== "ABRA" && !draft.spotlight && !draft.cto;
  return <div className="space-y-3 text-sm">
    {pending ? <><p className="break-all">Submitted · {pending.signature}</p><button disabled={busy} className="profile-primary" onClick={()=>run(()=>reconcile(pending))}>Check confirmation</button></>
      : published ? <a className="text-launch-cyan" href={"/api/profile/published?mint="+info.mint}>View Devnet profile</a>
      : !eligible ? <p>Devnet base profiles require the listed editor wallet. Add-ons and $ABRA are unavailable.</p>
      : quote ? <div className="space-y-2"><p className="break-all">{quote.order.method === "FREE" ? "Free creator update" : formatUnits(quote.order.amount,quote.order.method === "SOL"?9:6)+" test "+quote.order.method+" to "+quote.order.recipient}</p>
      <p>Devnet only · expires {new Date(quote.order.expires).toLocaleTimeString()}</p>
      <button className="profile-primary" disabled={busy} onClick={()=>run(authorize)}>Sign Devnet update</button> <button disabled={busy} onClick={()=>setQuote(null)}>Cancel</button></div>
      : <button className="profile-primary" disabled={busy} onClick={()=>run(async()=>setQuote(await post("quote",{mint:info.mint,editor:publicKey?.toBase58(),draft})))}>Request Devnet quote</button>}
    <p role="status">{busy?"Checking Devnet…":status}</p>
  </div>;
}
