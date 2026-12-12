import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";
import { JITO_TIP_ACCOUNTS } from "./constants.js";
import type { ExecutionOptions } from "./types.js";

export async function buildOptimizedTransaction(params: {
  connection: Connection;
  payer: PublicKey;
  instructions: TransactionInstruction[];
  options: ExecutionOptions;
}): Promise<VersionedTransaction> {
  const { connection, payer, instructions, options } = params;
  const ixs: TransactionInstruction[] = [
    ComputeBudgetProgram.setComputeUnitLimit({
      units: options.computeUnitLimit ?? 120_000,
    }),
    ComputeBudgetProgram.setComputeUnitPrice({
      microLamports: options.priorityFeeMicroLamports,
    }),
    ...instructions,
  ];

  if (options.useJitoBundle && options.jitoTipLamports > 0) {
    const tipAcc = JITO_TIP_ACCOUNTS[Math.floor(Math.random() * JITO_TIP_ACCOUNTS.length)];
    ixs.push(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: tipAcc,
        lamports: options.jitoTipLamports,
      })
    );
  }

  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const msg = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: blockhash,
    instructions: ixs,
  }).compileToV0Message();

  return new VersionedTransaction(msg);
}

export async function submitDualPath(params: {
  connection: Connection;
  swqosConnection?: Connection;
  signedTx: VersionedTransaction;
  options: ExecutionOptions;
}): Promise<{ signature: string; landingPath: "jito" | "swqos" | "rpc" }> {
  const { connection, swqosConnection, signedTx, options } = params;
  const raw = signedTx.serialize();

  if (options.useSwqosDualSubmit && swqosConnection) {
    try {
      const sig = await swqosConnection.sendRawTransaction(raw, {
        skipPreflight: true,
        maxRetries: 2,
      });
      return { signature: sig, landingPath: "swqos" };
    } catch {
      // Fallback to primary RPC below
    }
  }

  const sig = await connection.sendRawTransaction(raw, {
    skipPreflight: false,
    maxRetries: 3,
  });
  return { signature: sig, landingPath: options.useJitoBundle ? "jito" : "rpc" };
}
