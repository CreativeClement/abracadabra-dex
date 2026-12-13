# Abracadabra DEX

The public app opens on Solana mainnet markets. It reads GeckoTerminal pools and candles. DexScreener supplies a fallback market list, exact mint searches and Trade Lab snapshots. Cached public listings do not establish token identity, liquidity locks, trading eligibility or safety.

- `/swap` embeds Jupiter Plugin 1.0.18 for wallet-approved **real Solana swaps**. The pinned entry script loads on the swap route. Jupiter runs the quote, wallet connection and submission. Links may set one receiving mint. They cannot specify an amount, fee, recipient or signature. Non-default mints require a separate address review. The external jup.ag link opens the starting pair. Users must check the final quote in Jupiter and their wallet.
- `/launches` offers wallet-signed Token-2022 issuance on mainnet. Separate tabs cover third-party funding, liquidity locks, developer records and newly opened pools.
- `/earn` shows selected liquidity and liquid-staking yields from DefiLlama. Transactions take place on the named provider's site. Projections depend on changing APYs and exclude costs and changes in principal.
- `/multicharts` displays historical candles. Chart preferences and watchlists are browser-local.

## Launchpad

**Choose the funding route before creating a token.** For a presale or a raise with scheduled liquidity, start at `/launches?tab=funding` and check the provider's mint requirements. Standard issuance creates a new mint with the entire supply in your wallet. It creates no funding round, market, listing or liquidity lock.

### Standard mainnet issuance

1. In **Create token**, enter the name, ticker, supply, decimals and optional public HTTPS metadata URL. The on-chain name, ticker and URL are permanent. Content hosted at that URL can change.
2. Connect a Solana wallet that supports transaction signing. Review the exact mint, recipient, account rent and network fee. The app checks the balance and simulates the transaction before requesting approval. Simulation spends no SOL.
3. **Approval spends real SOL.** The connected wallet is the only signer and payer. One transaction creates the Token-2022 mint and creator's associated token account, issues the full supply and revokes mint and metadata update authorities. Freeze authority is unset. The server reconstructs and relays the signed issuance without holding a private key.
4. Keep the mint and transaction signature. If the receipt is uncertain, check both in Solana Explorer before starting again. The tab can recover the signed receipt when session storage is available.
5. Once Solana finalizes the signed issuance successfully, the Presto launch kit lets you download a PNG or open a sharing draft. The receipt warns if current accounts cannot be matched to their opening state. Later transfers or burns can change balances. The kit shows the initial supply and remains available with that warning.

**Protected launches stay disabled by design.** The 1.5% wallet cap, bonding curve, creator escrow and migration at 85 SOL do not apply to a standard mint. Abracadabra's own swap, graduation, fee and reward programs also remain disabled. Standard issuance and Jupiter work independently of the staged SDK. See [release readiness](RELEASE-READINESS-2026-12-13.md).

### Funding, locks and developer records

- **Pre-launch** (`?tab=funding`) lists supported [Metaplex Genesis](https://www.metaplex.com/docs/smart-contracts/genesis) launch pools and presales alongside open [MetaDAO](https://metadao.fi/companies) USDC raises. Check eligibility, allocation, fees, withdrawal rules and refunds with the provider. All commitments and claims happen there. Listings can be empty or incomplete. A configured liquidity schedule alone cannot establish current custody.
- **Lock liquidity** (`?tab=locks`) links to provider tools. [Raydium Burn & Earn](https://docs.raydium.io/user-flows/burn-and-earn) permanently escrows LP principal. Verify a standard Raydium CPMM position using its lock address or Fee Key mint. A pool address alone shows the shared vault balance, which anyone can increase by sending LP tokens. The checker excludes CLMM positions, direct burns and Meteora locks.
- **Dev reputation** (`?tab=developers`) checks up to 8 recent finalized wallet transactions on the public fallback or 12 with `ABRA_READ_RPC`. A creation requires a verified wallet signature and an SPL Token or Token-2022 mint initialization naming that wallet as initial mint authority. Older activity, unavailable transactions and other authority arrangements may be missed. Results establish neither identity nor trustworthiness.
- **New pools** (`?tab=pools`) lists recent pool openings with provider timestamps. A pool opening time can differ from the mint creation time.

## Token Data

The Token Data page reads finalized Solana mint accounts. It checks SPL Token and Token-2022 mints, supported metadata and the bound v3 launch pool on Devnet. A lookup alone gives no right to edit a profile. Drafts are saved in IndexedDB per network and mint and can be downloaded as JSON. Files go to the validation API for dimension checks and WebP conversion. Remote image URLs are text only. Mainnet lookup is read-only.

## Profile staging

The default release keeps checkout and publication off. The separate Devnet paths support a creator-signed native base profile or a base update signed by the recognized metadata editor. Paid updates use $15 worth of test SOL at the Pyth SOL/USD price or 15 Circle Devnet USDC. The $9 ABRA option, takeover reviews and spotlight are estimates only. Publishing changes the terminal profile and leaves on-chain metadata unchanged.

For a private staging deployment, apply `migrations/005_devnet_profiles.sql` to a dedicated PostgreSQL database. Use `ABRA_DEVNET_DATABASE_URL`, a randomly generated server-only `ABRA_DEVNET_QUOTE_SECRET` of at least 32 characters, `ABRA_DEVNET_TREASURY` and the matching public `NEXT_PUBLIC_ABRA_DEVNET_TREASURY` for a dedicated test recipient. The recipient needs a funded Devnet system account and an initialized associated token account for test USDC. Set `ABRA_DEVNET_PROFILES=enabled` only in that isolated environment. No private wallet key is needed by the app. Use `ABRA_DEVNET_RPC` to replace the public Devnet endpoint. See [Build](#build) for mainnet RPC requirements.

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

Vercel uses the Next.js preset and `pnpm build`. The local SDK package is built first. Keep `NEXT_PUBLIC_ENABLE_LIVE_TRADING` unset or false. No payer keys are needed on the Abracadabra server.

Use a mainnet provider with adequate capacity for `ABRA_READ_RPC`. Despite its name, this server endpoint also handles simulation, signed transaction submission and receipt checks for `/api/issue`. A read-only provider will block submission. `NEXT_PUBLIC_MAINNET_RPC_URL` configures the browser's wallet connection and must contain no secrets. Public RPC fallbacks are rate-limited.

The earlier Raydium LaunchLab MVP is archived on `legacy/raydium-launchlab-mvp`.
