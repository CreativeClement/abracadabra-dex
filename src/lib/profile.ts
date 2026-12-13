import { PublicKey } from "@solana/web3.js";

export type Network = "devnet" | "mainnet-beta";
export type Method = "SOL" | "USDC" | "ABRA";
export type Art = "logo" | "banner";
export const socials = { website: "Website", x: "X profile", telegram: "Telegram", discord: "Discord" };
export const links = { logo: "Avatar URL", banner: "Banner URL", ...socials };
export type Profile = { description: string } & Record<keyof typeof links, string>;
export type Draft = Profile & { method: Method; spotlight: boolean; cto: boolean };
export const emptyDraft: Draft = {
  description: "", logo: "", banner: "", website: "", x: "", telegram: "", discord: "",
  method: "SOL", spotlight: false, cto: false,
};
export interface MintInfo {
  mint: string; network: Network; slot: number; program: "SPL Token" | "Token-2022";
  decimals: number; supply: string; mintAuthority: string | null; freezeAuthority: string | null;
  name: string; symbol: string; editor: string | null; creator: string | null;
}
export const maxBytes = 2 * 1024 * 1024;
export const artPrefix = "data:image/webp;base64,";
export const isAddress = (s: string) => {
  try { return typeof s === "string" && s.length <= 44 && new PublicKey(s).toBase58() === s; }
  catch { return false; }
};
export const fields = Object.keys(links) as (keyof typeof links)[];
export const socialKeys = Object.keys(socials) as (keyof typeof socials)[];
const domains = { x: ["x.com","twitter.com"], telegram: ["t.me","telegram.me"], discord: ["discord.gg","discord.com"] };

export function linkError(key: keyof typeof links, value: string): string | null {
  if (value === "") return null;
  if ((key === "logo" || key === "banner") && value.startsWith(artPrefix)) {
    return value.length <= 1_500_000 && /^[a-zA-Z0-9+/]+={0,2}$/.test(value.slice(artPrefix.length)) ? null : "Invalid image.";
  }
  const invalid = "Use a public https:// address without login details.";
  try {
    if (value.length > 512 || /[\s\\\u0000-\u001f\u007f]/.test(value) || !/^https:\/\//i.test(value)) return invalid;
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (url.username || url.password || url.port || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host) ||
        /\.(localhost|internal|local|lan)$/.test(host)) return invalid;
    if (key === "x" || key === "telegram" || key === "discord") {
      if (!domains[key].includes(host) || url.pathname === "/") return "Use a profile or invite link on " + domains[key][0] + ".";
    }
    return null;
  } catch { return invalid; }
}

export function readDraft(input: unknown): Draft {
  const value = input as Draft;
  if (!value || typeof value.description !== "string" || value.description.length > 500 ||
      typeof value.spotlight !== "boolean" || typeof value.cto !== "boolean" ||
      !["SOL","USDC","ABRA"].includes(value.method)) throw Error("Invalid draft.");
  const result = { ...emptyDraft, description: value.description, method: value.method, spotlight: value.spotlight, cto: value.cto };
  for (const k of fields) {
    if (typeof value[k] !== "string" || value[k].length > ((k === "logo" || k === "banner") ? 1_500_000 : 512)) throw Error("Invalid field.");
    result[k] = value[k];
  }
  return result;
}

export function totalUsd(method: Method, native: boolean, spotlight: boolean, cto: boolean) {
  return (native ? 0 : method === "ABRA" ? 9 : 15) + (spotlight ? 49 : 0) + (cto ? 25 : 0);
}

export function formatUnits(raw: string, decimals: number) {
  if (!decimals) return raw;
  const padded = raw.padStart(decimals + 1, "0");
  return (padded.slice(0, -decimals) + "." + padded.slice(-decimals)).replace(/\.?0+$/, "");
}
