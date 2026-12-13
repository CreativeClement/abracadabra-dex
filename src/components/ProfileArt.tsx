import { useState } from "react";
import { Upload, X } from "lucide-react";
import { artPrefix, maxBytes, type Art } from "@/lib/profile";

export function ProfileArt({field, value, change, busy, onBusy}:{
  field:Art;value:string;change:(value:string)=>void;busy:boolean;onBusy:(value:boolean)=>void;
}) {
  const [error,setError] = useState("");
  const name = field === "logo" ? "Avatar" : "Banner";
  const upload = async (file:File) => {
    setError("");
    if (!file.size || file.size > maxBytes || !["image/png","image/webp","image/jpeg"].includes(file.type)) {
      setError("Choose a PNG, WebP or JPG up to 2 MB."); return;
    }
    onBusy(true);
    try {
      const res = await fetch("/api/profile/art?field="+field,{method:"POST",body:file,signal:AbortSignal.timeout(15000)});
      const data = await res.json();
      if (!res.ok || !data.art?.startsWith(artPrefix)) throw Error(data.error || "Cannot read image.");
      change(data.art);
    } catch(e) { setError(e instanceof Error ? e.message : "Image unavailable."); }
    finally { onBusy(false); }
  };
  return <div className="min-w-0 space-y-2">
    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-launch-cyan/40 bg-launch-cyan/5 py-4 text-sm text-cyan-100 focus-within:ring-2">
      <Upload size={15}/>{name} · {field === "logo" ? "1:1" : "3:1"}
      <input type="file" aria-label={"Upload "+name.toLowerCase()} disabled={busy} className="sr-only" accept="image/png,image/jpeg,image/webp"
        onChange={e=>{ const file=e.target.files?.[0]; e.target.value=""; if(file) void upload(file); }}/>
    </label>
    {value.startsWith(artPrefix) ? <button type="button" className="inline-flex items-center gap-1 text-xs text-slate-300" disabled={busy} onClick={()=>change("")}><X size={13}/> Remove {name.toLowerCase()}</button>
      : <input type="url" aria-label={name+" URL"} className="profile-input" placeholder="Or paste an HTTPS URL" maxLength={512} disabled={busy} value={value} onChange={e=>change(e.target.value.trim())}/>}
    {error && <div role="alert" className="text-xs text-rose-300">{error}</div>}
  </div>;
}
