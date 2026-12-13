"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  LockKeyhole,
  Orbit,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { PrestoFamiliarSvg } from "@/components/PrestoFamiliar";
import { validateNativeMint, type NativeMintInput } from "@/lib/nativeMint";
import {
  reconstruct,
  signedPlan,
  walletSignature,
  type Quote,
  type Receipt,
  type Outcome,
} from "@/lib/issuance";
import { LaunchKit } from "./LaunchKit";

const initial: NativeMintInput = { name: "", symbol: "", supply: "", decimals: 6, uri: "" };
const storeKey = "abra:latest-mint-receipt:1";
const sol = (n: number) => (n / 1e9).toFixed(9).replace(/0+$/, "").replace(/\.$/, "") + " SOL";
const pending: Outcome = { state: "pending", message: "Checking for a finalized transaction…" };
const timeLimit = 45;
async function request<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/issue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data?.error || "Mainnet did not respond. Try again.");
  return data;
}

function ReceiptPanel({ receipt, clear }: { receipt: Receipt; clear: () => void }) {
  const [outcome, result] = useState<Outcome>(pending);
  const [attempt, retry] = useState(0);
  const { quote: q, signature } = receipt;
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const started = Date.now();
    const read = async () => {
      let next: Outcome;
      try {
        next = await request<Outcome>({ action: "status", receipt });
      } catch {
        next = {
          state: "pending",
          message: "Waiting for a mainnet response. Check Explorer before attempting another launch.",
        };
      }
      if (!active) return;
      if (next.state === "pending") {
        if (Date.now() - started < 95000) timer = window.setTimeout(read, 5000);
        else
          next = {
            state: "unknown",
            message:
              "Confirmation is taking longer than expected. Check the transaction and mint before trying again.",
          };
      }
      result(next);
    };
    result(pending);
    void read();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [receipt, attempt]);
  const done = outcome.state === "finalized";
  return (
    <section aria-live="polite">
      <h3 className={done ? "lp-ok" : ""}>
        {done ? "Issuance finalized" : outcome.state === "failed" ? "Launch failed" : "Launch receipt"}
      </h3>
      <p>{outcome.message}</p>
      <dl className="lp-data">
        <div>
          <dt>Token</dt>
          <dd>
            {q.input.name} · {q.input.symbol}
          </dd>
        </div>
        <div>
          <dt>Initial supply</dt>
          <dd>{q.input.supply}</dd>
        </div>
        <div className="lp-address">
          <dt>Mint</dt>
          <dd>
            <a
              className="lp-code"
              href={"https://explorer.solana.com/address/" + q.mint}
              target="_blank"
              rel="noopener noreferrer"
            >
              {q.mint} ↗
            </a>
          </dd>
        </div>
        <div className="lp-address">
          <dt>Transaction</dt>
          <dd>
            <a
              className="lp-code"
              href={"https://explorer.solana.com/tx/" + signature}
              target="_blank"
              rel="noopener noreferrer"
            >
              {signature} ↗
            </a>
          </dd>
        </div>
      </dl>
      {done ? (
        <>
          <a className="lp-btn" href="/launches?tab=locks">
            Set up and lock liquidity <ArrowRight size={17} />
          </a>
          <div className="lp-foot">
            <a className="lp-link" href={"/launches?tab=developers&wallet=" + q.creator}>
              View creator record
            </a>
            <a className="lp-link" href={"/enhanced-data?network=mainnet-beta&mint=" + q.mint}>
              Token profile →
            </a>
          </div>
          <LaunchKit
            name={q.input.name}
            symbol={q.input.symbol}
            mint={q.mint}
            signature={signature}
            supply={q.input.supply}
          />
        </>
      ) : (
        outcome.state !== "failed" && (
          <button
            disabled={outcome.state === "pending"}
            className="lp-btn sub"
            onClick={() => retry((n) => n + 1)}
          >
            {outcome.state === "pending" ? "Confirming…" : "Check receipt again"}
          </button>
        )
      )}
      {outcome.state !== "pending" && (
        <div className="lp-foot">
          <button type="button" onClick={clear}>
            Close receipt and start a new token
          </button>
        </div>
      )}
    </section>
  );
}

