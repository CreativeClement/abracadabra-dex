# Abracadabra v3 terminal preview

This branch stages the v3 protocol terminal as the main Abracadabra web product. It is a **sample preview**: real launches, swaps, graduation and fee claims remain disabled while the core programs are undeployed on Solana Devnet and a public lifecycle test is pending.

The screener reads public Solana pools and candles from GeckoTerminal. Holder and bundle metrics remain unknown until a verified indexer exists. Charts and watchlists are read-only.

The Token Data page presents the planned $15 SOL/USDC, $9 $ABRA, and verified native-launch free profile options. It is a profile draft and price estimate only. Checkout and publication remain disabled until the project supplies verified payment destinations, the official $ABRA mint, a live price quote, on-chain native eligibility, signature verification, durable profile storage, and server-side media validation.

## Trade Lab and token research

- Open **True Names** from a pool on `/screener` to compare token addresses, see which pools share a mint and save exact matches to your watchlist. A separate fictional example works even when the public feed is unavailable.
- Use **Test exit** to take that mint to `/exit-lab`. Explore trade size, liquidity loss and price impact, save a plan in the Spellbook or export a CSV.
- **Launch Circle**, **Pools**, **Staking** and **Positions** share a practice account. Creator records, commitments, locks, rewards and allocations are simulated in the browser. No wallet signature or transfer is involved.

See [the walkthrough and model assumptions](LAB.md) for details and test instructions.

## Build

Node 22 or later and pnpm 9.15.4 are expected.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Vercel uses the Next.js preset and `pnpm build`. The local SDK package is built first. Do not set `NEXT_PUBLIC_ENABLE_LIVE_TRADING=true` on a public deployment without funded Devnet launch, buy, sell, Raydium graduation and LP custody verification, an independent review and current program IDs. This branch contains no payer key or production transaction authority.

The earlier Raydium LaunchLab MVP remains on `main` until this preview is verified and deliberately promoted.
