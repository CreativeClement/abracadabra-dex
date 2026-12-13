import { launches, preview } from "./launches";

// A deterministic paper ledger. Only an advance action moves the clock.
// USD arithmetic uses integer millionths so a small position can accrue rewards.
export type Position = {
  id: number;
  asset: string;
  kind: "pool" | "stake";
  amount: number;
  rate: number;
  start: number;
  bonus: number;
  unlock: number;
  pending: number;
};

export type Pledge = {
  launch: string;
  amount: number;
  day: number;
  settled: boolean;
  accepted: number;
  refund: number;
  tokens: number;
};

export type CreatorLock = {
  launch: string;
  amount: number;
  day: number;
  returned: boolean;
};

export type Book = {
  version: 1;
  cash: number;
  day: number;
  next: number;
  claimed: number;
  positions: Position[];
  pledges: Pledge[];
  locks: CreatorLock[];
};

export type Action =
  | { type: "deposit"; asset: string; kind: "pool" | "stake"; amount: number; rate: number; days: number }
  | { type: "advance"; days: number }
  | { type: "claim"; id: number }
  | { type: "lock"; id: number; days: number; bonus: number }
  | { type: "unlock"; id: number }
  | { type: "pledge"; launch: string; amount: number }
  | { type: "settle"; launch: string }
  | { type: "reserveLP"; launch: string; amount: number }
  | { type: "recoverLP"; launch: string }
  | { type: "withdraw"; id: number };

const OPENING = 10_000;
const MAX_POSITIONS = 60;
const SCALE = 1_000_000;
const units = (usd: number) => Math.round(usd * SCALE);
const integer = (x: number) => Number.isSafeInteger(x) && x >= 0;
const rate = (x: number) => Number.isFinite(x) && x >= 0;
const money = (x: number) => rate(x) && integer(units(x)) && units(x) / SCALE === x;
const asset = (s: string) =>
  typeof s === "string" && s.trim().length > 0 && s.length <= 128 && !/\p{C}/u.test(s);

function dollars(n: number): number {
  const value = n / SCALE;
  if (!integer(n) || units(value) !== n) throw new Error("Amount exceeds the simulation's precision.");
  return value;
}

export function fresh(): Book {
  return { version: 1, cash: OPENING, day: 0, next: 1, claimed: 0, positions: [], pledges: [], locks: [] };
}

// Before close, this is conditional on current pledges. Neither a campaign's
// initial liquidity nor the user's creator reserve counts towards the sale.
export function unlockDay(book: Book, launch: string): number {
  const sale = launches.find((l) => l.id === launch);
  if (!sale) throw new Error("Choose a launch from this simulation.");
  const pledged = book.pledges.find((p) => p.launch === launch)?.amount ?? 0;
  return sale.close + (preview(sale, pledged).success ? sale.lockDays : 0);
}

function valid(book: Book): boolean {
  if (
    !book ||
    book.version !== 1 ||
    !money(book.cash) ||
    !money(book.claimed) ||
    !integer(book.day) ||
    !integer(book.next) ||
    !book.next ||
    !Array.isArray(book.positions) ||
    book.positions.length > MAX_POSITIONS ||
    !Array.isArray(book.pledges) ||
    book.pledges.length > launches.length ||
    !Array.isArray(book.locks) ||
    book.locks.length > launches.length
  )
    return false;

  const ids = new Set<number>();
  let total = units(book.cash);
  for (const p of book.positions) {
    if (
      !p ||
      !integer(p.id) ||
      !p.id ||
      p.id >= book.next ||
      ids.has(p.id) ||
      !asset(p.asset) ||
      !money(p.amount) ||
      p.amount < 1 ||
      !money(p.pending) ||
      !rate(p.rate) ||
      !rate(p.bonus) ||
      !Number.isFinite(p.rate + p.bonus) ||
      !integer(p.start) ||
      p.start > book.day ||
      !integer(p.unlock)
    )
      return false;
    if (p.kind === "pool") {
      if (p.bonus > 0 ? p.unlock < p.start : p.unlock !== 0) return false;
    } else if (p.kind !== "stake" || p.bonus !== 0 || p.unlock < p.start) return false;
    ids.add(p.id);
    total += units(p.amount);
  }
  const idsPledged = new Set<string>();
  for (const p of book.pledges) {
    const sale = launches.find((l) => l.id === p?.launch);
    if (
      !sale ||
      idsPledged.has(p.launch) ||
      !integer(p.day) ||
      p.day > book.day ||
      p.day >= sale.close ||
      !money(p.amount) ||
      p.amount < 1 ||
      typeof p.settled !== "boolean"
    )
      return false;
    idsPledged.add(p.launch);
    if (p.settled) {
      if (book.day < sale.close) return false;
      const result = preview(sale, p.amount);
      if (p.accepted !== result.accepted || p.refund !== result.refund || p.tokens !== result.tokens)
        return false;
      total += units(p.accepted);
    } else {
      if (p.accepted !== 0 || p.refund !== 0 || p.tokens !== 0) return false;
      total += units(p.amount);
    }
  }
  const reserved = new Set<string>();
  for (const lock of book.locks) {
    const sale = launches.find((l) => l.id === lock?.launch);
    if (
      !sale ||
      reserved.has(lock.launch) ||
      !integer(lock.day) ||
      lock.day > book.day ||
      lock.day >= sale.close ||
      !money(lock.amount) ||
      lock.amount < 1 ||
      typeof lock.returned !== "boolean"
    )
      return false;
    reserved.add(lock.launch);
    if (lock.returned) {
      if (book.day < unlockDay(book, lock.launch)) return false;
    } else total += units(lock.amount);
  }
  // Reserves, pending pledges and settled receipt costs remain part of principal.
  // Only rewards claimed into cash increase this sum.
  return integer(total) && total === OPENING * SCALE + units(book.claimed);
}

