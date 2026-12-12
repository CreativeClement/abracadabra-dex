import type { LiveTradeTick, TokenPoolSummary } from "./mockData";

const GATEWAY_URL =
  process.env.NEXT_PUBLIC_API_GATEWAY_URL || "http://127.0.0.1:8090";

export interface OnChainPoolSnapshot {
  pool: string;
  base_mint: string;
  quote_mint: string;
  creator: string;
  status: number;
  launch_mode: number;
  target_dex: number;
  curve_type: number;
  virtual_base_reserves: number;
  virtual_quote_reserves: number;
  real_base_reserves: number;
  real_quote_reserves: number;
  graduation_quote_threshold: number;
  launch_slot: number;
  fee_key_mint: string;
}

export async function fetchLivePoolSnapshot(
  baseMint: string
): Promise<OnChainPoolSnapshot | null> {
  try {
    const res = await fetch(`${GATEWAY_URL}/v1/pools/${baseMint}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as OnChainPoolSnapshot;
  } catch {
    return null;
  }
}

export async function fetchGatewayQuote(params: {
  baseMint: string;
  isBuy: boolean;
  amountIn: number;
}): Promise<{ amount_out: number; active_fee_bps: number; total_fee: number } | null> {
  try {
    const url = `${GATEWAY_URL}/v1/pools/${params.baseMint}/quote?is_buy=${params.isBuy}&amount_in=${params.amountIn}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function mergeSnapshotIntoSummary(
  base: TokenPoolSummary,
  snap: OnChainPoolSnapshot | null
): TokenPoolSummary {
  if (!snap) return base;
  const realQuoteSol = snap.real_quote_reserves / 1e9;
  const gradThresholdSol = Math.max(1, snap.graduation_quote_threshold / 1e9);
  const pct = Math.min(100, Math.round((realQuoteSol / gradThresholdSol) * 100));
  return {
    ...base,
    poolAddress: snap.pool,
    graduationPct: pct,
    realQuoteSol: Number(realQuoteSol.toFixed(2)),
    feeKeyMinted: snap.status === 2,
  };
}

export function parseWsTradeMessage(raw: string, fallbackPool: TokenPoolSummary): LiveTradeTick | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.trader) return null;
    return {
      id: `${parsed.slot || Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slot: Number(parsed.slot || 312_880_100),
      trader: `${String(parsed.trader).slice(0, 4)}...${String(parsed.trader).slice(-4)}`,
      isBuy: Boolean(parsed.is_buy),
      solAmount: Number(parsed.amount_in || 0) / 1e9,
      tokenAmount: Number(parsed.amount_out || 0) / 1e6,
      priceSol: Number(parsed.price_sol || fallbackPool.priceSol),
      source: parsed.source === "shredstream" ? "ShredProxy" : "Yellowstone",
      ts: new Date(parsed.ts_ms || Date.now()).toLocaleTimeString(),
    };
  } catch {
    return null;
  }
}
