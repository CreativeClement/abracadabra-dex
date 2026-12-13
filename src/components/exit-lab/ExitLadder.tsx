"use client";

import { useState } from "react";
import { exitLadder, recoveryAtDouble, type LadderMarket, type LadderSettings } from "../../lib/exitLadder";
import { cash, Field, price, usd } from "./shared";

const defaults = { first: "2.5", firstPct: "30", second: "6", secondPct: "40", peak: "6", trail: "20" };
const amount = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 7 });

export function ExitLadder({ market }: { market: LadderMarket }) {
  const [inputs, set] = useState(defaults);
  const recovery = recoveryAtDouble(market);
  const values = Object.fromEntries(
    Object.entries(inputs).map(([key, value]) => [
      key,
      /^(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN,
    ]),
  ) as LadderSettings;
  let result, error;
  try {
    result = exitLadder(market, values);
  } catch (cause) {
    error = (cause as Error).message;
  }
  function field(key: keyof LadderSettings, title: string, suffix: string) {
    return (
      <Field
        title={title}
        value={inputs[key]}
        sign=""
        suffix={suffix}
        change={(value) => set((old) => ({ ...old, [key]: value }))}
      />
    );
  }
  return (
    <details className="lab-card lab-depth">
      <summary className="cursor-pointer text-base font-bold focus-visible:outline-cyan-300">
        Exit ladder · 2× recovery, take profits &amp; trailing stop
      </summary>
      <div className="lab-grid mt-4">
        <div className="lab-row flex-wrap">
          <div aria-live="polite">
            <h3>
              Recover {usd(market.size)} at {price(market.entry * 2)}
            </h3>
            <p>
              {recovery ? (
                <>
                  Selling <b>{recovery.pct}%</b> at 2× nets {usd(recovery.net)} after pool costs, leaving{" "}
                  {recovery.remainingPct}%.
                </>
              ) : (
                "Even selling the full position at 2× cannot recover the initial cost at this depth."
              )}
            </p>
          </div>
          <div className="lab-actions">
            <button
              type="button"
              className="lab-btn"
              disabled={!recovery}
              onClick={() => {
                if (!recovery) return;
                set({ ...defaults, first: "2", firstPct: String(recovery.pct), secondPct: "0", peak: "2" });
              }}
            >
              Use 2× recovery
            </button>
            <button type="button" className="lab-link" onClick={() => set(defaults)}>
              Reset ladder
            </button>
          </div>
        </div>
        <p>
          Sales use percentages of the original position. Only targets reached on the way to your assumed peak
          count. The trailing stop covers the rest.
        </p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lab-grid min-w-0">
            <div className="lab-pair">
              {field("first", "Target 1", "×")}
              {field("firstPct", "Sell at 1", "%")}
            </div>
            {result && (
              <p>
                {price(result.tp1.price)} ·{" "}
                {values.peak < values.first ? "Not reached" : usd(result.tp1.net) + " net"}
              </p>
            )}
          </div>
          <div className="lab-grid min-w-0">
            <div className="lab-pair">
              {field("second", "Target 2", "×")}
              {field("secondPct", "Sell at 2", "%")}
            </div>
            {result && (
              <p>
                {price(result.tp2.price)} ·{" "}
                {values.peak < values.second ? "Not reached" : usd(result.tp2.net) + " net"}
              </p>
            )}
          </div>
          <div className="lab-grid min-w-0">
            <div className="lab-pair">
              {field("peak", "Peak vs. entry", "×")}
              {field("trail", "Trail by", "%")}
            </div>
            {result && (
              <p>
                {result.remainder.pct
                  ? price(result.remainder.price) + " stop · " + usd(result.remainder.net) + " net"
                  : "No tokens left to trail"}
              </p>
            )}
          </div>
        </div>
        {result ? (
          <div aria-live="polite">
            <div className="lab-four break-words">
              <div>
                <small>Left before stop</small>
                <strong>{result.remainder.pct}%</strong>
                <small>{amount(result.remainder.qty)} tokens</small>
              </div>
              <div>
                <small>Cost still at risk</small>
                <strong>{usd(result.unrecovered)}</strong>
              </div>
              <div>
                <small>Total fees and impact</small>
                <strong>{usd(result.costs)}</strong>
              </div>
              <div>
                <small>Net P&amp;L if all fill</small>
                <strong className={result.profit < 0 ? "lab-neg" : "lab-pos"}>{cash(result.profit)}</strong>
              </div>
            </div>
          </div>
        ) : (
          <div className="lab-neg" role="alert">
            {error}
          </div>
        )}
        <p>
          Scenario only. No price tracking or orders. Each sale assumes the same stressed pool depth. Gaps,
          taxes or failed fills can cause larger losses. Ladder edits stay in this view only.
        </p>
      </div>
    </details>
  );
}
