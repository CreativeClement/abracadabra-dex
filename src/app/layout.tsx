import type { Metadata } from "next";
import { MarketNav } from "@/components/MarketNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abracadabra DEX | Solana markets",
  description: "Explore Solana liquidity, compare token addresses, model an exit and swap through Jupiter.",
  icons: { icon: "/brand/abracadabra-mascot.webp" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-launch-cyan/30 selection:text-white">
        <MarketNav />
        {children}
      </body>
    </html>
  );
}
