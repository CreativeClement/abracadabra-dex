# Abracadabra Trade Lab

The public `/exit-lab` page loads a DexScreener market snapshot for wrapped SOL by default. A screener row opens the exact base mint with `?mint=PUBLIC_ADDRESS`. Failed lookups show a retry or a manual form. The calculator neither executes orders nor sets a stop on-chain.

## True Names

Choose **True Names** in a screener row to freeze the current page while inspecting it. Compare tokens with the same ticker, paste a known mint to check every character, and expand a pool to copy its address or open its chart. **Test exit** carries the selected mint into Trade Lab. The watchlist follows addresses, even across pools. An exact match only establishes identity with the entered address. It cannot establish that a token is safe.

## Using the calculator

1. Check the full mint and the snapshot time. Adjust entry, position size, stop, target and loss budget.
2. Set the liquidity reduction and exclude the largest pool. Compare the modeled stop and gap outcomes. **Size to budget** searches for the largest position satisfying the modeled stop loss.
3. Expand **Exit ladder** to compare taking profits in stages with recovering the initial cost at twice the entry price. Change the assumed peak to see which sales would happen.
4. **Save plan** stores the base plan and snapshot in the browser's Spellbook. Export CSV includes inputs, fee assumptions, exit scenarios and pool allocations. Ladder edits stay in the current view and are omitted from saved plans and CSV files. The swap link opens a separate Jupiter workflow. No amount or approval transfers from the plan.

## Model assumptions

### Trade Lab

- Use the all-in USD entry price. Quantity is position cost divided by entry. Modeled P&L at an exit price equals proceeds on the marked quantity less the original position cost. The gap case doubles the percentage drop to the stop, with a price floor of zero.
- Each enabled venue is normalized to a balanced constant-product pool. For liquidity L, removed fraction d and fee fraction f, reserve R = L × (1 − d) / 2. Selling marked input x returns R × x × (1 − f) / (R + x × (1 − f)). The optimizer equalizes marginal proceeds over active venues. Both sides shrink together. The model keeps USD liquidity constant across price moves within a scenario.
- Maximum position uses a cent-level search for the largest cost basis within the requested loss at the stated stop. Exit cost limit is a separate calculation at entry. It includes assumed fees and impact. No sale is triggered and there is no guaranteed maximum loss.
- DexScreener returns a potentially incomplete, cached view. Rows must be for Solana, match the full case-sensitive base mint, have a distinct valid pool address and positive reported USD liquidity. The reference is the liquidity-weighted median of usable USD prices. Only the public mint is sent to the provider. Browser retrieval time is not an on-chain timestamp. The user can edit all assumed fees, which start at 30 basis points.
- Concentrated ranges, route availability, quote conversion, transfer restrictions, taxes, changing token prices and execution costs can make real results very different. Even with a small modeled loss, all funds may be at risk.

### Exit ladder

Set two increasing targets above entry, the percentage of the **original** position to sell at each, a peak and a trailing distance. The percentages can total at most 100%. The scenario assumes a rise to the peak followed by a decline. It skips targets above the peak and sells the remaining tokens at the peak price multiplied by one minus the trailing fraction.

For example, sell 30% at 2.5× and 40% at 6× with a 20% trail. A peak of 4× reaches only the first target. The remaining 70% exits at 3.2× in the model. **Cost still at risk** is the original position cost less net proceeds from reached targets, floored at zero. The final P&L also includes the assumed trailing sale.

**Use 2× recovery** finds the smallest share that would repay the original cost at twice the entry price after modeled fees and impact. It rounds up to a whole basis point of the position. Selling half usually falls short. With thin liquidity even selling everything may fall short, in which case the preset is unavailable.

Each sale uses the same stressed USD pool depth at its own price. Earlier fills do not deplete later reserves in this calculation. The page does no price tracking and places no orders. Gaps, partial fills, changing depth and failed transactions can invalidate the result.

## Archived development simulations

The following models remain in the source and automated tests only. They are disconnected from the public app. No simulated balance or receipt can authorize a transfer.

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

The separate [Launchpad](README.md#launchpad) uses wallet-signed mainnet issuance, provider funding links, Raydium account checks and a limited window of finalized wallet history. Protected Abracadabra launches remain gated. The archived ledger supplies none of these records. Local practice balances and simulated receipts must never authorize a transfer.
