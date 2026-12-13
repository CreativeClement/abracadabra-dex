"use client";

import { useRef, useEffect, type ReactNode } from "react";
import { X, Rabbit, Hexagon, Layers, DollarSign, Gem, Sparkles, Waves } from "lucide-react";

export const usd = (n: number) =>
  n > 0 && n < 0.01
    ? "<$0.01"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
export const cash = (n: number) => (n < 0 ? "−" : n > 0 ? "+" : "") + usd(Math.abs(n));
export const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 4 });
export const price = (n: number) =>
  "$" + (n && n < 0.000001 ? n.toPrecision(5) : n.toLocaleString("en-US", { maximumSignificantDigits: 7 }));
export const pct = (n: number) => Number((n * 100).toFixed(2)) + "%";
export const shortUsd = (n: number) =>
  "$" + n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
export const pretty = (n: number) => String(Number(n.toPrecision(8)));

// Accept US-formatted amounts without silently turning 0,05 into 5.
export function amountText(input: string) {
  const raw = input.replace(/^\$/, "");
  return /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(raw) ? raw.replaceAll(",", "") : raw;
}

export function Field({
  title,
  value,
  change,
  sign = "$",
  suffix,
  tag,
}: {
  title: string;
  value: string;
  change: (v: string) => void;
  sign?: string;
  suffix?: string;
  tag?: ReactNode;
}) {
  return (
    <label className="lab-field">
      <span>
        {title}
        {tag}
      </span>
      <div>
        {sign}
        <input
          aria-label={title}
          autoComplete="off"
          spellCheck={false}
          inputMode="decimal"
          value={value}
          maxLength={28}
          onFocus={(e) => e.target.select()}
          onChange={(e) => change(amountText(e.target.value))}
        />
        {suffix && <small>{suffix}</small>}
      </div>
    </label>
  );
}
const icons = new Map<string, typeof Rabbit>([
  ["RABBIT", Rabbit],
  ["ABRA", Sparkles],
  ["USDC", DollarSign],
  ["SOL", Layers],
  ["GRIMOIRE", Gem],
  ["ELIXIR", Waves],
]);

export function Coin({ symbol }: { symbol: string }) {
  const Icon = icons.get(symbol) ?? Hexagon;
  return (
    <span className="lab-coin" data-coin={symbol}>
      <Icon strokeWidth={2.2} size={18} />
    </span>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="lab-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target !== ref.current) return;
        const r = ref.current.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      }}
    >
      <div className="lab-row">
        <h2>{title}</h2>
        <button className="lab-icon" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
