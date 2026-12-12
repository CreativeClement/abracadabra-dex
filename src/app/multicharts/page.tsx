import Link from "next/link";
import { MultichartsWorkspace } from "@/components/screener/MultichartsWorkspace";

export default function MultichartsPage() {
  return <main className="mx-auto max-w-[1600px] px-4 py-6 space-y-5"><div className="flex items-center justify-between text-sm"><Link href="/" className="text-launch-cyan hover:underline">← AbraCadabra LaunchLab</Link><Link href="/screener" className="text-launch-cyan hover:underline">Open Screener →</Link></div><MultichartsWorkspace /></main>;
}
