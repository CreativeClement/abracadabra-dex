# AbraCadabra release readiness — December 13, 2026

## Release scope

**Keep protected launches gated.** Leave `NEXT_PUBLIC_ENABLE_LIVE_TRADING` unset or false. Standard Token-2022 issuance and Jupiter swaps have separate mainnet paths. Neither requires Abracadabra's staged programs. This record describes the implementation and verification limits. It does not certify a production deployment or a funded mainnet transaction.

### Mainnet actions and evidence

- **Standard issuance** uses one creator wallet as payer and sole signer. `/api/issue` checks the cluster, rent, fee, balance and simulated account state. The client checks the transaction against the review. The server reconstructs the signed transaction before relaying it. The wallet pays real SOL and receives the full supply. The transaction revokes mint and metadata update authorities. Freeze authority starts unset. Issuance alone creates no pool, price, escrow, holder cap or migration.
- **Receipt handling** unlocks the launch kit only when Solana finalizes the signed issuance successfully. A simulation or wallet signature alone cannot establish issuance. The server separately checks current supply, creator balance and authorities. If it cannot verify the opening state, the receipt shows a warning and the kit remains available. Transfers and burns can change balances after issuance. After an ambiguous submission, reconcile the mint and signature in Explorer before starting another issuance.
- **Swaps and yields** use Jupiter's wallet-approved mainnet interface and separate provider sites, respectively. No Jupiter transaction was signed during release testing. The market feed shows real pool data and recent openings. A listing cannot establish liquidity custody or execution quality.
- **Funding** stays with the provider. Genesis launch pool and presale links require a finalized mainnet match for the Metaplex sale, mint and deposit window. The recorded authority can differ from the developer. A configured LP release schedule cannot prove current custody. For MetaDAO, the app checks the supported launch address derivation and freshness of the public USDC feed. Balances and deadlines remain provider reports. Verify terms and eligibility before committing. Abracadabra handles no deposits, claims or refunds for either provider.
- **LP checks** reconcile a Raydium CPMM lock address or Fee Key mint against its position, pool, LP mint and shared vault at a finalized slot. The vault percentage uses total outstanding LP supply and covers all deposits. A pool lookup alone cannot establish a lock. Raydium Burn & Earn is irreversible. CLMM positions, direct burns and other providers are outside this verifier.
- **Developer records** inspect up to 8 recent finalized transactions per wallet on public fallback RPC or 12 on configured RPC. Each recorded creation requires a valid wallet signature and a supported mint initialization naming the wallet as initial authority. Missing history, unavailable receipts and different launch structures limit coverage. These records cannot establish identity or safety.
- **Exit ladder** uses hypothetical targets and a trailing exit against a liquidity snapshot. The calculator never tracks prices or places orders. See [Trade Lab assumptions](LAB.md#exit-ladder).

### Operational checks

Validate mainnet RPC capacity, simulation, transaction relay and receipt lookup in the intended environment. The server's `ABRA_READ_RPC` must allow signed transaction submissions for issuance. The public fallback is rate-limited. Keep secrets out of `NEXT_PUBLIC_MAINNET_RPC_URL`. Exercise wallet rejection, account changes, expired quotes, missing receipts and provider outages. Unit tests, unsigned simulations and read-only account lookups cannot verify wallet approval or funded settlement end to end.

## Earlier native launchpad review

The earlier preview at commit `0c47972` used sample pools and disabled launch and trade actions. The SDK and Next.js build passed locally after UI corrections. The preview showed unavailable routing and removed live guard and Sybil scan claims from sample results. The draft editor showed every review field, blocked invalid mint and URL input, and kept checkout off. The current editor saves browser drafts.

### Outstanding conditions for protected launches and profile settlement

1. No verified public Devnet deployment or confirmed launch, buy, sell, graduation, and LP custody transaction. A finalized read at Devnet slot 532621129 returned no account for the retained test payer or any of the three staged programs. A separate local wrapped SOL run passed launch, buy, sell and graduation with 218,217,790 of 218,217,790 issued LP units in the expected vault.
2. Protocol safety needs independent review, including upgrade authority and fee collection. Local-validator tests with a cloned Raydium Devnet program do not prove public-network behavior.
3. Native trading requires verified program IDs, protocol-specific pool data and public-network state checks. Third-party market feeds cannot establish those conditions. The 1.5% cap, bonding curve, creator escrow and 85 SOL migration remain gated.
4. The editor verifies mint accounts and saves browser drafts. Server code for private Devnet staging checks the editor, artwork, signed quote, payment and unique receipt. It requires a configured PostgreSQL database, quote secret, test recipient and a Pyth key for SOL. Public payment, moderation, publication, on-chain metadata edits and ABRA settlement remain unavailable.
5. The production RPC and service stack need operational validation. Solana's public RPC endpoints are for testing and are rate-limited.

Earlier editor preview checks returned HTTP 200 for `/enhanced-data` and the USDC metadata lookup, and 422 for a non-mint address. Checkout was disabled. Local PostgreSQL receipt checks passed. A separate local validator confirmed a SOL test transfer and exact transaction matching. This evidence cannot authorize protected trading or mainnet profile payments.
