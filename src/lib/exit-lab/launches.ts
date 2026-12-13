export type Launch = {
  id: string;
  symbol: string;
  name: string;
  blurb: string;
  creator: string;
  close: number;
  soft: number;
  cap: number;
  teamLP: number;
  lockDays: number;
  crowd: number;
  backers: number;
  tokenPrice: number;
  history: {
    project: string;
    outcome: "funded" | "refunded";
    lockPromised: number;
    lockServed: number;
    updates: number;
  }[];
};

// Fictional campaign snapshots. Crowd excludes the user's pledge. Team LP is
// separately committed by the creator, locked until close + lockDays if funded.
// No action lets a backer move creator liquidity or spend a token receipt.
export const launches: Launch[] = [
  {
    id: "lumen",
    symbol: "LUMEN",
    name: "Lumen Atlas",
    blurb: "A shared map of liquidity changes across Solana pools.",
    creator: "Daybreak Labs",
    close: 7,
    soft: 50_000,
    cap: 100_000,
    teamLP: 30_000,
    lockDays: 365,
    crowd: 120_000,
    backers: 428,
    tokenPrice: 0.25,
    history: [
      { project: "Sun Dial", outcome: "funded", lockPromised: 180, lockServed: 180, updates: 21 },
      { project: "Orbit Index", outcome: "funded", lockPromised: 365, lockServed: 380, updates: 36 },
    ],
  },
  {
    id: "mist",
    symbol: "MIST",
    name: "Mist Studio",
    blurb: "An open library of sound effects for independent game creators.",
    creator: "Rain Room",
    close: 14,
    soft: 25_000,
    cap: 60_000,
    teamLP: 12_000,
    lockDays: 180,
    crowd: 24_500,
    backers: 102,
    tokenPrice: 0.1,
    history: [
      { project: "Monsoon", outcome: "funded", lockPromised: 90, lockServed: 90, updates: 8 },
      { project: "Echo Field", outcome: "refunded", lockPromised: 180, lockServed: 0, updates: 3 },
    ],
  },
  {
    id: "nova",
    symbol: "NOVA",
    name: "Nova Relay",
    blurb: "A community network of telescopes that shares night sky observations.",
    creator: "Meridian Collective",
    close: 30,
    soft: 45_000,
    cap: 80_000,
    teamLP: 8_000,
    lockDays: 90,
    crowd: 8_000,
    backers: 36,
    tokenPrice: 0.05,
    history: [
      { project: "Night Glass", outcome: "funded", lockPromised: 180, lockServed: 62, updates: 2 },
      { project: "Star Arc", outcome: "refunded", lockPromised: 90, lockServed: 0, updates: 1 },
    ],
  },
];

// Allocate only sale proceeds. Rounding in microdollars keeps the accepted
// amount and refund complementary, even when pro-rata shares repeat.
export function preview(
  l: Launch,
  amount: number,
): {
  success: boolean;
  accepted: number;
  refund: number;
  tokens: number;
} {
  const units = Number.isFinite(amount) && amount > 0 ? Math.round(amount * 1_000_000) : 0;
  const pledged = Number.isSafeInteger(units) ? units : 0;
  const total = l.crowd + pledged / 1_000_000;
  const success = total >= l.soft;
  const allocated = !success ? 0 : total > l.cap ? Math.round(pledged * (l.cap / total)) : pledged;
  return {
    success,
    accepted: allocated / 1_000_000,
    refund: (pledged - allocated) / 1_000_000,
    tokens: Math.round(allocated / l.tokenPrice) / 1_000_000,
  };
}
