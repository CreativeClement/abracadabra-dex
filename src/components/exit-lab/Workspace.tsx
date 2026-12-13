"use client";

import { useEffect, useState } from "react";
import {
  BadgeHelp,
  Sparkles,
  ChartNoAxesCombined,
  ChevronLeft,
  Droplets,
  Layers3,
  FlaskConical,
  WalletCards,
} from "lucide-react";
import { MagicHatRabbitSvg } from "../BrandEmblem";
import { Dialog } from "./shared";
import { TradeLab } from "./TradeLab";
import { LaunchCircle } from "./LaunchCircle";
import { Earn } from "./Earn";
import { fresh, restore, evolve, type Action } from "../../lib/exit-lab/ledger";
import "./workspace.css";

const sections = [
  { id: "trade", label: "Trade Lab", icon: ChartNoAxesCombined },
  { id: "launches", label: "Launches", icon: Sparkles },
  { id: "pools", label: "Pools", icon: Droplets },
  { id: "stake", label: "Staking", icon: Layers3 },
  { id: "positions", label: "Positions", icon: WalletCards },
] as const;
export type Tab = (typeof sections)[number]["id"];
const KEY = "abra:paper-book:v1";
export function Workspace({ standalone = false }: { standalone?: boolean }) {
  const [tab, set] = useState<Tab>("trade");
  const [book, update] = useState(fresh);
  const [mint, setMint] = useState("");
  const [faq, help] = useState(false);
  const [memory, temporary] = useState(false);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    const url = new URL(location.href);
    const navigate = () =>
      set(sections.find((t) => t.id === new URL(location.href).searchParams.get("tab"))?.id || "trade");
    navigate();
    setMint((url.searchParams.get("mint") || "").slice(0, 80));
    try {
      update(restore(localStorage.getItem(KEY)));
    } catch {
      temporary(true);
    }
    loaded(true);
    window.addEventListener("popstate", navigate);
    const sync = (e: StorageEvent) => {
      if (e.key === KEY) update(restore(e.newValue));
    };
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("popstate", navigate);
      window.removeEventListener("storage", sync);
    };
  }, []);
  function go(next: Tab) {
    if (next !== tab && location.protocol !== "file:") {
      const url = new URL(location.href);
      url.searchParams.delete("mint");
      url.searchParams.set("tab", next);
      history.pushState(history.state, "", url);
    }
    set(next);
    window.scrollTo(0, 0);
  }
  function apply(a: Action | { type: "reset" }) {
    if (!ready) throw new Error("Still loading your practice balance.");
    const next = a.type === "reset" ? fresh() : evolve(book, a);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      temporary(false);
    } catch {
      temporary(true);
    }
    update(next);
  }
  return (
    <div className="lab">
      <header className="lab-bar">
        <div>
          <div className="lab-logo">
            <MagicHatRabbitSvg size={40} />
            <strong>ABRACADABRA</strong>
          </div>
          <nav aria-label="Trading tools">
            {sections.map(({ id, label, icon: Icon }) => (
              <button key={id} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}>
                <Icon size={17} />
                {label}
                {id === "positions" &&
                  book.positions.length + book.pledges.length + book.locks.length > 0 && (
                    <sup>{book.positions.length + book.pledges.length + book.locks.length}</sup>
                  )}
              </button>
            ))}
          </nav>
          <div className="lab-util">
            <span>
              <FlaskConical size={15} />
              Simulation
            </span>
            <button
              onClick={() => help(true)}
              className="lab-icon"
              aria-label="How it works"
              title="How it works"
            >
              <BadgeHelp size={20} />
            </button>
          </div>
        </div>
      </header>
      <main className="lab-wrap">
        {memory && (
          <p role="status">
            Browser storage unavailable. Keep this tab open to retain your practice balance.
          </p>
        )}
        <div hidden={tab !== "trade"}>
          <TradeLab initialMint={mint} />
        </div>
        {tab === "launches" && <LaunchCircle book={book} apply={apply} />}
        {tab !== "trade" && tab !== "launches" && (
          <Earn key={tab} tab={tab} go={go} book={book} apply={apply} />
        )}
        <footer className="lab-row">
          {!standalone && (
            <a href="/">
              <ChevronLeft size={15} /> LaunchLab
            </a>
          )}
          <span>Simulation only. No orders, transfers or on-chain rewards.</span>
          <button onClick={() => help(true)}>Model &amp; assumptions</button>
        </footer>
      </main>
      {faq && (
        <Dialog title="How it works" close={() => help(false)}>
          <p>
            <b>Trade Lab.</b> Enter your all-in average entry price and USD cost. We convert that to tokens,
            value them at each possible price, and estimate proceeds across the selected pools. The stop is a
            scenario. Nothing triggers an order.
          </p>
          <p>
            <b>Exit model.</b> Each pool is modeled as a balanced constant-product pair with half its USD
            liquidity on each side. Both reserves shrink proportionally in a shock. We hold total USD depth
            fixed across modeled prices and split the sale to maximize proceeds after assumed fees.
          </p>
          <p>
            <b>Limits.</b> DexScreener snapshots can be cached or incomplete. A pool’s actual depth can differ
            sharply, especially with concentrated liquidity. No transfer taxes, conversion costs, network
            fees, route availability, token restrictions or failed trades are modeled. You could lose the
            entire position.
          </p>
          <p>
            <b>Pools &amp; staking.</b> Start with $10,000 in virtual funds. The practice clock moves when you
            advance it. All rates and prices in these tabs are fictional and fixed. APR is simple, with a
            365-day year. Rewards accrue until you exit, even after a lock ends.
          </p>
          <p>
            <b>Launches.</b> The commitment, creator history and liquidity locks are fictional. The same clock
            advances all campaigns. Your demo dollars stay locked through close. Settle afterward to collect a
            receipt and any refund. Crystal Ball scenarios never change your allocation.
          </p>
          <p>
            Positions stay in this browser. No wallet is needed. The separate LP price test shows how changing
            prices can alter results outside the fixed-price practice ledger.
          </p>
        </Dialog>
      )}
    </div>
  );
}
