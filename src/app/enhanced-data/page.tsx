"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, Check, Search, Download, Trash2 } from "lucide-react";
import { SolanaWalletProvider } from "@/components/SolanaWalletProvider";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { ProfileArt } from "@/components/ProfileArt";
import { ProfilePreview, short } from "@/components/ProfilePreview";
import { ProfileCheckout } from "@/components/ProfileCheckout";
import { artPrefix, emptyDraft, fields, isAddress, linkError, links, socialKeys, totalUsd, type Draft, type MintInfo, type Network } from "@/lib/profile";
import { loadDrafts, removeDraft, saveDraft, type SavedDraft } from "@/lib/profileDrafts";

const networkLabel = (value:Network) => value === "devnet" ? "Devnet" : "Mainnet";
const unsaved = "Browser storage unavailable. Download a copy before leaving.";
const same = (row:SavedDraft, network:Network, mint:string) => row.network === network && row.mint === mint;

export default function EnhancedDataPage() {
  const [step,setStep] = useState(1);
  const [network,setNetwork] = useState<Network>("mainnet-beta");
  const [mint,setMint] = useState("");
  const [info,setInfo] = useState<MintInfo|null>(null);
  const [draft,setDraft] = useState<Draft>(emptyDraft);
  const [recent,setRecent] = useState<SavedDraft[]>([]);
  const [storage,setStorage] = useState("");
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [deleting,setDeleting] = useState(false);
  const sequence = useRef(0);
  const valid = isAddress(mint);
  const canReview = !!info && !!draft.description.trim() && fields.every(k=>!linkError(k,draft[k]));
  const native = !!info?.creator;
  const total = totalUsd(draft.method,native,draft.spotlight,draft.cto);

  function reset(net:Network,address:string) {
    sequence.current++;
    setNetwork(net);setMint(address);setInfo(null);setStep(1);setError("");setStorage("");
    setDraft(emptyDraft);setDeleting(false);
  }
  async function lookup(net:Network,address:string,rows:SavedDraft[]) {
    reset(net,address);
    const id = sequence.current;
    setLoading(true);
    const saved = rows.find(r=>same(r,net,address));
    if (saved) {setDraft(saved.draft);setStorage("Draft restored on this device");}
    try {
      const res = await fetch("/api/profile/mint?"+new URLSearchParams({mint:address,network:net}),{signal:AbortSignal.timeout(20000)});
      const data = await res.json();
      if (!res.ok || data.mint !== address || data.network !== net) throw Error(data.error || "Mint lookup failed.");
      if (id !== sequence.current) return;
      setInfo(data);setStep(2);
      window.history.replaceState(null,"","/enhanced-data?"+new URLSearchParams({network:net,mint:address}));
    } catch(e) {
      if (id === sequence.current) setError(e instanceof Error ? e.message : "Unable to check the mint.");
    } finally { if(id === sequence.current) setLoading(false); }
  }
  useEffect(()=>{
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const address = params.get("mint") || "";
    const net = params.get("network") === "devnet" ? "devnet" : "mainnet-beta";
    loadDrafts().catch(()=>{if(active)setStorage(unsaved);return [];}).then(rows=>{
      if (!active) return;
      setRecent(rows);
      if (isAddress(address)) void lookup(net,address,rows);
      else {setMint(address.slice(0,44));setNetwork(net);setLoading(false);}
    });
    return ()=>{active=false;sequence.current++};
  },[]);

  function edit(patch:Partial<Draft>) {
    if (!info) return;
    const next = {...draft,...patch};
    const row = {network,mint,draft:next,updated:Date.now()};
    const id = ++sequence.current;
    setDraft(next);setStorage("Saving…");setDeleting(false);
    setRecent(prev=>[row,...prev.filter(r=>!same(r,network,mint))]);
    saveDraft(row).then(()=>{if(id===sequence.current)setStorage("Saved on this device");})
      .catch(()=>{if(id===sequence.current)setStorage(unsaved);});
  }
  async function clear() {
    if (!deleting) {setDeleting(true);return;}
    setBusy(true);
    try {
      await removeDraft(network,mint);
      setRecent(prev=>prev.filter(r=>!same(r,network,mint)));
      reset(network,"");window.history.replaceState(null,"","/enhanced-data");
    } catch { setStorage("Could not remove this draft from the browser."); }
    finally {setBusy(false);}
  }
  function download() {
    const {method,spotlight,cto,...profile} = draft;
    const data = {network,mint,name:info?.name,symbol:info?.symbol,profile,estimate:{method,spotlight,cto,usd:total},published:false};
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    anchor.download = "abra-"+network+"-"+mint+".json";
    anchor.click();setTimeout(()=>URL.revokeObjectURL(anchor.href),1000);
  }
  return <div className="min-h-screen text-white">

    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:py-10">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="max-w-xl">
          <div className="mb-2 font-mono text-xs uppercase tracking-[.22em] text-launch-cyan">Enhanced Token Data</div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Build your token profile</h1>
          <p className="mt-3 text-sm leading-6 text-slate-300">Check a Solana mint, add artwork and links, then review your listing. Profile drafts don't change the token on Solana.</p>
        </div>
        <div className="flex gap-5 text-xs text-slate-400 sm:gap-7">
          {[["$15","SOL or USDC"],["$9","$ABRA · planned"],["Free","Native base profile"]].map(([price,label])=>
            <div key={price}><strong className="mb-1 block text-xl font-bold text-cyan-200">{price}</strong>{label}</div>)}
        </div>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[1.65fr_1fr]">
        <div className="min-w-0 space-y-4">
          <nav aria-label="Profile steps" className="grid grid-cols-3 gap-2">
            {["Token","Profile","Review"].map((label,i)=><button key={label} aria-current={step===i+1?"step":undefined}
              disabled={busy || loading || (i>0 && !info) || (i===2 && !canReview)}
              onClick={()=>setStep(i+1)} className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-navy-900 px-2 py-3 text-sm font-bold text-slate-300 disabled:opacity-50 aria-[current=step]:border-launch-cyan/60 aria-[current=step]:bg-launch-cyan/10 aria-[current=step]:text-launch-cyan">
              {i+1<step?<Check size={15}/>:<span className="font-mono text-xs">0{i+1}</span>}{label}</button>)}
          </nav>
          {step===1 && <section className="launch-card space-y-5 p-5 sm:p-7">
            <h2 className="text-xl font-bold">Find your token</h2>
            <form className="space-y-4" onSubmit={e=>{e.preventDefault();if(valid&&!loading)void lookup(network,mint,recent);}}>
              <fieldset disabled={loading} className="flex gap-2">
                {(["mainnet-beta","devnet"] as const).map(net=><button type="button" key={net} aria-pressed={network===net}
                  className="rounded-lg border border-white/15 px-3 py-2 text-xs text-slate-300 aria-pressed:border-launch-cyan/60 aria-pressed:text-launch-cyan"
                  onClick={()=>reset(net,mint)}>{net==="devnet"?"Devnet":"Mainnet · read only"}</button>)}
              </fieldset>
              <label className="block space-y-2 text-sm text-slate-200"><span>Solana mint address</span>
                <input className="profile-input font-mono" disabled={loading} value={mint} spellCheck={false} autoComplete="off" placeholder="Paste your token’s public mint address"
                  onChange={e=>reset(network,e.target.value.trim())}/></label>
              {mint&&!valid&&<p role="alert" className="text-sm text-rose-300">Enter a valid Solana public key.</p>}
              {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
              <div className="flex flex-wrap items-center gap-4">
                <button className="profile-primary" disabled={!valid||loading}><Search size={16}/>{loading?"Checking…":"Look up mint"}</button>
                <a className="text-sm text-launch-cyan hover:underline" href="/screener">Find in screener →</a>
              </div>
            </form>
            <p className="border-t border-white/10 pt-4 text-xs leading-5 text-slate-400">Lookup checks the account on Solana. Anyone can draft a profile. Publishing requires authorization from the creator or metadata editor.</p>
            {recent.length>0 && <div><h3 className="mb-2 text-sm font-semibold">Drafts on this device</h3>
              {recent.map(row=><button key={row.network+row.mint} disabled={loading} onClick={()=>lookup(row.network,row.mint,recent)}
                className="flex w-full justify-between gap-3 border-t border-white/10 py-3 text-xs text-slate-300">
                <span>{networkLabel(row.network)} · {short(row.mint)}</span><span className="text-launch-cyan">Resume →</span></button>)}</div>}
          </section>}
          {info && step===2 && <section className="launch-card space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">Profile details</h2>
              <span className="text-xs text-launch-cyan">{networkLabel(network)} · {short(mint)}</span></div>
            <label className="block space-y-2 text-sm"><span className="flex justify-between">Description <span className="text-xs text-slate-400">{draft.description.length}/500</span></span>
              <textarea className="profile-input" rows={3} maxLength={500} value={draft.description} onChange={e=>edit({description:e.target.value})} placeholder="What does the project do, and who is it for?"/></label>
            <div className="grid gap-3 sm:grid-cols-2">{(["logo","banner"] as const).map(field=>
              <ProfileArt key={field} field={field} value={draft[field]} change={value=>edit({[field]:value})} busy={busy} onBusy={setBusy}/>)}</div>
            <p className="text-xs leading-5 text-slate-400">{busy?"Checking artwork…":"PNG, JPG or WebP up to 2 MB each. Selected files go to the server for validation and resizing. Image URLs are saved as text only."}</p>
            <div className="grid gap-4 sm:grid-cols-2">{socialKeys.map(k=>
              <label key={k} className="min-w-0 space-y-2 text-sm">{links[k]}<input type="url" className="profile-input" value={draft[k]} maxLength={512} placeholder="https://…" onChange={e=>edit({[k]:e.target.value.trim()})}/></label>)}</div>
            {fields.map(k=>linkError(k,draft[k]) && <p key={k} role="alert" className="text-xs text-rose-300">{links[k]} · {linkError(k,draft[k])}</p>)}
            <div className="flex justify-between gap-3"><button className="profile-secondary" disabled={busy} onClick={()=>setStep(1)}><ArrowLeft size={15}/> Back</button>
              <button className="profile-primary" disabled={busy||!canReview} onClick={()=>setStep(3)}>Review draft <ArrowRight size={15}/></button></div>
          </section>}
          {info && step===3 && <section className="launch-card space-y-5 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-bold">Review your draft</h2>
              <button className="text-sm text-launch-cyan" onClick={()=>setStep(2)}>Edit profile</button></div>
            <dl className="space-y-2 rounded-xl bg-navy-950 p-4 text-sm">
              {[["Mint",mint],["Description",draft.description],...fields.map(k=>[links[k],draft[k]]),["Editor",info.editor || "Unavailable"]].map(([key,value])=>
                <div key={key} className="grid gap-1 sm:grid-cols-[7rem_1fr]"><dt className="text-slate-400">{key}</dt><dd className="whitespace-pre-wrap break-all">{value.startsWith(artPrefix) ? "Uploaded WebP" : value || "Not provided"}</dd></div>)}
            </dl>
            <fieldset className="grid grid-cols-3 gap-2"><legend className="mb-2 text-sm font-semibold">Estimated base price</legend>
              {(["SOL","USDC","ABRA"] as const).map(method=><button key={method} onClick={()=>edit({method})} aria-pressed={draft.method===method}
                className="rounded-lg border border-white/15 py-3 text-sm aria-pressed:border-launch-cyan aria-pressed:bg-launch-cyan/10 aria-pressed:text-launch-cyan">{method==="ABRA"?"$ABRA":method} · {"$"+totalUsd(method,native,false,false)}</button>)}</fieldset>
            <div className="space-y-2 text-sm">
              <label className="flex gap-2"><input type="checkbox" checked={draft.spotlight} onChange={e=>edit({spotlight:e.target.checked})}/>24-hour spotlight · +$49</label>
              <label className="flex gap-2"><input type="checkbox" checked={draft.cto} onChange={e=>edit({cto:e.target.checked})}/>Community takeover review · +$25</label>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-4 text-lg font-bold"><span>Estimated total</span><span className="text-launch-cyan">{"$"+total+" USD"}</span></div>
            <p className="text-xs leading-5 text-slate-400">{native?"Native record found. The creator must authorize the free base profile. ":""}$ABRA and add-ons are planned. This estimate excludes network fees. A profile does not certify a token’s safety.</p>
            {info.network === "devnet" ? (
              <SolanaWalletProvider devnet>
                <WalletMultiButton />
                <ProfileCheckout info={info} draft={draft}/>
              </SolanaWalletProvider>
            ) : <p className="text-sm text-amber-200">Mainnet profile lookup is read-only. You can save or download your draft.</p>}
          </section>}
          {storage && <p role="status" className="text-xs text-slate-300">{storage}</p>}
          {(info || (valid && recent.some(r=>same(r,network,mint)) && error)) &&
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button className="profile-secondary" disabled={busy} onClick={download}><Download size={15}/> Download draft</button>
              <div className="flex items-center gap-3">{deleting && <button className="text-sm" onClick={()=>setDeleting(false)}>Cancel</button>}
                <button disabled={busy} className="inline-flex items-center gap-1 text-sm text-rose-300" onClick={clear}><Trash2 size={14}/>{deleting?"Delete from device":"Discard"}</button></div></div>}
        </div>
        <aside className="min-w-0 space-y-4">
          <ProfilePreview draft={draft} info={info}/>
          <p className="px-1 text-xs leading-5 text-slate-400">Drafts are saved in this browser by network and mint. Download a copy to keep it when clearing site data. Only a verified Abracadabra launch qualifies for a free base profile.</p>
        </aside>
      </div>
    </main>
  </div>;
}
