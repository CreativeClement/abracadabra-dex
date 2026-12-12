import { Connection, PublicKey, TransactionInstruction, VersionedTransaction } from "@solana/web3.js";
import {
  buildInitializeLaunchIx,
  buildSwapExactInIx,
  type InitializeLaunchParams,
  type SwapExactInParams,
} from "./instructions.js";
import { buildOptimizedTransaction, submitDualPath } from "./jito.js";
import { quoteSwapExactIn } from "./math.js";
import type { ExecutionOptions, LaunchPoolState, SwapQuote } from "./types.js";

export class AbracadabraClient {
  constructor(
    public readonly connection: Connection,
    public readonly swqosConnection?: Connection
  ) {}

  quoteSwap(
    pool: LaunchPoolState,
    isBuy: boolean,
    amountIn: bigint,
    currentSlot: bigint
  ): SwapQuote {
    return quoteSwapExactIn(pool, isBuy, amountIn, currentSlot);
  }

  async prepareTransaction(
    payer: PublicKey,
    instructions: TransactionInstruction[],
    options: ExecutionOptions
  ): Promise<VersionedTransaction> {
    return buildOptimizedTransaction({
      connection: this.connection,
      payer,
      instructions,
      options,
    });
  }

  async prepareSwapTransaction(
    swapParams: SwapExactInParams,
    options: ExecutionOptions,
    preInstructions: TransactionInstruction[] = []
  ): Promise<VersionedTransaction> {
    const ix = buildSwapExactInIx(swapParams);
    return buildOptimizedTransaction({
      connection: this.connection,
      payer: swapParams.trader,
      instructions: [...preInstructions, ix],
      options: {
        ...options,
        computeUnitLimit: options.computeUnitLimit ?? 80_000,
      },
    });
  }

  async prepareLaunchTransaction(
    launchParams: InitializeLaunchParams,
    options: ExecutionOptions,
    preInstructions: TransactionInstruction[] = []
  ): Promise<VersionedTransaction> {
    const ix = buildInitializeLaunchIx(launchParams);
    return buildOptimizedTransaction({
      connection: this.connection,
      payer: launchParams.creator,
      instructions: [...preInstructions, ix],
      options: {
        ...options,
        computeUnitLimit: options.computeUnitLimit ?? 1_000_000,
      },
    });
  }

  async sendSignedTransaction(signedTx: VersionedTransaction, options: ExecutionOptions) {
    const result = await submitDualPath({
      connection: this.connection,
      swqosConnection: this.swqosConnection,
      signedTx,
      options,
    });
    const confirmation = await this.connection.confirmTransaction(result.signature, "confirmed");
    if (confirmation.value.err) {
      throw new Error(`Solana rejected transaction ${result.signature}: ${JSON.stringify(confirmation.value.err)}`);
    }
    return result;
  }
}
