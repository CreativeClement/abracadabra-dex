import { ScreenerTable } from "@/components/screener/ScreenerTable";
import { SolanaWalletProvider } from "@/components/SolanaWalletProvider";

export default function ScreenerPage() {
  return (
    <main className="mx-auto max-w-[1480px] px-4 py-6">
      <SolanaWalletProvider><ScreenerTable /></SolanaWalletProvider>
    </main>
  );
}
