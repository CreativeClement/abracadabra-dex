import { ArrowUpRight, ImageIcon, Globe2 } from "lucide-react";
import { artPrefix, formatUnits, linkError, socialKeys, socials, type Draft, type MintInfo } from "@/lib/profile";

export const short = (value:string) => value.slice(0,6)+"…"+value.slice(-5);
export function ProfilePreview({info,draft}:{info:MintInfo|null;draft:Draft}) {
  const logo = draft.logo.startsWith(artPrefix) && !linkError("logo",draft.logo);
  const banner = draft.banner.startsWith(artPrefix) && !linkError("banner",draft.banner);
  return <section className="launch-card overflow-hidden" aria-label="Profile preview">
    <div className="relative aspect-[3/1] overflow-hidden bg-[radial-gradient(ellipse_at_15%_85%,#154964,transparent_65%),linear-gradient(115deg,#122643,#352469)]">
      {banner ? <img className="size-full object-cover" src={draft.banner} alt="Draft banner"/> : <>
        <div className="observatory-orbit"/>
        <div className="absolute right-6 top-1/2 -translate-y-1/2 flex items-center gap-2 text-xs text-cyan-100/70"><ImageIcon size={16}/> {draft.banner ? "Banner URL" : "3:1 banner"}</div>
      </>}
    </div>
    <div className="space-y-4 p-5">
      <div className="flex items-end justify-between gap-3">
        <div className="relative -mt-14 flex size-[76px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border-[3px] border-navy-900 bg-navy-800 text-xl font-bold text-launch-cyan">
          {logo ? <img className="size-full object-cover" src={draft.logo} alt="Draft avatar"/> : info?.symbol.slice(0,2) || <ImageIcon size={25}/>}
        </div>
        <span className="font-mono text-[11px] uppercase tracking-widest text-slate-400">Draft preview</span>
      </div>
      <div>
        <h2 className="break-words text-xl font-bold">{info?.name || (info ? short(info.mint) : "Your token")} {info?.symbol && <span className="text-launch-cyan">{"$"+info.symbol}</span>}</h2>
        {info && <a href={"https://explorer.solana.com/address/"+info.mint+"?cluster="+info.network} className="inline-flex items-center gap-1 font-mono text-xs text-slate-400 hover:text-launch-cyan" target="_blank" rel="noopener noreferrer">{short(info.mint)} <ArrowUpRight size={13}/></a>}
      </div>
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{draft.description || "Your description and community links will appear here."}</p>
      <div className="flex flex-wrap gap-2">{socialKeys.map(key=>draft[key] && !linkError(key,draft[key]) &&
        <span className="inline-flex items-center gap-1 rounded-md bg-white/5 px-2.5 py-1 text-xs text-cyan-200" key={key}><Globe2 size={12}/>{socials[key]}</span>)}</div>
      {info && <dl className="space-y-2 border-t border-white/10 pt-4 text-xs">
        {[
          ["Network",info.network === "devnet" ? "Devnet" : "Mainnet · read only"],
          ["Token program",info.program],["Supply", formatUnits(info.supply,info.decimals)],
          ["Decimals",String(info.decimals)],["Mint authority",info.mintAuthority || "None"],
          ["Freeze authority",info.freezeAuthority || "None"],[info.creator?"Launch creator":"Metadata editor",info.editor || "Unavailable"],
          ["Finalized slot",String(info.slot)],
        ].map(([key,value])=><div key={key} className="flex justify-between gap-4"><dt className="shrink-0 text-slate-400">{key}</dt>
          <dd className="min-w-0 break-all text-right font-mono text-slate-200" title={value}>{value.length === 44 || value.length === 43 ? short(value) : value}</dd></div>)}
      </dl>}
    </div>
  </section>;
}
