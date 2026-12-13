"use client";

import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, MoveHorizontal } from "lucide-react";
import { pnlAt, planTrade, type TradeParams } from "../../lib/exit-lab/planner";
import { cash, usd, pct, price, shortUsd, num } from "./shared";

export function Payoff({ trade, result }: { trade: TradeParams; result: ReturnType<typeof planTrade> }) {
  const [inspect, set] = useState<number | null>(null);
  const [view, choose] = useState<"price" | "shock">("price");
  const { pools, size, entry, target, stop, drain } = trade;
  const shock = view === "shock";
  const left = shock ? 0 : Math.max(0, result.gap - (entry - stop) * 0.28);
  const right = shock ? 1 : target + (target - entry) * 0.24;
  const value = (f: number) => left + f * (right - left);
  const pos = (v: number) => (100 * (v - left)) / (right - left);
  const profit = (f: number, second = false) =>
    pnlAt(
      pools,
      size,
      entry,
      shock ? (second ? target : stop) : value(f),
      shock ? value(f) : second ? 0 : drain,
    );
  const samples = Array.from({ length: 161 }, (_, i) => i / 160);
  const main = samples.map((f) => profit(f));
  const other = samples.map((f) => profit(f, true));
  const low = Math.min(-0.01, ...main, ...other);
  const high = Math.max(0.01, ...main, ...other);
  const pad = (high - low) * 0.1;
  const top = high + pad,
    bottom = low - pad;
  const Y = (p: number) => (100 * (top - p)) / (top - bottom);
  const zero = Y(0);
  const line = (arr: number[]) =>
    arr.map((y, i) => (i ? "L" : "M") + (i * 1000) / (arr.length - 1) + " " + (Y(y) * 3).toFixed(3)).join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const points = shock
    ? [
        { x: drain, name: pct(drain) + " removed", v: result.atStop, color: "var(--bad)" },
        { x: drain, name: "Target", v: result.atTarget, color: "var(--good)" },
      ]
    : [
        { x: stop, name: "Stop", v: result.atStop, color: "var(--bad)" },
        {
          x: target,
          name: "Target",
          v: result.atTarget,
          color: result.atTarget >= 0 ? "var(--good)" : "var(--bad)",
        },
      ];
  const tip = inspect !== null ? value(inspect) : 0;
  const dollar = (n: number) => (Math.abs(n) < 0.000001 ? "$0" : (n < 0 ? "−" : "") + shortUsd(Math.abs(n)));
  const legend = shock ? ["At stop", "At target"] : ["After shock", "Full liquidity"];
  return (
    <section className="lab-card lab-pay">
      <div className="lab-row">
        <h2>Profit &amp; loss</h2>
        <div className="lab-switch">
          {(["price", "shock"] as const).map((v) => (
            <button
              key={v}
              aria-pressed={view === v}
              onClick={() => {
                set(null);
                choose(v);
              }}
            >
              {v === "price" ? "Price move" : "Pool stress"}
            </button>
          ))}
        </div>
      </div>
      <div className="lab-stats" aria-live="polite">
        <div>
          <small>
            <ArrowDownRight size={15} /> At stop
          </small>
          <strong className="lab-neg">{cash(result.atStop)}</strong>
        </div>
        <div>
          <small>
            <ArrowUpRight size={15} /> At target
          </small>
          <strong className={result.atTarget > 0 ? "lab-pos" : "lab-neg"}>{cash(result.atTarget)}</strong>
        </div>
        <div>
          <small>Reward / risk</small>
          <strong>{result.ratio ? num(+result.ratio.toFixed(2)) + "×" : "—"}</strong>
        </div>
      </div>
      <div
        className="lab-plot"
        role="slider"
        tabIndex={0}
        aria-label={shock ? "Inspect liquidity removed" : "Inspect exit price"}
        aria-valuemin={left}
        aria-valuemax={right}
        aria-valuenow={value(inspect ?? 0.5)}
        aria-valuetext={
          (shock ? pct(value(inspect ?? 0.5)) : price(value(inspect ?? 0.5))) +
          " " +
          cash(profit(inspect ?? 0.5))
        }
        onKeyDown={(e) => {
          if (e.key === "Escape") set(null);
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            set(Math.max(0, Math.min(1, (inspect ?? 0.5) + (e.key === "ArrowLeft" ? -0.02 : 0.02))));
          }
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
        }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
        }}
        onPointerLeave={() => set(null)}
        onBlur={() => set(null)}
      >
        <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="lab-gain" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#31dba4" stopOpacity=".27" />
              <stop offset={zero / 100} stopColor="#31dba4" stopOpacity="0" />
              <stop offset={zero / 100} stopColor="#ff668e" stopOpacity="0" />
              <stop offset="1" stopColor="#ff668e" stopOpacity=".26" />
            </linearGradient>
            <linearGradient id="lab-curve" x1="0" y1="0" x2="0" y2="300" gradientUnits="userSpaceOnUse">
              <stop offset={zero / 100} stopColor="#51e9b9" />
              <stop offset={zero / 100} stopColor="#ff7995" />
            </linearGradient>
            <clipPath id="lab-area">
              <path d={line(main) + " L1000 " + zero * 3 + " L0 " + zero * 3 + "Z"} />
            </clipPath>
          </defs>
          {ticks.map((f) => (
            <path
              key={f}
              d={"M0 " + f * 300 + "h1000 M" + f * 1000 + " 0v300"}
              stroke="#9ab0db24"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <rect width="1000" height="300" fill="url(#lab-gain)" clipPath="url(#lab-area)" />
          <path
            d={"M0 " + zero * 3 + "h1000"}
            stroke="#afc4e467"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line(other)}
            stroke={shock ? "#52deae" : "#a991ff"}
            strokeDasharray="5 5"
            strokeWidth="2"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line(main)}
            stroke="url(#lab-curve)"
            strokeWidth="2.8"
            fill="none"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {ticks.map((t) => (
          <b key={t} style={{ top: t * 100 + "%" }}>
            {dollar(top - (top - bottom) * t)}
          </b>
        ))}
        {ticks.map((t) => (
          <em key={t} style={{ left: t * 100 + "%", transform: "translateX(-" + t * 100 + "%)" }}>
            {shock ? pct(t) : price(value(t))}
          </em>
        ))}
        {points.map((p, i) => (
          <div
            className="lab-flag"
            key={i}
            style={{ left: pos(p.x) + "%", top: Y(p.v) + "%", color: p.color }}
          >
            {inspect === null && (!shock || i === 0) && (
              <span
                style={{
                  left: pos(p.x) > 80 ? "auto" : pos(p.x) < 15 ? "-8px" : undefined,
                  right: pos(p.x) > 80 ? "-8px" : undefined,
                  transform: pos(p.x) > 80 || pos(p.x) < 15 ? "none" : undefined,
                }}
              >
                {p.name}
              </span>
            )}
          </div>
        ))}
        {inspect !== null && (
          <div className="lab-cursor" style={{ left: inspect * 100 + "%" }}>
            <div style={{ [inspect > 0.5 ? "right" : "left"]: 8 }}>
              <b>{shock ? pct(tip) + " removed" : price(tip)}</b>
              <p>
                {legend[0]} {cash(profit(inspect))}
              </p>
              <p>
                {legend[1]} {cash(profit(inspect, true))}
              </p>
            </div>
          </div>
        )}
      </div>
      <div className="lab-legend">
        <span>{legend[0]}</span>
        <span style={{ borderColor: shock ? "var(--good)" : "#ad90ff" }}>{legend[1]}</span>
        <small>
          <MoveHorizontal size={14} /> {shock ? "Liquidity removed" : "Exit price (USD)"}
        </small>
      </div>
      <div className="lab-gap">
        <span>
          Break-even <b>{result.breakEven === null ? "Unreachable" : price(result.breakEven)}</b>
        </span>
        <span>
          Gap to {price(result.gap)} <b className="lab-neg">{cash(result.atGap)}</b>
        </span>
      </div>
    </section>
  );
}
