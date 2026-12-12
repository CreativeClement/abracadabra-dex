import { BPS_DENOMINATOR } from "./constants.js";
import type { LaunchPoolState, SwapQuote } from "./types.js";

function divCeil(a: bigint, b: bigint): bigint {
  return a === 0n ? 0n : (a + b - 1n) / b;
}

export function computeActiveFeeBps(
  currentSlot: bigint,
  launchSlot: bigint,
  decayDurationSlots: bigint,
  sniperStartBps: number,
  baseFeeBps: number
): number {
  if (sniperStartBps <= baseFeeBps || decayDurationSlots <= 0n) return baseFeeBps;
  const elapsed = currentSlot > launchSlot ? currentSlot - launchSlot : 0n;
  if (elapsed >= decayDurationSlots) return baseFeeBps;
  const remaining = decayDurationSlots - elapsed;
  const excess = BigInt(sniperStartBps - baseFeeBps);
  const decayed = divCeil(excess * remaining, decayDurationSlots);
  return baseFeeBps + Number(decayed);
}

export function computeAntiDumpExtraBps(sellBaseAmount: bigint, realBaseReserves: bigint): number {
  if (realBaseReserves <= 0n || sellBaseAmount <= 0n) return 0;
  const impactBps = Number((sellBaseAmount * BPS_DENOMINATOR) / realBaseReserves);
  if (impactBps <= 200) return 0;
  return Math.min(1000, (impactBps - 200) * 2);
}

export function quoteSwapExactIn(
  pool: LaunchPoolState,
  isBuy: boolean,
  amountIn: bigint,
  currentSlot: bigint
): SwapQuote {
  if (amountIn <= 0n) {
    return {
      amountIn: 0n,
      amountOut: 0n,
      totalFee: 0n,
      sniperTaxToPool: 0n,
      protocolFee: 0n,
      creatorFee: 0n,
      activeFeeBps: pool.baseFeeBps,
      priceImpactBps: 0,
      exceedsTxCap: false,
      reachesGraduation: false,
    };
  }

  if (isBuy) {
    const activeBps = computeActiveFeeBps(
      currentSlot,
      pool.launchSlot,
      pool.decayDurationSlots,
      pool.sniperStartBps,
      pool.baseFeeBps
    );
    const totalFee = divCeil(amountIn * BigInt(activeBps), BPS_DENOMINATOR);
    const baseFee = (amountIn * BigInt(pool.baseFeeBps)) / BPS_DENOMINATOR;
    const sniperTaxToPool = totalFee > baseFee ? totalFee - baseFee : 0n;
    const creatorFee = (baseFee * BigInt(pool.creatorFeeShareBps)) / BPS_DENOMINATOR;
    const protocolFee = baseFee - creatorFee;
    const netIn = amountIn - totalFee;

    const remToGrad =
      pool.graduationQuoteThreshold > pool.realQuoteReserves
        ? pool.graduationQuoteThreshold - pool.realQuoteReserves
        : 0n;
    const consumed = netIn < remToGrad ? netIn : remToGrad;

    const rawBaseOut = (pool.virtualBaseReserves * consumed) / (pool.virtualQuoteReserves + consumed);
    const baseOut = rawBaseOut < pool.realBaseReserves ? rawBaseOut : pool.realBaseReserves;
    const impactBps = Number((consumed * BPS_DENOMINATOR) / (pool.virtualQuoteReserves + consumed));

    return {
      amountIn,
      amountOut: baseOut,
      totalFee,
      sniperTaxToPool,
      protocolFee,
      creatorFee,
      activeFeeBps: activeBps,
      priceImpactBps: impactBps,
      exceedsTxCap: baseOut > pool.maxTokensPerTx,
      reachesGraduation: pool.realQuoteReserves + consumed + sniperTaxToPool >= pool.graduationQuoteThreshold,
    };
  } else {
    const extraBps = computeAntiDumpExtraBps(amountIn, pool.realBaseReserves);
    const activeBps = pool.baseFeeBps + extraBps;
    const rawQuoteOut =
      (pool.virtualQuoteReserves * amountIn) / (pool.virtualBaseReserves + amountIn);
    const grossQuote = rawQuoteOut < pool.realQuoteReserves ? rawQuoteOut : pool.realQuoteReserves;

    const totalFee = divCeil(grossQuote * BigInt(activeBps), BPS_DENOMINATOR);
    const baseFee = (grossQuote * BigInt(pool.baseFeeBps)) / BPS_DENOMINATOR;
    const sniperTaxToPool = totalFee > baseFee ? totalFee - baseFee : 0n;
    const creatorFee = (baseFee * BigInt(pool.creatorFeeShareBps)) / BPS_DENOMINATOR;
    const protocolFee = baseFee - creatorFee;
    const netOut = grossQuote - totalFee;
    const impactBps = Number((amountIn * BPS_DENOMINATOR) / (pool.virtualBaseReserves + amountIn));

    return {
      amountIn,
      amountOut: netOut,
      totalFee,
      sniperTaxToPool,
      protocolFee,
      creatorFee,
      activeFeeBps: activeBps,
      priceImpactBps: impactBps,
      exceedsTxCap: false,
      reachesGraduation: false,
    };
  }
}
