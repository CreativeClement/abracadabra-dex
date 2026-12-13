"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Copy, MinusCircle } from "lucide-react";
import { model } from "../../lib/exit-lab/exit-model";
import "./pool-mix.css";

export type MixPool = {
  id: string;
  venue: string;
  quote: string;
  tvl: number;
  feeBps: number;
  enabled: boolean;
};

type Props = {
  pools: MixPool[];
  setPools: (p: MixPool[]) => void;
  size: number;
  drain: number;
};

const formatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usd = (n: number) => (n > 0 && n < 0.005 ? "<$0.01" : formatter.format(n));

function PoolAddress({ id }: { id: string }) {
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2200);
    return () => clearTimeout(timer);
  }, [feedback]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setFeedback("Copied");
    } catch {
      setFeedback("Select address to copy");
    }
  }
  return (
    <div className="mx-address">
      <span>Pool address</span>
      <code>{id}</code>
      <button type="button" onClick={copy}>
        <Copy size={13} />
        <span role="status">{feedback || "Copy"}</span>
      </button>
    </div>
  );
}

export function PoolMix({ pools, setPools, size, drain }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState("");
  const [draft, setDraft] = useState("");
  const active = pools.filter((p) => p.enabled);
  const largest = active.reduce<MixPool | undefined>((a, b) => (!a || b.tvl > a.tvl ? b : a), undefined);
  const { splits, out, bestSingle } = model({ pools: active, size, drain, tolerance: 0 });
  const input = new Map(splits.map((s) => [s.id, s.input]));
  const improvement = Math.max(0, out - bestSingle);
  const update = (id: string, change: Partial<MixPool>) =>
    setPools(pools.map((p) => (p.id === id ? { ...p, ...change } : p)));

  return (
    <section className="mx-mix" aria-label="Pool mix">
      <div className="mx-top">
        <h2>
          Pool mix{" "}
          <span>
            {active.length} of {pools.length} on
          </span>
        </h2>
        <div className="mx-actions">
          <button
            type="button"
            disabled={active.length < 2}
            onClick={() => largest && update(largest.id, { enabled: false })}
          >
            <MinusCircle size={14} /> Exclude largest
          </button>
          <button
            type="button"
            disabled={active.length === pools.length}
            onClick={() => setPools(pools.map((p) => ({ ...p, enabled: true })))}
          >
            All pools
          </button>
        </div>
      </div>
      <p className="mx-summary">
        Modeled proceeds <strong>{usd(out)}</strong> <span>·</span>{" "}
        <b>{improvement < 0.005 ? "No material gain" : "+" + usd(improvement)}</b> vs. the best single pool
      </p>
      <div className="mx-columns" aria-hidden="true">
        <span>Venue / quote</span>
        <span>Initial TVL</span>
        <span>Fee (bps)</span>
        <span>Allocation</span>
        <span>Input at spot</span>
      </div>
      {pools.slice(0, expanded ? pools.length : 5).map((p, index) => {
        const amount = input.get(p.id) ?? 0;
        const pct = size > 0 ? Math.min(100, (amount / size) * 100) : 0;
        const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.id);
        const label = p.venue + " / " + p.quote + ", pool " + (index + 1);
        return (
          <div className="mx-entry" key={p.id}>
            <div className="mx-row" data-enabled={p.enabled}>
              <div className="mx-venue">
                <input
                  type="checkbox"
                  checked={p.enabled}
                  disabled={p.enabled && active.length === 1}
                  aria-label={"Include " + label}
                  onChange={(e) => update(p.id, { enabled: e.target.checked })}
                />
                <div>
                  <p dir="auto">
                    {p.venue} <span>/ {p.quote}</span>
                  </p>
                  {address && (
                    <button
                      type="button"
                      aria-label={"Pool address for " + label}
                      aria-expanded={detail === p.id}
                      onClick={() => setDetail(detail === p.id ? "" : p.id)}
                    >
                      {p.id.slice(0, 5)}…{p.id.slice(-5)} <ChevronDown size={12} />
                    </button>
                  )}
                </div>
              </div>
              <div className="mx-tvl">
                <small>Initial TVL</small>
                {usd(p.tvl)}
              </div>
              <label className="mx-fee">
                <small>Fee (bps)</small>
                <input
                  aria-label={"Fee in basis points for " + label}
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={draft === p.id ? "" : p.feeBps}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => setDraft("")}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (!/^\d{0,4}$/.test(raw)) return;
                    setDraft(raw ? "" : p.id);
                    if (raw) update(p.id, { feeBps: Number(raw) });
                  }}
                />
              </label>
              <div className="mx-share">
                <span className="mx-track">
                  <i style={{ width: pct + "%" }} />
                </span>
                {pct > 0 && pct < 0.05 ? "<0.1%" : pct.toFixed(1) + "%"}
              </div>
              <div className="mx-amount">
                <small>Input at spot</small>
                {p.enabled ? usd(amount) : "Off"}
              </div>
            </div>
            {address && detail === p.id && <PoolAddress id={p.id} />}
          </div>
        );
      })}
      <div className="mx-bottom">
        <span>Fees are editable assumptions. 100 bps = 1%.</span>
        {pools.length > 5 && (
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? (
              <>
                Show fewer <ChevronUp size={15} />
              </>
            ) : (
              <>
                Show all {pools.length} pools <ChevronDown size={15} />
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
