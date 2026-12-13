import postgres from "postgres";
import { ProfileError } from "./art";
import type { Profile } from "../profile";

export type Query = (statement: string, params: string[]) => Promise<Record<string, unknown>[]>;
let sql: ReturnType<typeof postgres> | undefined;
export function getQuery(): Query {
  const url = process.env.ABRA_DEVNET_DATABASE_URL;
  if (!url) throw new ProfileError("Devnet profile storage is unavailable.");
  const db = sql ??= postgres(url, { prepare: false, max: 2, connect_timeout: 5, idle_timeout: 15 });
  return (statement, params) => db.unsafe(statement, params);
}

export interface Receipt {
  reference: string; mint: string; editor: string; digest: string; signature: string;
  method: string; amount: string; issued: number;
}

export async function recordProfile(query: Query, receipt: Receipt, profile: Profile) {
  // A receipt and its profile write succeed or roll back together. An old receipt
  // can never overwrite a newer profile, even if fulfillment is retried later.
  const args = [receipt.reference, receipt.mint, receipt.editor, receipt.digest, receipt.signature,
    receipt.method, receipt.amount, String(receipt.issued), JSON.stringify(profile)];
  const result = await query(`
    WITH accepted AS (
      INSERT INTO abra_staging.receipts(reference,mint,editor,digest,signature,method,amount)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING *
    ), saved AS (
      INSERT INTO abra_staging.profiles(mint,editor,reference,issued_at,profile)
      SELECT mint,editor,reference,$8::bigint,$9::jsonb FROM accepted
      ON CONFLICT(mint) DO UPDATE SET editor=excluded.editor, reference=excluded.reference,
        issued_at=excluded.issued_at,profile=excluded.profile,updated_at=now()
      WHERE abra_staging.profiles.issued_at < excluded.issued_at RETURNING reference
    )
    SELECT EXISTS(SELECT FROM accepted) AS accepted, EXISTS(SELECT FROM saved) AS saved`, args);
  if (result[0].accepted) return result[0].saved ? "published" : "superseded";
  const prior = await query(`SELECT reference FROM abra_staging.receipts
    WHERE reference=$1 AND mint=$2 AND editor=$3 AND digest=$4 AND signature=$5`, args.slice(0,5));
  if (prior.length) return "already-confirmed";
  throw new ProfileError("Payment reference or signature has already been used.");
}
