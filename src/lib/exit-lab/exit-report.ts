import { model, type Pool } from "./exit-model";

type ReportPool = Pool & { quote: string; enabled: boolean };
type ReportInput = {
  symbol: string;
  mint: string;
  source: string;
  asOf: string;
  size: number;
  drain: number;
  tolerance: number;
  pools: ReportPool[];
};

type Cell = string | number;

// Quoting prevents column breaks but does not prevent spreadsheet formulas.
function cell(value: Cell): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  const safe = /^[\s\u200B-\u200F\uFEFF]*[=+@\-＝＋＠－]/u.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

const money = (value: number) => Number(value.toFixed(6));
const percent = (fraction: number) => Number((fraction * 100).toFixed(6));

export function makeReport(input: ReportInput): string {
  const { symbol, mint, source, asOf, size, drain, pools } = input;
  const tolerance = Math.min(0.25, Math.max(0, input.tolerance));
  const active = pools.filter((p) => p.enabled);
  const largest = active.reduce<ReportPool | undefined>(
    (best, p) => (!best || p.tvl > best.tvl ? p : best),
    undefined,
  );
  const rows: Cell[][] = [
    ["Abracadabra Exit Lab", "Simulation only. USD estimates, no executable quote."],
    ["Symbol", symbol],
    ["Mint", mint],
    ["Source", source],
    ["Data as of", asOf],
    ["Position at spot (USD)", size],
    ["Maximum loss (%)", percent(tolerance)],
    ["Pool model", "Balanced constant product. Half of TVL per side, equal initial USD spot."],
    ["Liquidity reduction", "Remove equal fractions from both reserves. Spot stays constant."],
    ["Routing", "Maximize proceeds across enabled pools after assumed fees and price impact."],
    ["Excluded", "Concentrated ranges, transfer taxes, network fees, price changes and execution risk."],
    ["Capacity", "Largest position at spot within the maximum loss, including fees."],
    [],
    [
      "Scenario",
      "Liquidity removed (%)",
      "Proceeds (USD)",
      "Loss (USD)",
      "Loss (%)",
      "Fees (USD)",
      "Impact (USD)",
      "Capacity (USD)",
      "Best single pool (USD)",
      "Excluded pool ID",
    ],
  ];
  function scenario(label: string, reduction: number, omit?: ReportPool) {
    const included = omit ? active.filter((p) => p.id !== omit.id) : active;
    const result = model({ pools: included, size, drain: reduction, tolerance });
    rows.push([
      label,
      percent(reduction),
      money(result.out),
      money(result.loss),
      size > 0 ? percent(result.loss / size) : 0,
      money(result.fee),
      money(result.impact),
      money(result.limit),
      money(result.bestSingle),
      omit?.id ?? "",
    ]);
    return result.splits;
  }

  scenario("Baseline", 0);
  const splits = scenario("Selected", drain);
  for (const loss of [0.25, 0.5, 0.75]) scenario("Stress " + percent(loss) + "%", loss);
  if (largest) scenario("Largest active pool disabled", drain, largest);

  rows.push(
    [],
    [
      "Selected split by pool",
      "Venue",
      "Quote",
      "Enabled",
      "Initial TVL (USD)",
      "Assumed fee (bps)",
      "Allocated (USD)",
      "Proceeds (USD)",
    ],
  );
  let i = 0;
  for (const pool of pools) {
    const split = pool.enabled ? splits[i++] : undefined;
    rows.push([
      pool.id,
      pool.venue,
      pool.quote,
      pool.enabled ? "Yes" : "No",
      pool.tvl,
      pool.feeBps,
      money(split?.input ?? 0),
      money(split?.out ?? 0),
    ]);
  }
  const width = Math.max(...rows.map((row) => row.length));
  return rows.map((row) => row.map(cell).join(",") + ",".repeat(width - row.length)).join("\r\n") + "\r\n";
}
