"use client";

import { useId, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Clock3,
  Gem,
  LockKeyhole,
  MoonStar,
  Orbit,
  Sparkles,
  Sun,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import type { Book, Action } from "../../lib/exit-lab/ledger";
import { launches, preview, type Launch } from "../../lib/exit-lab/launches";
import "./circle.css";
import { LaunchExtras } from "./LaunchExtras";
import { amountText } from "./shared";

type Props = { book: Book; apply: (a: Action) => void };
type Terms = ReturnType<typeof preview>;
const money = (x: number) =>
  x > 0 && x < 0.005
    ? "<$0.01"
    : x.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
const qty = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 5 });
const accents = ["#56ddff", "#b697ff", "#ffbb77"];
const emblems = [Sun, MoonStar, Orbit];
const tone = (i: number) => ({ "--lc": accents[i % accents.length] }) as CSSProperties;

// The outer halo fills with the backing ratio, capped at one full rotation.
function Familiar({ fraction, awakened }: { fraction: number; awakened: boolean }) {
  const uid = useId().replace(/[^a-z0-9]/gi, "");
  return (
    <svg viewBox="0 0 200 200" className={"lc-guardian" + (awakened ? " lc-awake" : "")} aria-hidden="true">
      <defs>
        <linearGradient id={"feather" + uid} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="white" />
          <stop offset=".45" stopColor="#d1e2ff" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
        <linearGradient id={"hood" + uid} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="currentColor" />
          <stop offset=".35" stopColor="#4659ab" />
          <stop offset="1" stopColor="#201b53" />
        </linearGradient>
      </defs>
      <g stroke="currentColor" fill="none">
        <circle cx="100" cy="100" r="86" opacity=".3" strokeDasharray="1 4.4" strokeWidth="3" />
        <circle cx="100" cy="100" r="78" opacity=".2" strokeWidth="2" />
        <circle
          cx="100"
          cy="100"
          r="78"
          strokeDasharray={Math.min(1, fraction) * 100 + " 100"}
          pathLength="100"
          transform="rotate(-90 100 100)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <g className="lc-orbits" opacity=".42">
          <path d="M100 31 160 134H40ZM100 169 40 66H160Z" />
          <circle cx="100" cy="100" r="68" strokeDasharray="22 6" />
        </g>
      </g>
      <g fill="currentColor">
        {[0, 90, 180, 270].map((n) => (
          <path
            key={n}
            transform={"rotate(" + n + " 100 100)"}
            d="M100 7 104 19 115 22 104 25 100 37 96 25 85 22 96 19Z"
          />
        ))}
      </g>
      <g className="lc-owl" strokeLinejoin="round">
        <path
          d="M78 102 Q41 84 42 138 L64 129 62 142 84 130M122 102 Q159 84 158 138 L136 129 138 142 116 130"
          fill={"url(#hood" + uid + ")"}
          stroke="currentColor"
        />
        <path
          d="M66 98 Q61 144 100 155 Q139 144 134 98"
          fill={"url(#feather" + uid + ")"}
          stroke="#12132b"
          strokeWidth="3"
        />
        <path
          d="M56 49 Q59 72 59 70 C44 97 68 125 100 120 C132 125 156 97 141 70 L144 49 124 61 Q100 51 76 61Z"
          stroke="#11192e"
          strokeWidth="4"
          fill={"url(#hood" + uid + ")"}
        />
        <path
          d="M62 77 Q86 62 100 89 Q114 62 138 77 Q149 106 100 121 Q51 106 62 77Z"
          fill={"url(#feather" + uid + ")"}
        />
        {[81, 119].map((x) => (
          <g key={x}>
            <circle cx={x} cy="92" r="12.5" fill="#111328" />
            <path d={"M" + (x - 8) + " 94q8 7 16 0q-8 14-16 0"} fill="currentColor" />
            <circle cx={x - 4} cy="87" r="3.2" fill="#fff" />
          </g>
        ))}
        <path d="M94 103 100 100 106 103 100 111Z" fill="#ffd780" />
        <path d="M92 68 100 58 108 68 100 79Z" fill="currentColor" stroke="#0a1031" />
        <path d="M94 68 100 61 100 74Z" fill="#fff" />
        <path d="M73 117 Q100 131 127 117 L124 123 Q100 137 76 123Z" fill="#28296a" />
        <path d="M100 118 108 127 100 138 92 127Z" stroke="#111537" strokeWidth="1.8" fill="#ffd67b" />
        <path d="M65 58 77 66 69 68ZM135 58 123 66 131 68Z" fill="#ffddae" />
      </g>
    </svg>
  );
}

