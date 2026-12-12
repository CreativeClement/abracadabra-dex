# Abracadabra v3 terminal preview

This branch stages the v3 protocol terminal as the main Abracadabra web product. It is a **sample preview**: real launches, swaps, graduation and fee claims remain disabled while the core programs are undeployed on Solana Devnet and a public lifecycle test is pending.

The screener reads public Solana pools and candles from GeckoTerminal. Holder and bundle metrics remain unknown until a verified indexer exists. Charts and watchlists are read-only.

## Build

Node 22 or later and pnpm 9.15.4 are expected.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Vercel uses the Next.js preset and `pnpm build`. The local SDK package is built first. Do not set `NEXT_PUBLIC_ENABLE_LIVE_TRADING=true` on a public deployment without funded Devnet launch, buy, sell, Raydium graduation and LP custody verification, an independent review and current program IDs. This branch contains no payer key or production transaction authority.

The earlier Raydium LaunchLab MVP remains on `main` until this preview is verified and deliberately promoted.
