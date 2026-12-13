# Abracadabra Trade Lab and Launch Circle

This update adds a simulation workspace at `/exit-lab` in the Abracadabra Next.js app. The home page links to it and each screener row has a **Test exit** action. The route accepts `?tab=launches`, `?tab=pools`, `?tab=stake`, and `?tab=positions`. Opening it with `?mint=PUBLIC_ADDRESS` fills the public mint lookup. Loading the market requires an explicit click.

## True Names

Choose **True Names** in a screener row to freeze the current page while inspecting it. Compare tokens with the same ticker, paste a known mint to check every character, and expand a pool to copy its address or open its chart. **Test exit** carries the selected mint into Trade Lab. The watchlist follows addresses, even across pools. An exact match only establishes identity with the entered address. It cannot establish that a token is safe.

The sample button opens fictional rows and an isolated practice watchlist. It does not send those rows to external data services or add them to the regular watchlist.

## A five-minute walkthrough

1. In **Trade Lab**, try RABBIT. A $2,500 position with a 50% liquidity reduction and a stop 8% below entry exceeds a $250 modeled loss budget. Select **Size to budget** to reduce the position to about $1,960. Exclude the largest pool and see how the result changes. Move the cursor over the chart or use the arrow keys.
2. **Find mint** can read a public token’s Solana pools using DexScreener. Try wrapped SOL. You can also enter a custom price and liquidity amount. **Save plan** keeps a snapshot in the local Spellbook. Export CSV includes the price inputs, exit scenarios, fee assumptions and per-pool allocation.
3. In **Launches**, check LUMEN’s developer record, lock a virtual creator reserve, and open **Crystal Ball**. Adjust the imagined crowd and watch the receipt change. This exercise has no effect on your balance or the campaign. Download a fictional launch card if desired.
4. Commit $500 of practice funds to each of LUMEN, MIST and NOVA **before advancing the clock**. Advance to each close and reveal the result. LUMEN is over its cap. MIST meets its minimum with $500. NOVA falls short. Unsettled funds stay reserved until you collect the receipt from Launches or Positions.
5. Under **Pools**, compare holding a pair versus providing liquidity as one token changes price. Add virtual liquidity. In **Positions** stake the LP receipt for a 30-day lock. **Staking** also offers single-asset examples. Advance the same practice clock, claim rewards and test the withdrawal rules.

## How to interpret results

The $10,000 practice account is stored in the browser. Time advances only through the controls. Clearing site data or resetting Positions clears the account. Saved plans use a separate browser storage key. This is a local model with editable client state, not a shared record or proof of asset custody. The app's existing wallet provider remains unchanged. The workspace has no transaction, signature, payment or wallet-approval logic.

### Trade Lab

- Use the all-in USD entry price. Quantity is position cost divided by entry. Modeled P&L at an exit price equals proceeds on the marked quantity less the original position cost. The gap case doubles the percentage drop to the stop, with a price floor of zero.
- Each enabled venue is normalized to a balanced constant-product pool. For liquidity L, removed fraction d and fee fraction f, reserve R = L × (1 − d) / 2. Selling marked input x returns R × x × (1 − f) / (R + x × (1 − f)). The optimizer equalizes marginal proceeds over active venues. Both sides shrink together. The model keeps USD liquidity constant across price moves within a scenario.
- Maximum position uses a cent-level search for the largest cost basis within the requested loss at the stated stop. Exit cost limit is a separate calculation at entry. It includes assumed fees and impact. No sale is triggered and there is no guaranteed maximum loss.
- DexScreener returns a potentially incomplete, cached view. Rows must be for Solana, match the full case-sensitive base mint, have a distinct valid pool address and positive reported USD liquidity. The reference is the liquidity-weighted median of usable USD prices. Only the public mint is sent to the provider. Browser retrieval time is not an on-chain timestamp. The user can edit all assumed fees, which start at 30 basis points.
- Concentrated ranges, route availability, quote conversion, transfer restrictions, taxes, changing token prices and execution costs can make real results very different. Even with a small modeled loss, all funds may be at risk.

### Launches

- Backers, popularity, creator identities, prior outcomes, lock histories and update counts are fixtures. Developer reputation shows individual commitments and the counts behind them. These are not identity checks, endorsements or on-chain findings.
- A creator can lock a separate demo reserve. That reserve does not count toward funding or reward allocation. It becomes recoverable at close if the minimum is missed, or after the published lock if funded. The additional reserve never changes the fictional team amount printed on the public demo card.
- Each user can commit once per campaign before close. When total commitments miss the minimum, the whole amount is refundable. Otherwise, accepted dollars are the commitment times the smaller of one and cap divided by total commitments. Unallocated dollars return to cash at settlement. Receipts are illustrative and cannot trade.
- Downloaded cards identify themselves as fictional and contain no user amounts or wallet data. No content is posted or sent by the app.

### Liquidity and staking

Each deposit models its own constant-price example. Pool fee APR annualizes sample daily volume times the fee divided by pool TVL including the deposit. In the separate 30-day price stress test, a balanced position of cost V at price multiple r becomes V × √r before fees. Holding becomes V × (1 + r) / 2. The price scenario does not modify practice balances. Rewards use simple APR and a 365-day year. A fixed term is a minimum lock. Staked LP positions continue to receive the simulated bonus until unstaked. Unstake before withdrawing. Early withdrawals and duplicate settlements are rejected.

## Run and verify

Use pnpm 9.15.4 as pinned in the repository. Tests use the Node type stripper and resolver hooks available in Node 24.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

For a live version, campaign records and creator history would need verifiable sources, plus reviewed and deployed programs for custody, allocations, vesting, refunds and LP releases. Local state must never authorize a transfer.
