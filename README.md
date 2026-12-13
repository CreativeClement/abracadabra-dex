# Abracadabra v3 terminal preview

This branch stages the v3 protocol terminal as the main Abracadabra web product. It is a **sample preview**: real launches, swaps, graduation and fee claims remain disabled while the core programs are undeployed on Solana Devnet and a public lifecycle test is pending.

The screener reads public Solana pools and candles from GeckoTerminal. Holder and bundle metrics remain unknown until a verified indexer exists. Charts and watchlists are read-only.

The Token Data page reads finalized Solana mint accounts. It checks SPL Token and Token-2022 mints, supported metadata and the bound v3 launch pool on Devnet. A lookup alone gives no right to edit a profile. Drafts are saved in IndexedDB per network and mint and can be downloaded as JSON. Files go to the validation API for dimension checks and WebP conversion. Remote image URLs are text only. Mainnet lookup is read-only.

## Profile staging

The default release keeps checkout and publication off. The separate Devnet paths support a creator-signed native base profile or a base update signed by the recognized metadata editor. Paid updates use $15 worth of test SOL at the Pyth SOL/USD price or 15 Circle Devnet USDC. The $9 ABRA option, takeover reviews and spotlight are estimates only. Publishing changes the terminal profile and leaves on-chain metadata unchanged.

For a private staging deployment, apply `migrations/005_devnet_profiles.sql` to a dedicated PostgreSQL database. Use `ABRA_DEVNET_DATABASE_URL`, a randomly generated server-only `ABRA_DEVNET_QUOTE_SECRET` of at least 32 characters, `ABRA_DEVNET_TREASURY` and the matching public `NEXT_PUBLIC_ABRA_DEVNET_TREASURY` for a dedicated test recipient. The recipient needs a funded Devnet system account and an initialized associated token account for test USDC. Set `ABRA_DEVNET_PROFILES=enabled` only in that isolated environment. No private wallet key is needed by the app. Use `ABRA_DEVNET_RPC` and `ABRA_READ_RPC` to replace public read endpoints.

The browser requests `POST /api/profile/quote`, verifies the transfer before signing, and submits the signature and original draft to `POST /api/profile/verify`. The server requires either a valid native creator signature or an exact finalized transaction, then stores a unique receipt and the profile in one PostgreSQL statement. `GET /api/profile/published?mint=...` returns the Devnet listing. A local test database and fixtures cover receipt handling. Public Devnet payments and hosted storage still require staging verification.

SOL quotes additionally require a server-only `PYTH_API_KEY` for the [Pyth Hermes latest price endpoint](https://docs.pyth.network/api-reference/hermes/latest-price-updates). Stale, missing or uncertain prices stop SOL quote creation. USDC testing is independent of this feed.

To test the actual SOL transfer verifier, start a disposable local Solana validator on port 18931 with its local faucet enabled, then run `pnpm exec tsx tests/local-profile-payment.ts`. The script generates temporary keys and accepts only the loopback endpoint. It does not exercise the hosted checkout service.

## Build

Node 22 or later and pnpm 9.15.4 are expected.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

Vercel uses the Next.js preset and `pnpm build`. The local SDK package is built first. Do not set `NEXT_PUBLIC_ENABLE_LIVE_TRADING=true` on a public deployment without funded Devnet launch, buy, sell, Raydium graduation and LP custody verification, an independent review and current program IDs. This branch contains no payer key or production transaction authority.

The earlier Raydium LaunchLab MVP is archived on `legacy/raydium-launchlab-mvp`.
