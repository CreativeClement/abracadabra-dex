import { redirect } from "next/navigation";
import ScreenerPage from "./screener/page";

export default async function Home({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  if (tab === "terminal") redirect("/swap");
  if (tab === "studio") redirect("/launches");
  if (tab === "vault") redirect("/earn");
  if (tab === "profile") redirect("/enhanced-data");
  return <ScreenerPage />;
}
