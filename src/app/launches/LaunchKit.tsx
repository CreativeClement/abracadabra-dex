"use client";

import { useId, useRef, useState } from "react";
import { ArrowUpRight, Copy, Download, Send, Sparkles } from "lucide-react";
import { PrestoFamiliarSvg } from "@/components/PrestoFamiliar";

type Receipt = { mint: string; signature: string; name: string; symbol: string; supply: string };

// Preserve the exact token units, even above Number.MAX_SAFE_INTEGER.
function units(supply: string) {
  const [whole, fraction] = supply.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? "." + fraction : "");
}

// The card contains only inline artwork and receipt text, with no image host or upload.
async function png(card: SVGSVGElement) {
  const svg = new XMLSerializer().serializeToString(card);
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error();
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

/** Only render after the issuer has confirmed a finalized mainnet receipt. */
export function LaunchKit({ mint, signature, name, symbol, supply }: Receipt) {
  const id = useId().replace(/:/g, "");
  const card = useRef<SVGSVGElement>(null);
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState(false);
  const [saving, setSaving] = useState(false);
  const amount = units(supply);
  const url = "https://explorer.solana.com/tx/" + encodeURIComponent(signature);
  const text = "$" + symbol + " was minted on Solana with Abracadabra.\nInitial supply " + amount + "\nMint " + mint;
  const message = text + "\n" + url;
  const query = new URLSearchParams({ text, url }).toString();

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setFallback(false);
      setStatus("Post and receipt link copied.");
    } catch {
      setFallback(true);
      setStatus("Select and copy the text below.");
    }
  }

  async function download() {
    if (!card.current || saving) return;
    setSaving(true);
    try {
      const anchor = document.createElement("a");
      anchor.download = "abracadabra-" + symbol + "-" + mint.slice(0, 8) + ".png";
      anchor.href = await png(card.current);
      anchor.click();
      setStatus("Card ready. Attach the PNG to your post if you like.");
    } catch {
      setStatus("Couldn’t save the card. You can still copy the post.");
    } finally {
      setSaving(false);
    }
  }

  const action = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-white/5 focus-visible:outline-cyan-300";
  return (
    <section className="min-w-0 space-y-3 border-t border-white/10 pt-5 text-left" aria-label="Presto’s launch kit">
      <h3 className="flex items-center gap-2 text-base font-bold text-white">
        <Sparkles size={18} className="text-cyan-300" /> Presto’s launch kit
      </h3>
      <svg
        ref={card}
        viewBox="0 0 1200 630"
        width={1200}
        height={630}
        className="block h-auto w-full rounded-2xl"
        role="img"
        aria-label={name + " ($" + symbol + ") · Solana Token-2022 · Initial supply " + amount + " · Mint " + mint}
        fontFamily="Arial, sans-serif"
      >
        <defs>
          <linearGradient id={id + "-night"} x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="#081329" /><stop offset=".6" stopColor="#121c43" /><stop offset="1" stopColor="#362465" />
          </linearGradient>
          <radialGradient id={id + "-halo"}>
            <stop stopColor="#48ddec" stopOpacity=".45" /><stop offset=".72" stopColor="#7c60ff" stopOpacity=".15" />
            <stop offset="1" stopColor="#8a74f0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id + "-line"}>
            <stop stopColor="#37ecfb" /><stop offset="1" stopColor="#b68cff" />
          </linearGradient>
        </defs>
        <rect width="1200" height="630" fill={"url(#" + id + "-night)"} />
        <circle cx="941" cy="245" r="440" fill={"url(#" + id + "-halo)"} />
        {Array.from({ length: 95 }, (_, n) => (
          <circle key={n} cx={650 + (137 * n) % 550} cy={(n * n * 13) % 472}
            fill="#e2faff" opacity={n % 3 === 0 ? 0.68 : 0.24} r={n % 5 === 0 ? 2.2 : 1.3} />
        ))}
        <g fill="none" stroke="#a0c8fd" strokeOpacity=".36" transform="rotate(-32 936 253)">
          <ellipse cx="936" cy="253" rx="355" ry="135" strokeWidth="2" />
          <ellipse cx="936" cy="253" rx="380" ry="153" strokeDasharray="6 12" />
          <circle cx="635" cy="325" r="9" fill="#bfafff" />
        </g>
        <g transform="translate(748 58)"><PrestoFamiliarSvg size={378} /></g>
        <g fontFamily="monospace" fill="#77e7ff" fontWeight="bold" letterSpacing="3" fontSize="24">
          <text x="64" y="80">ABRACADABRA  /  SOLANA</text>
          <text x="64" y="373" fontSize="21">INITIAL SUPPLY</text>
          <text x="64" y="522" fontSize="21">MINT ADDRESS</text>
        </g>
        <text x="60" y="219" fill="white" fontWeight="900" fontFamily="monospace"
          fontSize={Math.min(120, Math.floor(1010 / (symbol.length + 1)))}>{"$" + symbol}</text>
        <text x="64" y="284" fill="#c4cce6" fontSize={Math.min(44, Math.floor(652 / Array.from(name).length))}>
          {name}
        </text>
        <text x="64" y="432" fill="white" fontSize={Math.min(46, Math.floor(1040 / amount.length))}
          fontFamily="monospace" fontWeight="bold">{amount}</text>
        <path d="M64 473H1136" stroke={"url(#" + id + "-line)"} strokeWidth="2" />
        <text x="1136" y="522" textAnchor="end" fontSize="21" fontFamily="monospace" fill="#c4b5fd">
          TOKEN-2022 · MAINNET
        </text>
        <text x="64" y="580" fontSize="39" fontFamily="monospace" fill="#eff7ff">{mint}</text>
      </svg>
      <div className="grid grid-cols-2 gap-2 xl:flex xl:flex-wrap">
        <button type="button" className={action} onClick={download} disabled={saving}>
          <Download size={16} /> {saving ? "Saving…" : "Save PNG"}
        </button>
        <button type="button" className={action} onClick={copy}><Copy size={16} /> Copy post</button>
        <a className={action} target="_blank" rel="noopener noreferrer" href={"https://twitter.com/intent/tweet?" + query}>
          Draft on X <ArrowUpRight size={16} />
        </a>
        <a className={action} target="_blank" rel="noopener noreferrer" href={"https://t.me/share/url?" + query}>
          <Send size={15} /> Telegram
        </a>
      </div>
      <p className="text-xs leading-5 text-slate-400" role="status">
        {status || "Drafts include your public mint and Solana Explorer receipt. You choose when to post."}
      </p>
      {fallback && (
        <textarea readOnly aria-label="Post with receipt link" rows={5} value={message}
          onFocus={e => e.target.select()} className="w-full rounded-xl bg-navy-950 p-3 text-sm text-slate-200" />
      )}
    </section>
  );
}