export function Studio() {
  const { publicKey, signTransaction } = useWallet();
  const [input, edit] = useState(initial);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [stage, step] = useState(1);
  const [ack, check] = useState(false);
  const [busy, activity] = useState("");
  const [error, fail] = useState("");
  const [until, setUntil] = useState(0);
  const [time, setTime] = useState(0);
  const lock = useRef(false);
  const wallet = publicKey?.toBase58();
  const current = useRef(wallet);
  const generation = useRef(0);
  current.current = wallet;
  // A wallet prompt can outlive this page or a change of account.
  useEffect(() => {
    const invalidate = () => {
      generation.current++;
    };
    window.addEventListener("pagehide", invalidate);
    return () => {
      invalidate();
      window.removeEventListener("pagehide", invalidate);
    };
  }, [wallet]);
  useEffect(() => {
    let live = true;
    try {
      const saved = sessionStorage.getItem(storeKey);
      if (saved) {
        const old = JSON.parse(saved) as Receipt;
        void signedPlan(old)
          .then(() => {
            if (live) {
              setReceipt(old);
              step(3);
            }
          })
          .catch(() => {});
      }
    } catch {
      /* No stored receipt. */
    }
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (quote && quote.creator !== wallet) {
      setQuote(null);
      check(false);
      fail("Wallet changed. Review the launch again.");
    }
  }, [quote, wallet]);
  useEffect(() => {
    if (!quote || !until) return;
    const tick = () => setTime(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [quote, until]);
  function reset() {
    setQuote(null);
    fail("");
    check(false);
    step(1);
  }
  function details(e: FormEvent) {
    e.preventDefault();
    fail("");
    try {
      const { name, symbol, decimals, supply, uri } = validateNativeMint(input);
      edit({ name, symbol, decimals, supply, uri });
      step(2);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function prepare() {
    if (!wallet || lock.current) return;
    lock.current = true;
    const session = generation.current;
    activity("Checking rent and simulating…");
    fail("");
    setQuote(null);
    check(false);
    try {
      const q = await request<Quote>({ action: "prepare", creator: wallet, input });
      const local = await reconstruct(q);
      if (
        session !== generation.current ||
        q.creator !== current.current ||
        q.creator !== wallet ||
        (Object.keys(initial) as (keyof NativeMintInput)[]).some((key) => input[key] !== local.input[key])
      )
        throw Error("The response differs from your token or wallet. Review again.");
      setUntil(Date.now() + timeLimit * 1000);
      setTime(timeLimit);
      setQuote(q);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not verify this launch.");
    } finally {
      lock.current = false;
      activity("");
    }
  }
  async function sign() {
    if (!quote || !wallet || !signTransaction || !ack || lock.current) return;
    lock.current = true;
    const session = generation.current;
    const stillValid = () => {
      if (session === generation.current && quote.creator === current.current && Date.now() < until)
        return true;
      setQuote(null);
      check(false);
      fail("The review expired or the wallet session changed. Nothing was submitted. Review again.");
      return false;
    };
    activity("Waiting for wallet approval…");
    fail("");
    try {
      const plan = await reconstruct(quote);
      if (!stillValid()) return;
      const expected = Uint8Array.from(plan.transaction.serializeMessage());
      const signed = await signTransaction(plan.transaction);
      if (!stillValid()) return;
      const signature = walletSignature(signed, expected);
      if (!stillValid()) return;
      const receipt = { signature, quote };
      try {
        sessionStorage.setItem(storeKey, JSON.stringify(receipt));
      } catch {
        /* The receipt stays visible while the page is open. */
      }
      activity("Submitting signed launch…");
      // Record the signature before sending. An HTTP failure is ambiguous,
      // so always reconcile it and never automatically resend the transaction.
      try {
        await request<Outcome>({ action: "submit", receipt });
      } catch {
        /* Query by signed transaction ID below. */
      }
      setReceipt(receipt);
      setQuote(null);
      step(3);
    } catch {
      check(false);
      fail(
        "The wallet did not return the exact signed launch. Abracadabra did not submit it. Check wallet settings or review a fresh estimate.",
      );
    } finally {
      lock.current = false;
      activity("");
    }
  }
  return (
    <main className="lp-studio">
      <section className="lp-panel">
        <div className="lp-row">
          <h2>Summoning Studio</h2>
          <span className="lp-badge">
            <Sparkles size={13} /> Token-2022
          </span>
        </div>
        <p className="mt-2">Issue a fixed-supply Solana token directly to your wallet.</p>
        <ol className="lp-steps">
          {["Token details", "Review & sign", "Receipt"].map((x, i) => (
            <li
              key={x}
              className={stage > i + 1 ? "done" : ""}
              aria-current={stage === i + 1 ? "step" : undefined}
            >
              0{i + 1} · {x}
            </li>
          ))}
        </ol>
        {stage === 1 && (
          <form onSubmit={details}>
            <div className="lp-grid">
              <label className="lp-input">
                Token name
                <input
                  value={input.name}
                  onChange={(e) => edit({ ...input, name: e.target.value })}
                  maxLength={32}
                  required
                  placeholder="Name"
                  autoComplete="off"
                />
              </label>
              <label className="lp-input">
                Ticker
                <input
                  value={input.symbol}
                  onChange={(e) => edit({ ...input, symbol: e.target.value })}
                  maxLength={10}
                  spellCheck={false}
                  required
                  placeholder="SYMBOL"
                  autoComplete="off"
                />
              </label>
              <label className="lp-input">
                Total supply
                <input
                  value={input.supply}
                  onChange={(e) => edit({ ...input, supply: e.target.value })}
                  inputMode="decimal"
                  maxLength={30}
                  required
                  placeholder="1000000"
                />
              </label>
              <label className="lp-input">
                Decimals
                <select
                  value={input.decimals}
                  onChange={(e) => edit({ ...input, decimals: Number(e.target.value) })}
                >
                  {Array.from({ length: 10 }, (_, n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="lp-input col-span-full">
                Metadata URL <small className="!inline">(optional)</small>
                <input
                  value={input.uri}
                  onChange={(e) => edit({ ...input, uri: e.target.value })}
                  type="url"
                  spellCheck={false}
                  maxLength={200}
                  placeholder="https://…/metadata.json"
                />
                <small>
                  Use a permanent HTTPS link to your public JSON file. The URL is fixed on-chain. The hosted
                  file can still change.
                </small>
              </label>
            </div>
            <div className="lp-note">
              <CircleAlert size={17} />
              <span>
                This is a standard mainnet mint. The creator receives 100% of supply. No trading pool, funding
                round, wallet cap or liquidity lock is created.
              </span>
            </div>
            <button type="submit" className="lp-btn">
              Review token <ArrowRight size={17} />
            </button>
            <div className="lp-foot">
              <span>Review before connecting your wallet</span>
              <a className="lp-link" href="/launches?tab=funding">
                Raising funds first?
              </a>
            </div>
          </form>
        )}
        {stage === 2 && (
          <>
            <dl className="lp-data">
              <div>
                <dt>Token</dt>
                <dd>
                  <bdi>{input.name}</bdi> · {input.symbol}
                </dd>
              </div>
              <div>
                <dt>Fixed supply</dt>
                <dd>
                  {input.supply} {input.symbol}
                </dd>
              </div>
              <div>
                <dt>Decimals</dt>
                <dd>{input.decimals}</dd>
              </div>
              {input.uri && (
                <div className="lp-address">
                  <dt>Immutable metadata URL</dt>
                  <dd>{input.uri}</dd>
                </div>
              )}
              {wallet && (
                <div className="lp-address">
                  <dt>Payer and recipient</dt>
                  <dd>{wallet}</dd>
                </div>
              )}
              {quote && (
                <>
                  <div className="lp-address">
                    <dt>New mint</dt>
                    <dd>{quote.mint}</dd>
                  </div>
                  <div className="lp-address">
                    <dt>Your token account</dt>
                    <dd>{quote.ata}</dd>
                  </div>
                  <div>
                    <dt>Mint & account rent</dt>
                    <dd>{sol(quote.terms.mintRent + quote.terms.ataRent)}</dd>
                  </div>
                  <div>
                    <dt>Network fee</dt>
                    <dd>{sol(quote.terms.fee)}</dd>
                  </div>
                  <div>
                    <dt>Estimated total</dt>
                    <dd>{sol(quote.terms.mintRent + quote.terms.ataRent + quote.terms.fee)}</dd>
                  </div>
                </>
              )}
            </dl>
            {!wallet ? (
              <div className="mt-5">
                <WalletMultiButton />
              </div>
            ) : !signTransaction ? (
              <p className="lp-error">Connect a wallet with transaction signing support.</p>
            ) : !quote || !time ? (
              <button className="lp-btn" disabled={!!busy} onClick={prepare}>
                {busy || (quote ? "Refresh expired review" : "Check mainnet fees & simulate")}
              </button>
            ) : (
              <>
                <div className="lp-note">
                  <TriangleAlert size={17} />
                  <span>
                    This spends real SOL. Token creation is irreversible. Review the exact supply, network fee
                    and wallet address before approving.
                  </span>
                </div>
                <label className="lp-agree">
                  <input
                    type="checkbox"
                    disabled={!!busy}
                    checked={ack}
                    onChange={(e) => check(e.target.checked)}
                  />
                  I understand the full supply goes to my wallet, the mint and metadata authorities are revoked,
                  and liquidity is unlocked until I arrange a separate lock.
                </label>
                <button className="lp-btn" disabled={!!busy || !ack} onClick={sign}>
                  {busy || "Sign & create on mainnet"}
                </button>
                <small role="status">Simulation passed · refresh required in {time}s</small>
              </>
            )}
            <div className="lp-foot">
              <button disabled={!!busy} onClick={reset}>
                ← Edit token
              </button>
              <span>One atomic transaction</span>
            </div>
          </>
        )}
        {receipt && (
          <ReceiptPanel
            receipt={receipt}
            clear={() => {
              try {
                sessionStorage.removeItem(storeKey);
              } catch {}
              setReceipt(null);
              edit(initial);
              reset();
            }}
          />
        )}
        {error && (
          <p role="alert" className="lp-error">
            {error}
          </p>
        )}
      </section>
      <aside className="lp-side">
        <div className="lp-panel lp-scene">
          <div className="lp-row">
            <div>
              <span className="lp-kicker">Presto checks</span>
              <h3>What gets sealed</h3>
            </div>
            <PrestoFamiliarSvg size={70} />
          </div>
          <div className="lp-check">
            <ShieldCheck size={19} />
            <div>
              <strong>Fixed supply</strong>
              <p>
                Issuance and mint authority removal happen in one transaction. Freeze authority starts unset.
              </p>
            </div>
          </div>
          <div className="lp-check">
            <CheckCircle2 size={19} />
            <div>
              <strong>Permanent on-chain identity</strong>
              <p>The token name, ticker and metadata pointer cannot be edited after creation.</p>
            </div>
          </div>
          <div className="lp-check">
            <LockKeyhole size={19} />
            <div>
              <strong>Separate liquidity lock</strong>
              <p>After creation, seed a pool, lock the LP position and share the on-chain proof.</p>
              <a className="lp-link mt-2" href="/launches?tab=locks">
                Open Sealed Vault →
              </a>
            </div>
          </div>
        </div>
        <div className="lp-panel">
          <div className="lp-row">
            <h3>Launch Circle</h3>
            <Orbit size={20} color="#a78bfa" />
          </div>
          <p>
            Planning a presale or a raise with scheduled liquidity? Start with a funding provider before
            creating a mint here.
          </p>
          <a className="lp-link mt-3" href="/launches?tab=funding">
            Review funding routes →
          </a>
        </div>
        <details className="lp-panel">
          <summary>Protected launches · Unavailable</summary>
          <p>
            The 1.5% wallet cap, bonding curve, creator escrow and migration at 85 SOL require verified
            Abracadabra programs. This standard mint has none of those protections.
          </p>
          <p>Fixed supply alone cannot prevent a creator from selling or withdrawing unlocked liquidity.</p>
        </details>
      </aside>
    </main>
  );
}
