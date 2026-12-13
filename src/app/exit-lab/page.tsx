import type { Metadata } from "next";
import { Workspace } from "@/components/exit-lab/Workspace";

export const metadata: Metadata = {
  title: "Trade Lab · Liquidity pools & staking | Abracadabra",
  description:
    "Model exit costs, rehearse a trade, and try liquidity provision and staking with virtual funds.",
};

export default function LabPage() {
  return <Workspace />;
}
