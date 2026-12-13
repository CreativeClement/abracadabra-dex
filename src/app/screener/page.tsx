import Link from "next/link";
import { ScreenerTable } from "@/components/screener/ScreenerTable";

export default function ScreenerPage() {
  return <main className="mx-auto max-w-[1600px] px-4 py-6 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><Link href="/" className="text-launch-cyan hover:underline">← AbraCadabra LaunchLab</Link><Link href="/exit-lab" className="text-launch-cyan hover:underline">Trade Lab · Pools · Staking</Link><Link href="/multicharts" className="rounded-lg border border-launch-violet/40 px-3 py-2 text-launch-violet hover:bg-white/5">Open Multicharts →</Link></div>
    <ScreenerTable />
  </main>;
}
