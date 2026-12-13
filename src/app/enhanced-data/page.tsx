"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { Navbar } from "@/components/Navbar";

type Method = "SOL" | "USDC" | "ABRA";
const addOns = { spotlight: 49, cto: 25 };

function validAddress(value: string): boolean {
  try { return new PublicKey(value.trim()).toBase58() === value.trim(); } catch { return false; }
}

function validOptionalHttps(value: string): boolean {
  if (!value.trim()) return true;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}

export default function EnhancedDataPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mint, setMint] = useState("");
  const [description, setDescription] = useState("");
  const [logo, setLogo] = useState("");
  const [banner, setBanner] = useState("");
  const [website, setWebsite] = useState("");
  const [xUrl, setXUrl] = useState("");
  const [telegram, setTelegram] = useState("");
  const [method, setMethod] = useState<Method>("SOL");
  const [spotlight, setSpotlight] = useState(false);
  const [cto, setCto] = useState(false);
  const urlsValid = [logo, banner, website, xUrl, telegram].every(validOptionalHttps);
  const base = method === "ABRA" ? 9 : 15;
  const total = base + (spotlight ? addOns.spotlight : 0) + (cto ? addOns.cto : 0);

  return <div className="min-h-screen bg-navy-950 text-white">
    <Navbar activeTab="discovery" onSelectTab={() => { window.location.href = "/"; }} />
    <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="launch-card observatory-hero p-6 sm:p-8 space-y-3">
        <span className="font-mono text-xs uppercase tracking-[0.25em] text-launch-cyan">Enhanced Token Data</span>
        <h1 className="text-3xl font-extrabold sm:text-4xl">Give your token a clearer story.</h1>
        <p className="max-w-2xl text-sm text-slate-300">Prepare a token profile with artwork, a description, and social links. Standard updates are planned at $15 in SOL or USDC, or $9 in $ABRA after its official mint is available. Verified Abracadabra-native launches are planned to receive the base profile free.</p>
        <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-100">Checkout and publication are not active. No payment or wallet signature will be requested here. A profile badge is not a token safety certification.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3" aria-label="Profile steps">
        {[[1, "Token", "Identify the mint"], [2, "Profile", "Add public details"], [3, "Review", "See pricing"]].map(([number, title, caption]) => <button key={number} type="button" disabled={number !== 1 && (!validAddress(mint) || (number === 3 && !urlsValid))} onClick={() => setStep(number as 1 | 2 | 3)} className={`launch-card p-4 text-left disabled:opacity-40 ${step === number ? "border-launch-cyan/60" : ""}`} aria-current={step === number ? "step" : undefined}><span className="font-mono text-xs text-launch-cyan">0{number}</span><strong className="ml-3 text-sm">{title}</strong><span className="block mt-1 text-xs text-slate-400">{caption}</span></button>)}
      </div>

      {step === 1 && <section className="launch-card p-6 space-y-4">
        <h2 className="text-xl font-bold">1. Find your token</h2>
        <label className="block space-y-2 text-sm text-slate-300">Solana token mint address<input value={mint} onChange={(event) => setMint(event.target.value.trim())} spellCheck={false} autoComplete="off" placeholder="Paste the token mint address" className="w-full rounded-xl border border-white/15 bg-navy-950 p-3 font-mono text-sm text-white" /></label>
        {mint && !validAddress(mint) && <p className="text-xs text-rose-300">Enter a valid Solana public key.</p>}
        <p className="text-xs text-slate-400">Native free eligibility will require an on-chain Abracadabra launch record and creator authorization. This preview does not infer it from a label or a URL.</p>
        <button type="button" disabled={!validAddress(mint)} onClick={() => setStep(2)} className="launch-cta rounded-xl px-5 py-2.5 text-sm disabled:opacity-40">Continue to profile →</button>
      </section>}

      {step === 2 && <section className="launch-card p-6 space-y-4">
        <h2 className="text-xl font-bold">2. Draft the public profile</h2>
        <label className="block space-y-2 text-sm text-slate-300">Description<textarea value={description} onChange={(event) => setDescription(event.target.value.slice(0, 500))} rows={3} maxLength={500} className="w-full rounded-xl border border-white/15 bg-navy-950 p-3 text-white" placeholder="Tell people what this token is about" /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          {[["Avatar image URL", logo, setLogo], ["Banner image URL", banner, setBanner], ["Website", website, setWebsite], ["X profile", xUrl, setXUrl], ["Telegram", telegram, setTelegram]].map(([label, value, setter]) => <label key={label as string} className="block space-y-2 text-sm text-slate-300">{label as string}<input type="url" value={value as string} onChange={(event) => (setter as (value: string) => void)(event.target.value)} placeholder="https://…" className="w-full rounded-xl border border-white/15 bg-navy-950 p-3 text-white" /></label>)}
        </div>
        {!urlsValid && <p className="text-xs text-rose-300">Use public HTTPS URLs without embedded credentials.</p>}
        <p className="text-xs text-slate-400">URLs are a draft. Image size, dimensions, ownership and content still need server checks before publication.</p>
        <div className="flex gap-3"><button type="button" onClick={() => setStep(1)} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm">← Back</button><button type="button" disabled={!validAddress(mint) || !urlsValid} onClick={() => setStep(3)} className="launch-cta rounded-xl px-5 py-2.5 text-sm disabled:opacity-40">Review pricing →</button></div>
      </section>}

      {step === 3 && <section className="launch-card p-6 space-y-5">
        <h2 className="text-xl font-bold">3. Review your draft</h2>
        <div className="rounded-xl border border-white/10 bg-navy-950 p-4 text-sm space-y-3">
          <div><span className="text-slate-400">Token mint</span><p className="mt-1 break-all font-mono">{mint}</p></div>
          <div><span className="text-slate-400">Description</span><p className="mt-1 whitespace-pre-wrap break-words">{description || "No description yet"}</p></div>
          {[["Avatar", logo], ["Banner", banner], ["Website", website], ["X", xUrl], ["Telegram", telegram]].map(([label, value]) => <div key={label}><span className="text-slate-400">{label}</span><p className="mt-1 break-all">{value || "Not provided"}</p></div>)}
        </div>
        <p className="text-xs text-slate-400">This is a session-only draft. It is not saved or published, and it does not change on-chain token metadata.</p>
        <fieldset className="space-y-2"><legend className="text-sm font-bold">Planned base price</legend><div className="grid gap-2 sm:grid-cols-3">{(["SOL", "USDC", "ABRA"] as const).map((item) => <label key={item} className={`rounded-xl border p-3 text-sm ${method === item ? "border-launch-cyan bg-launch-cyan/10" : "border-white/15"}`}><input type="radio" name="payment-method" checked={method === item} onChange={() => setMethod(item)} className="mr-2" />{item === "ABRA" ? "$9 in $ABRA · after mint launch" : `$15 in ${item}`}</label>)}</div></fieldset>
        <div className="grid gap-2 sm:grid-cols-2"><label className="rounded-xl border border-white/15 p-3 text-sm"><input type="checkbox" checked={spotlight} onChange={(event) => setSpotlight(event.target.checked)} className="mr-2" />24-hour spotlight · +$49</label><label className="rounded-xl border border-white/15 p-3 text-sm"><input type="checkbox" checked={cto} onChange={(event) => setCto(event.target.checked)} className="mr-2" />CTO review · +$25</label></div>
        <p className="text-lg font-bold">Estimated total: ${total} <span className="text-xs font-normal text-slate-400">USD equivalent; no payment quote has been issued</span></p>
        <p className="text-xs text-slate-400">For a verified native launch, the base profile is planned to be free; optional add-ons would still need a verified payment. Exact SOL and $ABRA amounts require a live price quote.</p>
        <div className="flex gap-3"><button type="button" onClick={() => setStep(2)} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm">← Edit profile</button><button type="button" disabled className="launch-cta rounded-xl px-5 py-2.5 text-sm opacity-40">Checkout unavailable</button></div>
      </section>}
    </main>
  </div>;
}
