# ABRACADABRA — Solana LaunchLab MVP

An independent, non-custodial interface to Raydium LaunchLab. This is a new application; the earlier nine-module prototype remains in `../abracadabra-upgraded`. **Not ready for mainnet: a funded devnet coin was created, but the first buy was rejected on-chain with InvalidInput (6002).**

## Vercel preview

The Vite frontend requires `src/`, `package.json`, `tsconfig.json`, and `vite.config.ts`. Keep these files in GitHub; Vercel runs `npm run build` and serves `dist/`. The `api/` functions provide configuration, a read-only Solana RPC proxy, and a health endpoint. Transaction submission is always disabled in this Vercel preview, even if `ENABLE_SUBMISSIONS` is set in its environment. Metadata upload is unavailable on Vercel because this app's upload service requires durable disk storage; use a verified public metadata URL for local testing.

Do not replace this repository with the standalone single-file HTML prototype. Its browser-only launch, swap and payment demonstrations do not submit verified launchpad transactions. Vercel build success proves the preview can render; it does not clear the funded Devnet buy failure or enable mainnet use.

## Run locally

Requires Node 22.9+ (tested on Node 26) and a browser with Phantom, Solflare or Backpack, or the wallet's mobile browser.

```powershell
npm ci
npm run build
npm start
```

Open http://127.0.0.1:8081. The default is Solana **devnet**, using faucet SOL with no mainnet value. Do not open index.html directly: this app requires its server.

Transaction submissions are disabled by default. `ENABLE_SUBMISSIONS=true` is required to use the wallet launch/trade flow after funded devnet buying and selling have passed. The dedicated QA scripts connect directly to devnet and do not require this switch.

## Implemented

- Wallet connect/disconnect, account-change handling, and explicit wallet signing.
- Standard SPL token and bonding-curve creation through pinned Raydium SDK 0.2.87-alpha, with no automatic initial purchase.
- Live protocol settings and fee display, transaction simulation, expiring review, and wallet/payer/network checks.
- SOL-quoted LaunchLab buy/sell builders with user-selected slippage. Graduated pools link to Raydium.
- Durable browser receipt written **before** submission; confirmation polling, rechecking after reload, and expired-blockhash recovery. Only confirmed transactions are described as confirmed.
- Every required signature is verified on the exact reviewed message before submission. If RPC history cannot establish the result after expiry, the receipt remains unresolved rather than being labeled failed.
- Public metadata URL verification and optional wallet-authorized image/JSON upload service.
- Server-side RPC proxy with method allowlist, rate limits, and network verification before submission. RPC credentials stay on the server.

## Metadata

For local testing, provide an existing public HTTPS metadata JSON URL. Its `name` and `symbol` must match the form and `image` must be a public HTTPS URL. The metadata host must permit browser CORS access. The Download button produces a template; replace its image placeholder before hosting it.

To enable built-in uploads, copy `.env.example` to `.env` and set `PUBLIC_ORIGIN` to this app's public HTTPS origin. Set `DATA_DIR` to persistent storage. Image and metadata filenames are content hashes and never overwritten. The server currently stores uploads on disk; ephemeral/serverless storage is not appropriate. Back up this directory. A signed upload message authorizes one upload and expires after five minutes.

## Network and platform configuration

Keep `SOLANA_CLUSTER=devnet` during acceptance testing. Use a production RPC provider for a public release; public RPC rate limits are unsuitable for scale. `SOLANA_RPC_URL` may contain a credential and must stay server-side.

For mainnet, set `SOLANA_CLUSTER=mainnet-beta`, a matching RPC, and deliberately set both `ENABLE_SUBMISSIONS=true` and `ENABLE_MAINNET=true` only after the funded acceptance checks below. Both client and server verify the full genesis hash. Mainnet submission remains disabled otherwise.

`render.yaml` prepares a Render web service with a persistent disk for metadata, a health check, and submissions disabled. It requires a dedicated Git repository before Blueprint sync. The configured disk requires a paid Render web-service plan; syncing the Blueprint may incur charges. Set `SOLANA_RPC_URL` to a suitable devnet RPC endpoint and `PUBLIC_ORIGIN` to the deployed HTTPS URL in Render. The Blueprint has automatic deploys turned off. Do not switch on submissions until a funded devnet buy and sell pass and the browser-wallet flow is checked.

`LAUNCH_PLATFORM_ID` optionally selects an existing Raydium platform account owned by the correct LaunchLab program. Blank uses Raydium's network-specific default platform. **ABRACADABRA does not currently collect its own platform fees.** A custom platform account, fee recipients and fee policy must be set up separately and reviewed before use. The displayed creator/platform/protocol rates come from on-chain accounts.

Production hosting should set `HOST=0.0.0.0` behind HTTPS ingress. Keep `DATA_DIR` on persistent disk. If running behind a reverse proxy, configure Express trust-proxy for that exact topology before relying on IP rate limits. Shared public discovery, user accounts, moderation, indexed chart history and creator-fee claims are not implemented in this MVP. No predictive betting or artificial safety scores are part of the real launch flow.

## Verification

```powershell
npm test
node tests/browser.mjs
node tests/protocol-readonly.mjs
```

The last two require the local server and network access. Browser checks use installed Google Chrome. The protocol check only reads chain state and builds a launch transaction; its temporary mint signature cannot spend a wallet's funds.

`node tests/devnet-funded.mjs` uses the dedicated, locally generated QA wallet under ignored `data/`, on devnet only. A funded create succeeded on December 1, 2026, but the first buy was rejected by LaunchLab (6002), so selling was not tested. The test token uses placeholder metadata for SDK plumbing only. Review `artifacts/devnet-funded-report.json` before rerunning; each run creates a new test mint.

Before public mainnet use, complete a real browser-wallet acceptance run with valid hosted artwork/metadata: connect, reject signing, create, reload/recover receipt, confirm token and pool, buy, sell, test account switching and submission timeout recovery. Audit deployment configuration, upload abuse controls, dependency advisories, platform settings and fees. Test the mobile wallet browser on a physical device.

The dependency tree overrides `bigint-buffer` with the inspected pure-JavaScript `bigint-buffer-browser` and uses `jayson` 5.1.0, removing the vulnerable native addon and old stream-json parser. These are overrides outside the original dependencies' declared ranges, so SDK compatibility must be checked whenever they change. As of December 1, `npm audit --omit=dev` reported zero findings; this does not substitute for security review. The checked-in `.npmrc` also disables install scripts.

See `artifacts/VALIDATION.md` for observed results and outstanding blockers. No mainnet transaction has been signed or submitted.

## Sources

- https://github.com/raydium-io/raydium-sdk-V2 (installed SDK source and types are the implementation reference)
- https://github.com/raydium-io/raydium-docs-v1/blob/main/products/launchlab/code-demos.mdx
- https://solana.com/docs/tokens/basics/create-mint