export function restore(raw: string | null): Book {
  try {
    if (!raw || raw.length > 100_000) return fresh();
    const parsed = JSON.parse(raw) as Book;
    // Earlier version-one books predate launches or creator reserves.
    if (parsed && typeof parsed === "object") {
      if (!Object.hasOwn(parsed, "pledges")) parsed.pledges = [];
      if (!Object.hasOwn(parsed, "locks")) parsed.locks = [];
    }
    if (valid(parsed)) {
      const { cash, day, next, claimed, positions, pledges, locks } = parsed;
      return {
        version: 1,
        cash,
        day,
        next,
        claimed,
        locks: locks.map(({ launch, amount, day, returned }) => ({ launch, amount, day, returned })),
        pledges: pledges.map(({ launch, amount, day, settled, accepted, refund, tokens }) => ({
          launch,
          amount,
          day,
          settled,
          accepted,
          refund,
          tokens,
        })),
        positions: positions.map(({ id, asset, kind, amount, rate, start, bonus, unlock, pending }) => ({
          id,
          asset,
          kind,
          amount,
          rate,
          start,
          bonus,
          unlock,
          pending,
        })),
      };
    }
  } catch {
    /* Invalid local data starts a fresh simulation. */
  }
  return fresh();
}

function future(day: number, days: number) {
  if (!integer(days) || !integer(day + days)) throw new Error("Enter a valid number of whole days.");
  return day + days;
}

