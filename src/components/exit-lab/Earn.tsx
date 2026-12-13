"use client";

import { useState, type CSSProperties } from "react";
import { ArrowRight, Clock3, Coins, LockKeyhole, RotateCcw, WalletCards } from "lucide-react";
import type { Book, Action } from "../../lib/exit-lab/ledger";
import { unlockDay } from "../../lib/exit-lab/ledger";
import { launches } from "../../lib/exit-lab/launches";
import { Coin, Dialog, Field, cash, num, pct, shortUsd, usd } from "./shared";
import type { Tab } from "./Workspace";

const pairs = [
  { id: "RABBIT", price: 0.05, tvl: 140000, volume: 32000, fee: 0.003, stake: 0.045 },
  { id: "ABRA", price: 0.4, tvl: 540000, volume: 76000, fee: 0.0025, stake: 0.06 },
  { id: "SOL", price: 120, tvl: 4200000, volume: 780000, fee: 0.0005, stake: 0.036 },
];
const terms = [
  { days: 0, extra: 0 },
  { days: 30, extra: 0.015 },
  { days: 90, extra: 0.035 },
];
type Props = {
  tab: "pools" | "stake" | "positions";
  book: Book;
  go: (t: Tab) => void;
  apply: (a: Action | { type: "reset" }) => void;
};
const rewards = (n: number) => (n > 0 && n < 0.01 ? "$" + n.toFixed(6) : usd(n));
export function Earn({ tab, book, go, apply }: Props) {
  const [index, select] = useState(0);
  const [term, choose] = useState(1);
  const [deposit, setValue] = useState("1000");
  const [move, moveBy] = useState(50);
  const [reset, confirm] = useState(false);
  const [bonus, showLock] = useState(0);
  const [message, notify] = useState("");
  const [error, fail] = useState("");
  const lp = tab === "pools",
    positions = tab === "positions";
  const item = pairs[index],
    amount = +deposit;
  const valid = /^\d+(\.\d{0,2})?$/.test(deposit) && amount >= 1 && amount <= book.cash;
  const apr = lp
    ? (item.volume * item.fee * 365) / (item.tvl + (valid ? amount : 0))
    : item.stake + terms[term].extra;
  const principal = book.positions.reduce((n, p) => n + p.amount, 0);
  const pending = book.positions.reduce((n, p) => n + p.pending, 0);
  const held =
    book.locks.filter((l) => !l.returned).reduce((a, l) => a + l.amount, 0) +
    book.pledges.filter((x) => !x.settled).reduce((n, x) => n + x.amount, 0);
  function act(a: Action | { type: "reset" }, label: string) {
    try {
      apply(a);
      notify(label);
      fail("");
      return true;
    } catch (e) {
      fail((e as Error).message);
      notify("");
      return false;
    }
  }
  function add() {
    if (
      valid &&
      act(
        {
          type: "deposit",
          asset: item.id + (lp ? "/USDC" : ""),
          kind: lp ? "pool" : "stake",
          amount,
          rate: apr,
          days: lp ? 0 : terms[term].days,
        },
        "Position added.",
      )
    )
      go("positions");
  }
  const r = 1 + move / 100;
  const LP = amount * Math.sqrt(r);
  const hold = (amount * (1 + r)) / 2;
  const earned = (amount * apr * 30) / 365;
  const heading = lp ? "Liquidity pools" : positions ? "Positions" : "Staking";
  return (
    <>
      <div className="lab-title">
        <div>
          <h1>{heading}</h1>
          <p>
            {lp
              ? "Practice supplying a balanced pair and compare it with holding."
              : positions
                ? "One virtual balance for pool deposits, staking and launch commitments."
                : "Stake a single asset or lock a pool position for extra rewards."}
          </p>
        </div>
        <div className="lab-actions">
          <span className="lab-cash">
            <WalletCards size={17} />
            {usd(book.cash)} available
          </span>
          <span className="lab-chip">Day {book.day}</span>
        </div>
      </div>
      {!!(error || message) && (
        <p className={error ? "lab-neg" : "lab-pos"} role="status">
          {error || message}
        </p>
      )}
      {!positions ? (
        <div className="lab-earn">
          <div className="lab-grid">
            <section className="lab-card">
              <div className="lab-row">
                <h2>{lp ? "Choose a pool" : "Choose an asset"}</h2>
                <span className="lab-chip">Sample rates</span>
              </div>
              <div className="lab-options">
                {pairs.map((a, i) => (
                  <button
                    key={a.id}
                    className="lab-option"
                    onClick={() => select(i)}
                    aria-pressed={index === i}
                  >
                    <div className="lab-stack">
                      <Coin symbol={a.id} />
                      {lp && <Coin symbol="USDC" />}
                    </div>
                    <div>
                      <b>
                        {a.id}
                        {lp ? " / USDC" : ""}
                      </b>
                      <small>
                        {lp
                          ? shortUsd(a.tvl) + " liquidity · " + pct(a.fee) + " fee"
                          : "Sample price " + usd(a.price)}
                      </small>
                    </div>
                    <div>
                      <b className="lab-pos">
                        {pct(lp ? (a.volume * a.fee * 365) / a.tvl : a.stake + terms[term].extra)}
                      </b>
                      <small>{lp ? "Pool fee APR" : "Sample APR"}</small>
                    </div>
                  </button>
                ))}
              </div>
              {lp ? (
                <p className="lab-small">
                  Pool fee APR uses one day of fictional volume at a constant rate. Your deposit increases the
                  pool size and reduces the share of fees per dollar.
                </p>
              ) : (
                <div className="lab-row lab-note">
                  <p>Already supplying liquidity? Stake the LP position from Positions.</p>
                  <button className="lab-link" onClick={() => go("positions")}>
                    Positions <ArrowRight size={16} />
                  </button>
                </div>
              )}
            </section>
            {lp ? (
              <section className="lab-card lab-grid">
                <div className="lab-row">
                  <h2>Pool vs. holding</h2>
                  <span className="lab-chip">30-day test</span>
                </div>
                <div className="lab-shock">
                  <label htmlFor="move">
                    {item.id} price change{" "}
                    <b>
                      {move > 0 ? "+" : ""}
                      {move}%
                    </b>
                  </label>
                  <input
                    id="move"
                    min={-90}
                    max={200}
                    value={move}
                    type="range"
                    onChange={(e) => moveBy(+e.target.value)}
                    style={{ "--fill": ((move + 90) * 100) / 290 + "%" } as CSSProperties}
                  />
                </div>
                {valid ? (
                  <>
                    <div className="lab-row">
                      <span>Hold both tokens</span>
                      <b>{usd(hold)}</b>
                    </div>
                    <div className="lab-row">
                      <span>Pool after fees earned</span>
                      <b>{usd(LP + earned)}</b>
                    </div>
                    <div className="lab-row">
                      <span>Difference after fees</span>
                      <b className={LP + earned > hold ? "lab-pos" : "lab-neg"}>{cash(LP + earned - hold)}</b>
                    </div>
                    <p className="lab-small">
                      Before fees, impermanent loss is {pct(1 - LP / hold)} relative to holding. Assumes USDC
                      stays at $1. This scenario does not change the practice balance.
                    </p>
                  </>
                ) : (
                  <p>Enter a valid amount to see the comparison.</p>
                )}
              </section>
            ) : (
              <section className="lab-card lab-grid">
                <div className="lab-row">
                  <h2>Reward timeline</h2>
                  <Coins size={19} />
                </div>
                {[7, 30, 90].map((d) => (
                  <div key={d} className="lab-reward">
                    <div className="lab-row">
                      <span>After {d} days</span>
                      <b>{valid ? usd((amount * apr * d) / 365) : "—"}</b>
                    </div>
                    <div>
                      <i style={{ width: (d * 100) / 90 + "%" }} />
                    </div>
                  </div>
                ))}
                <p className="lab-small">
                  Simple interest, without compounding. A term sets the earliest withdrawal date. Rewards
                  continue until you withdraw.
                </p>
              </section>
            )}
          </div>
          <section className="lab-card lab-grid">
            <h2>{lp ? "Add liquidity" : "Stake " + item.id}</h2>
            <Field value={deposit} title="Deposit amount" change={setValue} suffix="USD" />
            <div className="lab-pair">
              {[0.25, 0.5, 0.75, 1].map((n) => (
                <button
                  key={n}
                  className="lab-btn"
                  onClick={() => setValue((Math.floor(book.cash * 100 * n) / 100).toFixed(2))}
                >
                  {n === 1 ? "Max" : pct(n)}
                </button>
              ))}
            </div>
            {!lp && (
              <>
                <b>Minimum lock</b>
                <div className="lab-pair">
                  {terms.map((t, i) => (
                    <button key={i} className="lab-btn" aria-pressed={i === term} onClick={() => choose(i)}>
                      {t.days ? t.days + " days" : "Flexible"}
                    </button>
                  ))}
                </div>
              </>
            )}
            {valid ? (
              <div className="lab-break">
                <div className="lab-row">
                  <span>{item.id} amount</span>
                  <b>{num(amount / (lp ? 2 : 1) / item.price)}</b>
                </div>
                {lp ? (
                  <>
                    <div className="lab-row">
                      <span>USDC amount</span>
                      <b>{num(amount / 2)}</b>
                    </div>
                    <div className="lab-row">
                      <span>Share of pool</span>
                      <b>{pct(amount / (item.tvl + amount))}</b>
                    </div>
                    <div className="lab-row">
                      <span>24h volume</span>
                      <b>{usd(item.volume)}</b>
                    </div>
                  </>
                ) : (
                  <div className="lab-row">
                    <span>Withdraw from</span>
                    <b>Day {book.day + terms[term].days}</b>
                  </div>
                )}
                <div className="lab-row">
                  <span>Simulated APR</span>
                  <b>{pct(apr)}</b>
                </div>
                <div className="lab-row">
                  <span>30-day rewards</span>
                  <b className="lab-pos">{usd(earned)}</b>
                </div>
              </div>
            ) : (
              <p className="lab-neg" role="alert">
                Enter $1 or more within your available balance, with up to two decimals.
              </p>
            )}
            <button className="lab-primary" onClick={add} disabled={!valid}>
              {lp ? "Add demo liquidity" : "Stake demo funds"} <ArrowRight size={17} />
            </button>
            <p className="lab-small">
              Practice only. Each deposit uses a separate fixed-price example. Rates are fictional and no
              tokens move.
            </p>
          </section>
        </div>
      ) : (
        <>
          <section className="lab-card lab-grid">
            <div className="lab-row">
              <h2>Practice clock</h2>
              <Clock3 size={20} />
            </div>
            <p className="lab-small">
              Advancing time affects every lock, reward and launch deadline. Time only moves forward.
            </p>
            <div className="lab-actions">
              {[1, 7, 30, 90].map((days) => (
                <button
                  key={days}
                  className="lab-btn"
                  onClick={() => act({ type: "advance", days }, "Advanced to day " + (book.day + days) + ".")}
                >
                  +{days} {days === 1 ? "day" : "days"}
                </button>
              ))}
            </div>
            <div className="lab-four">
              <div>
                <small>Pool &amp; stake principal</small>
                <strong>{usd(principal)}</strong>
              </div>
              <div>
                <small>Pending launches</small>
                <strong>{usd(held)}</strong>
              </div>
              <div>
                <small>Unclaimed rewards</small>
                <strong className="lab-pos">{rewards(pending)}</strong>
              </div>
              <div>
                <small>Rewards collected</small>
                <strong>{rewards(book.claimed)}</strong>
              </div>
            </div>
          </section>
          <section className="lab-card lab-grid">
            <div className="lab-row">
              <h2>Pool &amp; stake positions</h2>
              <div className="lab-actions">
                <button className="lab-btn" onClick={() => go("pools")}>
                  Add liquidity
                </button>
                <button className="lab-btn" onClick={() => go("stake")}>
                  Stake
                </button>
              </div>
            </div>
            {!book.positions.length && (
              <p className="lab-small">
                No deposits yet. Add liquidity or stake demo funds to start earning practice rewards.
              </p>
            )}
            {book.positions.map((p) => {
              const locked = p.unlock > book.day;
              return (
                <div key={p.id} className="lab-position">
                  <div className="lab-row">
                    <Coin symbol={p.asset.split("/")[0]} />
                    <div>
                      <b>{p.asset}</b>
                      <small>
                        {p.kind === "stake" ? "Stake" : p.bonus ? "Staked LP" : "Pool"} ·{" "}
                        {pct(p.rate + p.bonus)} APR
                      </small>
                    </div>
                  </div>
                  <div>
                    <b>{usd(p.amount)}</b>
                    <small>{locked ? "Locked until day " + p.unlock : "Unlocked"}</small>
                  </div>
                  <div>
                    <b className="lab-pos">{rewards(p.pending)}</b>
                    <small>Rewards</small>
                  </div>
                  <div className="lab-actions">
                    <button
                      className="lab-btn"
                      disabled={p.pending <= 0}
                      onClick={() =>
                        act(
                          { type: "claim", id: p.id },
                          "Claimed " + rewards(p.pending) + " in practice rewards.",
                        )
                      }
                    >
                      Claim
                    </button>
                    {p.kind === "pool" && !p.bonus && (
                      <button className="lab-btn" onClick={() => showLock(p.id)}>
                        Stake LP
                      </button>
                    )}
                    {p.bonus > 0 ? (
                      <button
                        className="lab-btn"
                        disabled={locked}
                        onClick={() =>
                          act({ type: "unlock", id: p.id }, "Pool tokens unstaked. You can now withdraw.")
                        }
                      >
                        Unstake LP
                      </button>
                    ) : (
                      <button
                        className="lab-btn"
                        disabled={locked}
                        onClick={() =>
                          act(
                            { type: "withdraw", id: p.id },
                            "Principal and pending rewards returned to your practice balance.",
                          )
                        }
                      >
                        {locked && <LockKeyhole size={13} />}Withdraw
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
          <section className="lab-card lab-grid">
            <div className="lab-row">
              <h2>Launch commitments</h2>
              <button className="lab-link" onClick={() => go("launches")}>
                Launch Circle <ArrowRight size={14} />
              </button>
            </div>
            {book.locks.map((lock) => {
              const launch = launches.find((x) => x.id === lock.launch)!;
              const release = unlockDay(book, lock.launch);
              return (
                <div className="lab-row" key={lock.launch}>
                  <b>
                    {launch.symbol} creator reserve · {usd(lock.amount)}
                  </b>
                  {lock.returned ? (
                    <span>Released</span>
                  ) : book.day < launch.close ? (
                    <span>
                      Day {launch.close} if canceled, day {launch.close + launch.lockDays} if funded
                    </span>
                  ) : book.day < release ? (
                    <span>Locked until day {release}</span>
                  ) : (
                    <button
                      className="lab-btn"
                      onClick={() =>
                        act(
                          { type: "recoverLP", launch: lock.launch },
                          "Creator liquidity returned to practice cash.",
                        )
                      }
                    >
                      Release {launch.symbol}
                    </button>
                  )}
                </div>
              );
            })}
            {!book.pledges.length && !book.locks.length && (
              <p className="lab-small">No demo funds reserved for launches.</p>
            )}
            {book.pledges.map((p) => {
              const l = launches.find((x) => x.id === p.launch)!;
              return (
                <div key={p.launch} className="lab-row">
                  <b>
                    {l.symbol} · {usd(p.amount)}
                  </b>
                  {p.settled ? (
                    <span>
                      {num(p.tokens)} demo tokens · {usd(p.refund)} refunded
                    </span>
                  ) : book.day < l.close ? (
                    <span>Locked until day {l.close}</span>
                  ) : (
                    <button
                      className="lab-btn"
                      onClick={() =>
                        act({ type: "settle", launch: p.launch }, "Launch settled. Receipt updated.")
                      }
                    >
                      Settle {l.symbol}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
          <button className="lab-text" onClick={() => confirm(true)}>
            <RotateCcw size={14} />
            Reset practice account
          </button>
        </>
      )}
      {reset && (
        <Dialog title="Reset this practice account?" close={() => confirm(false)}>
          <p>
            This clears all simulated deposits, commitments, receipts and rewards. You’ll return to day 0 with
            $10,000. Saved trade plans stay in your Spellbook.
          </p>
          <button
            className="lab-primary"
            onClick={() => {
              act({ type: "reset" }, "Practice account reset.");
              confirm(false);
            }}
          >
            Reset account
          </button>
        </Dialog>
      )}
      {!!bonus && (
        <Dialog title="Stake your LP position" close={() => showLock(0)}>
          <p>
            Your pool principal stays in place. You earn an extra 3 percentage points of simulated APR until
            you unstake. Withdrawals are locked for 30 days, through day {book.day + 30}.
          </p>
          <button
            className="lab-primary"
            onClick={() => {
              act({ type: "lock", id: bonus, days: 30, bonus: 0.03 }, "LP position staked.");
              showLock(0);
            }}
          >
            Lock LP for 30 days
          </button>
        </Dialog>
      )}
    </>
  );
}
