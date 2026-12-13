-- Dedicated to the Solana Devnet staging deployment. Run as the server database owner.
CREATE SCHEMA IF NOT EXISTS abra_staging;
REVOKE ALL ON SCHEMA abra_staging FROM PUBLIC;
CREATE TABLE IF NOT EXISTS abra_staging.receipts (
  reference text PRIMARY KEY,
  mint text NOT NULL,
  editor text NOT NULL,
  digest text NOT NULL,
  signature text UNIQUE NOT NULL,
  method text NOT NULL CHECK (method IN ('SOL','USDC','FREE')),
  amount numeric(20,0) NOT NULL CHECK (amount >= 0),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS abra_staging.profiles (
  mint text PRIMARY KEY,
  editor text NOT NULL,
  reference text UNIQUE NOT NULL REFERENCES abra_staging.receipts(reference),
  issued_at bigint NOT NULL,
  profile jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA abra_staging FROM PUBLIC;
