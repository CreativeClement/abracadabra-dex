import { validAddress } from "./solanaAddress";

export const SOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

// Only a single exact output mint is accepted. Links cannot set amounts,
// slippage, recipients, transaction bytes, referral fees or wallet permissions.
export function swapPair(mint: string | string[] | undefined) {
  if (mint !== undefined && (typeof mint !== "string" || !validAddress(mint))) return null;
  const buy = mint ?? USDC;
  const sell = buy === SOL ? USDC : SOL;
  return {
    sell,
    buy,
    custom: buy !== SOL && buy !== USDC,
    external: "https://jup.ag/swap?" + new URLSearchParams({ buy, sell }).toString(),
  };
}