export function evolve(book: Book, action: Action): Book {
  if (!valid(book)) throw new Error("The saved simulation is invalid. Reset it to continue.");
  if (!action) throw new Error("Choose a simulation action.");
  const next: Book = {
    ...book,
    positions: [...book.positions],
    pledges: [...book.pledges],
    locks: [...book.locks],
  };
  if (action.type === "reserveLP" || action.type === "recoverLP") {
    const sale = launches.find((l) => l.id === action.launch);
    if (!sale) throw new Error("Choose a launch from this simulation.");
    const index = book.locks.findIndex((l) => l.launch === sale.id);
    if (action.type === "reserveLP") {
      if (book.day >= sale.close) throw new Error("This launch has closed.");
      if (index >= 0) throw new Error("You have already reserved liquidity for this launch.");
      if (!Number.isFinite(action.amount) || action.amount < 1) throw new Error("Reserve at least $1.");
      if (action.amount > book.cash) throw new Error("This exceeds the available demo balance.");
      next.cash = dollars(units(book.cash) - units(action.amount));
      next.locks.push({
        launch: sale.id,
        amount: dollars(units(action.amount)),
        day: book.day,
        returned: false,
      });
    } else {
      const lock = book.locks[index];
      if (!lock) throw new Error("You have no creator reserve for this launch.");
      if (lock.returned) throw new Error("This creator reserve has already been returned.");
      const release = unlockDay(book, sale.id);
      if (book.day < release) throw new Error("Creator liquidity is locked until day " + release + ".");
      next.cash = dollars(units(book.cash) + units(lock.amount));
      next.locks[index] = { ...lock, returned: true };
    }
  } else if (action.type === "pledge" || action.type === "settle") {
    const sale = launches.find((l) => l.id === action.launch);
    if (!sale) throw new Error("Choose a launch from this simulation.");
    const index = book.pledges.findIndex((p) => p.launch === sale.id);
    if (action.type === "pledge") {
      if (book.day >= sale.close) throw new Error("The pledge window has closed.");
      if (index >= 0) throw new Error("You have already pledged to this launch.");
      if (!Number.isFinite(action.amount) || action.amount < 1) throw new Error("Pledge at least $1.");
      if (action.amount > book.cash) throw new Error("This exceeds the available demo balance.");
      next.cash = dollars(units(book.cash) - units(action.amount));
      next.pledges.push({
        launch: sale.id,
        amount: dollars(units(action.amount)),
        day: book.day,
        settled: false,
        accepted: 0,
        refund: 0,
        tokens: 0,
      });
    } else {
      const pledge = book.pledges[index];
      if (!pledge) throw new Error("You have no pledge for this launch.");
      if (pledge.settled) throw new Error("This pledge is already settled.");
      if (book.day < sale.close) throw new Error("Settle this pledge on day " + sale.close + " or later.");
      const { accepted, refund, tokens } = preview(sale, pledge.amount);
      next.pledges[index] = { ...pledge, settled: true, accepted, refund, tokens };
      next.cash = dollars(units(book.cash) + units(refund));
    }
  } else if (action.type === "deposit") {
    if (book.positions.length >= MAX_POSITIONS)
      throw new Error("Withdraw a position before opening another. The limit is 60.");
    if (!asset(action.asset) || (action.kind !== "pool" && action.kind !== "stake"))
      throw new Error("Choose a valid asset and position type.");
    if (!Number.isFinite(action.amount) || action.amount < 1) throw new Error("Enter at least $1.");
    if (action.amount > book.cash) throw new Error("This exceeds the available demo balance.");
    if (!rate(action.rate)) throw new Error("Enter a valid, nonnegative annual rate.");
    if (action.kind === "pool" && action.days !== 0)
      throw new Error("Add liquidity first, then stake the LP position.");
    const unlock = action.kind === "stake" ? future(book.day, action.days) : 0;
    next.cash = dollars(units(book.cash) - units(action.amount));
    next.positions.push({
      id: next.next++,
      asset: action.asset.trim(),
      kind: action.kind,
      amount: dollars(units(action.amount)),
      rate: action.rate,
      start: book.day,
      bonus: 0,
      unlock,
      pending: 0,
    });
  } else if (action.type === "advance") {
    if (!action.days) throw new Error("Advance at least one day.");
    next.day = future(book.day, action.days);
    next.positions = book.positions.map((p) => {
      // Differences of rounded totals keep daily and multi-day advances consistent.
      // A new bonus only affects the interval after the LP was staked.
      const perDay = (units(p.amount) * (p.rate + p.bonus)) / 365;
      const earned = (day: number) => Math.round((day - p.start) * perDay);
      const end = earned(next.day);
      if (!integer(end)) throw new Error("The simulation period is too large.");
      const delta = end - earned(book.day);
      return { ...p, pending: dollars(units(p.pending) + delta) };
    });
  } else {
    const index = book.positions.findIndex((p) => p.id === action.id);
    if (index < 0) throw new Error("This position is no longer open.");
    const p = book.positions[index];
    switch (action.type) {
      case "lock":
        if (p.kind !== "pool" || p.bonus > 0) throw new Error("Choose an unstaked LP position.");
        if (!rate(action.bonus) || action.bonus === 0) throw new Error("Choose a positive LP staking bonus.");
        next.positions[index] = { ...p, bonus: action.bonus, unlock: future(book.day, action.days) };
        break;
      case "unlock":
        if (p.kind !== "pool" || !p.bonus) throw new Error("This LP position is not staked.");
        if (book.day < p.unlock) throw new Error("This LP position is locked until day " + p.unlock + ".");
        next.positions[index] = { ...p, bonus: 0, unlock: 0 };
        break;
      case "claim":
      case "withdraw": {
        const close = action.type === "withdraw";
        if (close && p.bonus > 0) throw new Error("Unstake this LP position before removing liquidity.");
        if (close && book.day < p.unlock) throw new Error("This stake is locked until day " + p.unlock + ".");
        if (!close && p.pending === 0) throw new Error("No rewards are available to claim.");
        next.claimed = dollars(units(book.claimed) + units(p.pending));
        next.cash = dollars(units(book.cash) + units(p.pending) + (close ? units(p.amount) : 0));
        if (close) next.positions.splice(index, 1);
        else next.positions[index] = { ...p, pending: 0 };
        break;
      }
      default:
        throw new Error("Unknown simulation action.");
    }
  }
  if (!valid(next)) throw new Error("This change exceeds the limits of the simulation.");
  return next;
}
