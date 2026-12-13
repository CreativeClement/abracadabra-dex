# Abracadabra DEX

The public app opens on Solana mainnet markets. It reads GeckoTerminal pools and candles. DexScreener supplies a fallback market list, exact mint searches and Trade Lab snapshots. Cached public listings do not establish token identity, liquidity locks, trading eligibility or safety.

- `/swap` embeds Jupiter Plugin 1.0.18 for wallet-approved **real Solana swaps**. The pinned entry script loads on the swap route. Jupiter runs the quote, wallet connection and submission. Links may set one receiving mint. They cannot specify an amount, fee, recipient or signature. Non-default mints require a separate address review. The external jup.ag link opens the starting pair. Users must check the final quote in Jupiter and their wallet.
- `/launches` lists newly opened pools with provider timestamps. It does not offer early funding, creator ratings or liquidity guarantees.
- `/earn` shows selected liquidity and liquid-staking yields from DefiLlama. Transactions take place on the named provider's site. Projections depend on changing APYs and exclude costs and changes in principal.
- `/multicharts` displays historical candles. Chart preferences and watchlists are browser-local.

Abracadabra's own launch, swap, graduation, fee, escrow and reward programs remain disabled. The Jupiter integration is independent of the staged Abracadabra SDK and its Devnet settings. Do not use the legacy trading flag to enable launches or deposits. Review [the protocol readiness record](RELEASE-READINESS-2026-12-13.md) before any native release.

The Token Data page reads finalized Solana mint accounts. It checks SPL Token and Token-2022 mints, supported metadata and the bound v3 launch pool on Devnet. A lookup alone gives no right to edit a profile. Drafts are saved in IndexedDB per network and mint and can be downloaded as JSON. Files go to the validation API for dimension checks and WebP conversion. Remote image URLs are text only. Mainnet lookup is read-only.

## Profile staging

The default release keeps checkout and publication off. The separate Devnet paths support a creator-signed native base profile or a base update signed by the recognized metadata editor. Paid updates use $15 worth of test SOL at the Pyth SOL/USD price or 15 Circle Devnet USDC. The $9 ABRA option, takeover reviews and spotlight are estimates only. Publishing changes the terminal profile and leaves on-chain metadata unchanged.

For a private staging deployment, apply `migrations/005_devnet_profiles.sql` to a dedicated PostgreSQL database. Use `ABRA_DEVNET_DATABASE_URL`, a randomly generated server-only `ABRA_DEVNET_QUOTE_SECRET` of at least 32 characters, `ABRA_DEVNET_TREASURY` and the matching public `NEXT_PUBLIC_ABRA_DEVNET_TREASURY` for a dedicated test recipient. The recipient needs a funded Devnet system account and an initialized associated token account for test USDC. Set `ABRA_DEVNET_PROFILES=enabled` only in that isolated environment. No private wallet key is needed by the app. Use `ABRA_DEVNET_RPC` and `ABRA_READ_RPC` to replace public read endpoints.

The browser requests `POST /api/profile/quote`, verifies the transfer before signing, and submits the signature and original draft to `POST /api/profile/verify`. The server requires either a valid native creator signature or an exact finalized transaction, then stores a unique receipt and the profile in one PostgreSQL statement. `GET /api/profile/published?mint=...` returns the Devnet listing. A local test database and fixtures cover receipt handling. Public Devnet payments and hosted storage still require staging verification.

SOL quotes additionally require a server-only `PYTH_API_KEY` for the [Pyth Hermes latest price endpoint](https://docs.pyth.network/api-reference/hermes/latest-price-updates). Stale, missing or uncertain prices stop SOL quote creation. USDC testing is independent of this feed.

To test the actual SOL transfer verifier, start a disposable local Solana validator on port 18931 with its local faucet enabled, then run `pnpm exec tsx tests/local-profile-payment.ts`. The script generates temporary keys and accepts only the loopback endpoint. It does not exercise the hosted checkout service.

## Trade Lab and token research

- Open **True Names** from a pool on `/screener` to compare token addresses, see which pools share a mint and save exact matches to your watchlist.
- Use **Test exit** to take that mint to `/exit-lab`. Explore trade size, liquidity loss and price impact, save a plan in the Spellbook or export a CSV.
- The practice ledger and its tests remain in source for development. No public route consumes its fictional campaigns, balances, pledges or rewards.

See [the walkthrough and model assumptions](LAB.md) for details and test instructions.

## Build

Use Node 24 and pnpm 9.15.4 for local tests. Set `LIVE_LAUNCH_FEED=1` to include both external market provider checks.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

Vercel uses the Next.js preset and `pnpm build`. The local SDK package is built first. Do not set `NEXT_PUBLIC_ENABLE_LIVE_TRADING=true` on a public deployment without funded Devnet launch, buy, sell, Raydium graduation and LP custody verification, an independent review and current program IDs. No payer keys or transaction authority are needed on the Abracadabra server.

The earlier Raydium LaunchLab MVP is archived on `legacy/raydium-launchlab-mvp`.