function Amounts({ terms, symbol }: { terms: Terms; symbol: string }) {
  return (
    <dl className="lc-amounts">
      <div>
        <dt>Applied to sale</dt>
        <dd>{money(terms.accepted)}</dd>
      </div>
      <div>
        <dt>Cash returned</dt>
        <dd>{money(terms.refund)}</dd>
      </div>
      <div>
        <dt>Demo tokens</dt>
        <dd>
          {qty(terms.tokens)} {symbol}
        </dd>
      </div>
    </dl>
  );
}

function CrystalBall({ sale, amount }: { sale: Launch; amount: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [crowd, setCrowd] = useState(sale.crowd);
  const result = preview({ ...sale, crowd }, amount);
  return (
    <>
      <button
        type="button"
        className="lc-magic"
        onClick={() => {
          setCrowd(sale.crowd);
          ref.current?.showModal();
        }}
      >
        <Gem size={17} /> Crystal Ball <span>Test other outcomes</span>
        <ArrowRight size={15} />
      </button>
      <dialog ref={ref} aria-label="Crystal Ball" className="lc-modal">
        <div className="lab-row">
          <h2>
            <Sparkles size={20} /> Crystal Ball
          </h2>
          <button className="lc-close" aria-label="Close Crystal Ball" onClick={() => ref.current?.close()}>
            <X size={19} />
          </button>
        </div>
        <p>
          Imagine more or fewer backers for {sale.symbol}. Your {money(amount)} example stays fixed. These
          changes never affect the sale or your balance.
        </p>
        <div className="lc-prophecy" aria-live="polite">
          <div className="lc-orb">
            <span>{Math.round((100 * (amount + crowd)) / sale.cap)}%</span>of cap
          </div>
          <div>
            <strong>
              {!result.success
                ? "Minimum missed"
                : crowd + amount > sale.cap
                  ? "Shared pro rata"
                  : "Full allocation"}
            </strong>
            <p>
              {!result.success
                ? "Every backer gets a full refund."
                : crowd + amount > sale.cap
                  ? "Each backer receives the same fraction of their order."
                  : "Every order fits under the cap."}
            </p>
          </div>
        </div>
        <label className="lc-slider">
          <span>
            Other commitments <b>{money(crowd)}</b>
          </span>
          <input
            aria-label="Hypothetical other commitments"
            type="range"
            min="0"
            step="1"
            max={sale.cap * 2}
            value={crowd}
            onChange={(e) => setCrowd(Number(e.target.value))}
          />
        </label>
        <div className="lc-presets">
          {[
            [0, "No crowd"],
            [Math.max(0, sale.soft - Math.floor(amount)), "Minimum"],
            [sale.cap * 2, "2× cap"],
          ].map(([value, tag]) => (
            <button type="button" key={tag} onClick={() => setCrowd(+value)}>
              {tag}
            </button>
          ))}
        </div>
        <Amounts terms={result} symbol={sale.symbol} />
        <button type="button" className="lc-action" onClick={() => ref.current?.close()}>
          Back to launch
        </button>
      </dialog>
    </>
  );
}

function History({ sale }: { sale: Launch }) {
  const records = sale.history;
  const completed = records.filter((h) => h.outcome === "funded" && h.lockPromised > 0);
  const kept = completed.filter((h) => h.lockServed >= h.lockPromised).length;
  const refunds = records.filter((h) => h.outcome === "refunded").length;
  return (
    <div className="lc-history">
      <details>
        <summary>
          <span>
            <BookOpen size={17} /> Developer reputation
          </span>
          <strong>
            {sale.creator}
            <ChevronDown size={15} />
          </strong>
        </summary>
        <div className="lc-past">
          {records.length === 0 ? (
            <p>No sample history available.</p>
          ) : (
            records.map((h) => (
              <div key={h.project}>
                <b>{h.project}</b>
                <span>
                  {h.outcome === "refunded"
                    ? "Refunded"
                    : h.lockPromised > 0
                      ? h.lockServed + " of " + h.lockPromised + " lock days served"
                      : "No lock promised"}
                </span>
                <span>{h.updates} updates</span>
              </div>
            ))
          )}
        </div>
      </details>
      <div className="lc-counts">
        <div>
          <strong>{completed.length ? kept + " / " + completed.length : "—"}</strong>Locks honored
        </div>
        <div>
          <strong>{refunds}</strong>Refunded sales
        </div>
        <div>
          <strong>{records.reduce((n, h) => n + h.updates, 0)}</strong>Updates
        </div>
      </div>
    </div>
  );
}

function Sale({ sale, book, apply }: { sale: Launch } & Props) {
  const [input, edit] = useState("500");
  const [error, fail] = useState("");
  const remaining = sale.close - book.day;
  const open = remaining > 0;
  const record = book.pledges.find((p) => p.launch === sale.id);
  const total = sale.crowd + (record?.amount ?? 0);
  const done = !!record?.settled;
  const success = total >= sale.soft;
  const amount = record?.amount ?? Number(input);
  const valid = !!record || (/^\d+(\.\d{0,2})?$/.test(input) && amount >= 1 && amount <= book.cash);
  const terms = preview(sale, valid ? amount : 0);
  const unlock = sale.close + sale.lockDays;
  const extra = book.locks.find((l) => l.launch === sale.id)?.amount ?? 0;
  const local = launches.filter(
    (l) =>
      l.id !== sale.id && book.day >= l.close && book.pledges.some((p) => p.launch === l.id && !p.settled),
  );
  function act(a: Action) {
    try {
      fail("");
      apply(a);
    } catch (e) {
      fail(e instanceof Error ? e.message : "This action could not be completed.");
    }
  }
  const block =
    book.cash < 1
      ? "At least $1 of practice cash is needed."
      : amount > book.cash
        ? "Amount exceeds your practice balance."
        : "Enter at least $1 with up to two decimal places.";
  return (
    <div className="lc-grid">
      <div className="lc-left">
        <article className="lc-overview">
          <div className="lc-hero">
            <div>
              <span className="lc-label">
                {open ? "Pre-launch" : success ? "Minimum met" : "Minimum missed"} · {sale.symbol}
              </span>
              <h2>{sale.name}</h2>
              <p>{sale.blurb}</p>
              <div className="lc-meta">
                <span>
                  <UsersRound size={15} />
                  {qty(sale.backers + (record ? 1 : 0))} backers
                </span>
                <span>
                  <Clock3 size={15} />
                  {open ? remaining + "d left" : "Closed day " + sale.close}
                </span>
              </div>
            </div>
            <Familiar fraction={total / sale.cap} awakened={done} />
          </div>
          <div className="lc-progress">
            <div className="lab-row">
              <span>
                <b>{money(total)}</b> pledged
              </span>
              <strong>{((100 * total) / sale.cap).toFixed(1)}% of cap</strong>
            </div>
            <div className="lc-track">
              <div style={{ width: Math.min(100, (100 * total) / sale.cap) + "%" }} />
              <i style={{ left: (100 * sale.soft) / sale.cap + "%" }} />
            </div>
            <div className="lab-row">
              <span>Minimum {money(sale.soft)}</span>
              <span>Cap {money(sale.cap)}</span>
            </div>
          </div>
          <div className="lc-funds">
            <LockKeyhole size={17} />
            <div>
              <b>Creator liquidity · {money(sale.teamLP + extra)}</b>
              <p>
                {open
                  ? "Separate from the sale. If funded, the team’s pool liquidity stays locked for " +
                    sale.lockDays +
                    " days through day " +
                    unlock +
                    "."
                  : !success
                    ? "Sale canceled. Team liquidity released."
                    : book.day >= unlock
                      ? "The " + sale.lockDays + "-day team lock ended on day " + unlock + "."
                      : "Team liquidity stays locked until day " +
                        unlock +
                        " (" +
                        (unlock - book.day) +
                        " days left)."}
              </p>
            </div>
          </div>
          <LaunchExtras sale={sale} book={book} apply={apply} />
        </article>
        <div className="lc-record">
          <History sale={sale} />
        </div>
      </div>
      <section className="lc-ticket">
        <div className="lab-row">
          <h2>
            {done
              ? "Your receipt"
              : record
                ? "Your commitment"
                : open
                  ? "Reserve an allocation"
                  : "Sale closed"}
          </h2>
          <span className="lc-label">Day {sale.close} close</span>
        </div>
        {record ? (
          <div className="lc-committed" role="status">
            {done ? <Sparkles size={21} /> : <LockKeyhole size={20} />}
            <div>
              <strong>
                {done
                  ? success
                    ? "Allocation revealed"
                    : "Refund complete"
                  : open
                    ? "Locked until day " + sale.close
                    : "Ready to settle"}
              </strong>
              <p>
                {money(record.amount)} in practice cash pledged on day {record.day}.
              </p>
            </div>
          </div>
        ) : open ? (
          <div className="lc-entry">
            <label>
              <span>
                Virtual commitment <b>USD</b>
              </span>
              <div>
                <i>$</i>
                <input
                  autoComplete="off"
                  aria-label="Virtual commitment"
                  inputMode="decimal"
                  maxLength={13}
                  value={input}
                  onChange={(e) => {
                    fail("");
                    edit(amountText(e.target.value));
                  }}
                />
              </div>
            </label>
            <div className="lc-presets">
              {[100, 500, 1000].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={n === amount}
                  onClick={() => {
                    fail("");
                    edit(String(n));
                  }}
                >
                  {money(n)}
                </button>
              ))}
              <button type="button" onClick={() => edit(String(Math.floor(book.cash * 100) / 100))}>
                Max
              </button>
            </div>
            {!valid && (
              <p role="alert" className="lc-error">
                {block}
              </p>
            )}
          </div>
        ) : (
          <p className="lc-message">
            You didn’t enter this launch. No funds were deducted. Choose another open sale, or reset the
            practice account in Positions.
          </p>
        )}
        {(record || open) && (
          <>
            <div className="lc-rowtitle">
              <b>{done ? "Final allocation" : "Projected allocation"}</b>
              <span>
                {money(sale.tokenPrice)} / {sale.symbol}
              </span>
            </div>
            {valid ? (
              <Amounts
                terms={
                  done && record
                    ? { ...terms, accepted: record.accepted, refund: record.refund, tokens: record.tokens }
                    : terms
                }
                symbol={sale.symbol}
              />
            ) : (
              <p className="lc-message">Enter a valid commitment to see the split.</p>
            )}
            <p className="lc-rule">
              {!terms.success
                ? "Below the minimum, every pledge is refunded."
                : total + (record || !valid ? 0 : amount) > sale.cap
                  ? "Above the cap, everyone gets the same percentage of their order. The remainder returns to practice cash."
                  : "Pledges are fully allocated when the sale reaches its minimum and stays under its cap."}
            </p>
            {!done && open && !record && (
              <>
                <button
                  type="button"
                  className="lc-action"
                  disabled={!valid}
                  onClick={() => act({ type: "pledge", launch: sale.id, amount })}
                >
                  <LockKeyhole size={16} />
                  Lock {valid ? money(amount) : ""} in demo funds
                </button>
                <p className="lc-fine">One lock per sale. No early withdrawal or top-ups.</p>
              </>
            )}
            {open && record && (
              <>
                <button
                  type="button"
                  className="lc-action"
                  onClick={() => act({ type: "advance", days: remaining })}
                >
                  <Clock3 size={17} />
                  Advance to day {sale.close}
                </button>
                <p className="lc-fine">
                  Moves time for all positions and launches. Any earlier sales will also close.
                </p>
              </>
            )}
            {!open && record && !done && (
              <button
                type="button"
                className="lc-action"
                onClick={() => act({ type: "settle", launch: sale.id })}
              >
                <Sparkles size={17} />
                Reveal allocation &amp; refund
              </button>
            )}
            {done && (
              <p className="lc-fine">
                Refunds are in your demo balance. Tokens are simulated receipts and cannot be traded.
              </p>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="lc-error">
            {error}
          </p>
        )}
        {open && valid && <CrystalBall sale={sale} amount={amount} />}
        {local.length > 0 && (
          <p className="lc-message">You can also settle {local.map((l) => l.symbol).join(", ")} above.</p>
        )}
      </section>
    </div>
  );
}

export function LaunchCircle({ book, apply }: Props) {
  const [selected, set] = useState(() => {
    const pending = launches.findIndex((l) => book.pledges.some((p) => p.launch === l.id && !p.settled));
    return pending >= 0
      ? pending
      : Math.max(
          0,
          launches.findIndex((l) => book.day < l.close),
        );
  });
  return (
    <div className="lc" style={tone(selected)}>
      <div className="lab-title lc-title">
        <div>
          <h1>Launch Circle</h1>
          <p>Explore early allocations with fictional backers, liquidity locks and developer histories.</p>
        </div>
        <div className="lc-cash">
          <WalletCards size={18} />
          <span>Day {book.day}</span>
          <b>{money(book.cash)} demo cash</b>
        </div>
      </div>
      <div className="lc-options" role="group" aria-label="Select a launch">
        {launches.map((s, i) => {
          const pledge = book.pledges.find((p) => p.launch === s.id);
          const amount = s.crowd + (pledge?.amount || 0);
          const closed = book.day >= s.close;
          const Icon = emblems[i % emblems.length];
          return (
            <button
              type="button"
              style={tone(i)}
              key={s.id}
              aria-pressed={selected === i}
              onClick={() => set(i)}
            >
              <Icon size={21} />
              <div>
                <b>{s.symbol}</b>
                <span>
                  {pledge?.settled
                    ? "Receipt"
                    : closed
                      ? pledge
                        ? "Settle"
                        : "Closed"
                      : pledge
                        ? "Locked"
                        : s.close - book.day + "d left"}
                </span>
              </div>
              <strong>{Math.round((amount * 100) / s.cap)}%</strong>
            </button>
          );
        })}
      </div>
      <Sale sale={launches[selected]} key={launches[selected].id} book={book} apply={apply} />
    </div>
  );
}
