"use client";
import { useState } from "react";
import { Download, LockKeyhole } from "lucide-react";
import type { Action, Book } from "../../lib/exit-lab/ledger";
import { unlockDay } from "../../lib/exit-lab/ledger";
import type { Launch } from "../../lib/exit-lab/launches";
import { Dialog, Field, usd, shortUsd } from "./shared";

// Render a local PNG from the campaign's vector familiar. Keep the practice
// label baked into the image and omit personal amounts, wallets and links.
async function poster(sale: Launch, day: number, owl: SVGSVGElement, accent: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Canvas unavailable");
  const bg = g.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, "#081625");
  bg.addColorStop(1, "#20183f");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1200, 630);
  const glow = g.createRadialGradient(927, 290, 0, 927, 290, 410);
  glow.addColorStop(0, accent + "41");
  glow.addColorStop(1, accent + "00");
  g.fillStyle = glow;
  g.fillRect(0, 0, 1200, 630);
  for (let i = 0; i < 300; i++) {
    const u = Math.abs(Math.cos(i * 8.7) * 38277) % 1200,
      v = Math.abs(Math.sin(i * 52.5) * 15737) % 630;
    g.fillStyle = i % 3 ? "#b3ceff44" : accent + "66";
    g.beginPath();
    g.arc(u, v, 0.65 + (i % 4) * 0.23, 0, 7);
    g.fill();
  }
  const copy = owl.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("color", accent);
  copy.setAttribute("width", "460");
  copy.setAttribute("height", "460");
  const im = new Image();
  im.src =
    "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await im.decode();
  g.drawImage(im, 710, 79, 446, 446);
  const print = (text: string, x: number, y: number, size: number, c: string, bold = false) => {
    g.fillStyle = c;
    g.font = (bold ? "700 " : "400 ") + size + "px Arial";
    g.fillText(text, x, y);
  };
  print("ABRACADABRA    /    LAUNCH CIRCLE", 63, 79, 23, accent, true);
  print("DEMO  •  FICTIONAL LAUNCH", 808, 79, 22, "#fdd392", true);
  print(sale.symbol + "   /   DAY " + day + " OF " + sale.close, 63, 181, 22, accent, true);
  print(sale.name, 60, 270, 76, "#f5faff", true);
  print(sale.creator + "    ·    " + sale.lockDays + "-day creator lock if funded", 64, 321, 26, "#c4d9f4");
  const entries = [
    [shortUsd(sale.soft), "Minimum"],
    [shortUsd(sale.cap), "Sale cap"],
    [shortUsd(sale.teamLP), "Team liquidity"],
  ];
  entries.forEach(([amount, label], i) => {
    print(amount, 64 + 202 * i, 433, 42, "#fff", true);
    print(label, 64 + 202 * i, 476, 23, "#bcd4f4");
  });
  g.fillStyle = "#ffffff24";
  g.fillRect(64, 536, 1072, 1);
  print(
    "Practice campaign only. No real sale, verified lock or financial commitment.",
    64,
    583,
    23,
    "#cddbf3",
  );
  const a = document.createElement("a");
  a.download = sale.symbol + "-demo-card.png";
  a.href = canvas.toDataURL("image/png");
  a.click();
}
export function LaunchExtras({
  sale,
  book,
  apply,
}: {
  sale: Launch;
  book: Book;
  apply: (a: Action) => void;
}) {
  const [modal, show] = useState(false),
    [input, set] = useState("1000"),
    [error, fail] = useState("");
  const lock = book.locks.find((l) => l.launch === sale.id);
  const open = book.day < sale.close;
  const amount = +input;
  const valid = /^\d+(\.\d{0,2})?$/.test(input) && amount >= 1 && amount <= book.cash;
  const unlock = unlockDay(book, sale.id);
  const fundedDay = sale.close + sale.lockDays;
  if (!open && !lock) return null;
  return (
    <div className="lc-extra">
      {lock ? (
        <p>
          <b>{usd(lock.amount)} demo reserve</b> ·{" "}
          {lock.returned
            ? "Released"
            : open
              ? "Locked through close. If funded, release on day " + fundedDay + "."
              : book.day >= unlock
                ? "Ready to release in Positions."
                : "Release on day " + unlock + " in Positions."}
        </p>
      ) : (
        <button
          className="lab-link creator-action"
          onClick={() => {
            fail("");
            show(true);
          }}
        >
          <LockKeyhole size={15} />
          Lock creator liquidity
        </button>
      )}
      {open && (
        <button
          className="lab-link"
          onClick={(e) => {
            const node = e.currentTarget
              .closest(".lc-overview")
              ?.querySelector<SVGSVGElement>(".lc-guardian");
            if (node)
              void poster(
                sale,
                book.day,
                node,
                getComputedStyle(e.currentTarget).getPropertyValue("--lc").trim(),
              ).catch(() => fail("Could not make a launch card in this browser."));
          }}
        >
          <Download size={15} />
          Download launch card
        </button>
      )}
      {error && !modal && <span role="alert">{error}</span>}
      {modal && (
        <Dialog title="Lock creator liquidity" close={() => show(false)}>
          <p>
            Practice the creator side of {sale.symbol}. This virtual reserve adds to the team’s{" "}
            {usd(sale.teamLP)} commitment. It earns no tokens or rewards and does not count toward the sale
            minimum.
          </p>
          <Field
            value={input}
            change={set}
            title="Reserve amount"
            tag={<small>{usd(book.cash)} available</small>}
          />
          <p>
            If the sale funds, the reserve unlocks on day {fundedDay}. If it fails, the reserve unlocks on day{" "}
            {sale.close}. Release it from Positions. One lock per campaign.
          </p>
          {!valid && (
            <p className="lab-neg">Enter at least $1 within the practice balance, up to two decimals.</p>
          )}
          {error && <span role="alert">{error}</span>}
          <button
            disabled={!valid}
            className="lab-primary"
            onClick={() => {
              try {
                apply({ type: "reserveLP", launch: sale.id, amount });
                show(false);
              } catch (e) {
                fail((e as Error).message);
              }
            }}
          >
            Confirm liquidity lock
          </button>
        </Dialog>
      )}
    </div>
  );
}
