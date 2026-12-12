import type { Metadata } from "next";
import { SolanaWalletProvider } from "@/components/SolanaWalletProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abracadabra LaunchLab | Solana Launchpad Preview",
  description:
    "Sample Solana launchpad preview. Live launches, trades, graduation, and fee claims are disabled pending Devnet verification.",
  icons: { icon: "/brand/abracadabra-mascot.webp" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-launch-cyan/30 selection:text-white">
        <SolanaWalletProvider>{children}</SolanaWalletProvider>
      </body>
    </html>
  );
}
