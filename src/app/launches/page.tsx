import type { Metadata } from "next";
import { OpeningBoard } from "./OpeningBoard";

export const metadata: Metadata = {
  title: "New Solana pools | Abracadabra",
  description:
    "Explore recently opened Solana pools with provider timestamps, reported liquidity and direct explorer links.",
};

export default function Launches() {
  return <OpeningBoard />;
}
