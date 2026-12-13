import { registerHooks } from "node:module";
const hook = registerHooks({
  resolve(s, c, next) {
    return next(s === "./launches" ? s + ".ts" : s, c);
  },
});
import { test } from "node:test";
import assert from "node:assert/strict";
const { fresh, restore, evolve, unlockDay } = await import("../../src/lib/exit-lab/ledger.ts");
import { launches, preview } from "../../src/lib/exit-lab/launches.ts";

hook.deregister();
const deposit = (overrides = {}) => ({
  type: "deposit",
  kind: "stake",
  asset: "ABRA",
  amount: 3650,
  days: 30,
  rate: 0.1,
  ...overrides,
});
const pool = deposit({ kind: "pool", asset: "ABRA / USDC", days: 0, rate: 0.05 });
const advance = (days) => ({ type: "advance", days });
const claim = { type: "claim", id: 1 };
const withdraw = { type: "withdraw", id: 1 };
const lock = { type: "lock", id: 1, days: 7, bonus: 0.1 };
const unlock = { type: "unlock", id: 1 };
const run = (...actions) => actions.reduce(evolve, fresh());

test("opening budget and 30-day staking lock, including claims while locked", () => {
  const book = run(deposit(), advance(15));
  assert.equal(book.cash, 6350);
  assert.equal(book.positions[0].pending, 15);
  assert.throws(() => evolve(book, withdraw), /locked until day 30/);
  const paid = evolve(book, claim);
  assert.equal(paid.claimed, 15);
  assert.equal(paid.cash, 6365);
  assert.equal(book.positions[0].pending, 15); // old snapshot remains unchanged
  assert.equal(paid.positions[0].pending, 0);
  assert.throws(() => evolve(paid, claim), /No rewards/);
  const closed = evolve(evolve(paid, advance(15)), withdraw);
  assert.equal(closed.cash, 10030);
  assert.equal(closed.claimed, 30);
  assert.deepEqual(closed.positions, []);
  assert.throws(() => evolve(closed, withdraw), /no longer open/);
  assert.throws(() => evolve(closed, claim), /no longer open/);
  assert.equal(evolve(closed, pool).positions[0].id, 2);
});

test("full payout uses simple APR, with continued accrual past maturity and no auto-restaking", () => {
  const throughYear = run(deposit(), advance(365), withdraw);
  assert.equal(throughYear.cash, 10365);
  assert.equal(throughYear.claimed, 365);
  const flexible = run(advance(3), deposit({ days: 0 }), withdraw);
  assert.equal(flexible.cash, 10000);
});

test("pool initially earns fees alone, then earns bonus even after maturity until explicit unlock", () => {
  const initial = run(pool, advance(10));
  assert.equal(initial.positions[0].unlock, 0);
  assert.equal(initial.positions[0].pending, 5);
  assert.equal(evolve(initial, withdraw).cash, 10005);
  const staked = evolve(initial, lock);
  assert.equal(staked.cash, initial.cash);
  assert.equal(staked.positions[0].unlock, 17);
  assert.throws(() => evolve(staked, unlock), /day 17/);
  assert.throws(() => evolve(staked, lock), /unstaked LP/);
  assert.equal(run(pool, lock, advance(7), unlock).positions[0].bonus, 0);
  const matured = evolve(staked, advance(10));
  assert.equal(matured.positions[0].pending, 20);
  assert.throws(() => evolve(matured, withdraw), /Unstake/);
  const free = evolve(matured, unlock);
  assert.equal(free.positions[0].bonus, 0);
  assert.equal(free.positions[0].unlock, 0);
  assert.throws(() => evolve(free, unlock), /not staked/);
  const done = evolve(evolve(free, advance(6)), withdraw);
  assert.equal(done.cash, 10023);
  assert.equal(done.claimed, 23);
});

test("round trips preserve the ledger across claims, locks and multiple deposits", () => {
  const original = run(pool, deposit(), advance(3), claim, lock, advance(5));
  const reloaded = restore(JSON.stringify(original));
  assert.deepEqual(reloaded, original);
  assert.equal(evolve(reloaded, { type: "claim", id: 2 }).cash, original.cash + 8);
  assert.throws(() => evolve(reloaded, unlock), /locked/);
  assert.throws(() => evolve(reloaded, { type: "lock", id: 2, days: 1, bonus: 0.05 }), /unstaked LP/);
});

test("corrupt, incompatible, overdrawn or internally inconsistent local data is discarded", () => {
  const book = run(pool, deposit());
  for (const bad of [null, "", "{", "null", "[]", "false", "{bad json"])
    assert.deepEqual(restore(bad), fresh());
  for (const patch of [
    { version: 2 },
    { day: -1 },
    { cash: 1e8 },
    { next: 1 },
    { claimed: 100 },
    { positions: [null] },
    { positions: book.positions.map((p) => ({ ...p, id: 1 })) },
    { positions: book.positions.map((p) => ({ ...p, start: 10 })) },
    { positions: book.positions.map((p) => ({ ...p, rate: -0.1 })) },
    { positions: book.positions.map((p) => ({ ...p, unlock: -1 })) },
    { positions: book.positions.map((p) => ({ ...p, pending: -1 })) },
    { positions: book.positions.map((p) => ({ ...p, asset: 4 })) },
  ])
    assert.deepEqual(restore(JSON.stringify({ ...book, ...patch })), fresh());
});

test("bad amounts, excessive spending, invalid actions and deposit caps leave the book unchanged", () => {
  for (const amount of [0, 0.999, -1, 10000.01, NaN, Infinity, "1234"])
    assert.throws(() => run(deposit({ amount })));
  for (const rate of [-0.01, Infinity, NaN]) assert.throws(() => run(deposit({ rate })));
  for (const days of [0, -10, 2.5, Infinity]) assert.throws(() => run(advance(days)));
  for (const action of [
    null,
    { type: "hack" },
    deposit({ days: -1 }),
    deposit({ kind: "pool" }),
    deposit({ asset: " " }),
  ])
    assert.throws(() => run(action));
  const full = run(deposit({ amount: 10000 }));
  assert.equal(full.cash, 0);
  assert.throws(() => evolve(full, deposit()), /balance/);
  const sixty = run(...Array.from({ length: 60 }, () => deposit({ amount: 1 })));
  assert.throws(() => evolve(sixty, deposit()), /60/);
  assert.equal(evolve(evolve(sixty, advance(30)), withdraw).positions.length, 59);
});

test("many small actions conserve value down to microdollars", () => {
  const initial = deposit({ amount: 123.45, rate: 0.0725 });
  const once = run(initial, advance(365), withdraw);
  let daily = run(initial);
  for (let i = 0; i < 365; i++) {
    daily = evolve(evolve(daily, advance(1)), claim);
    assert.deepEqual(restore(JSON.stringify(daily)), daily);
  }
  assert.deepEqual(evolve(daily, withdraw), once);
  assert.equal(once.cash, 10008.950125);
});

const pledge = (launch, amount) => ({ type: "pledge", launch, amount });
const settle = (launch) => ({ type: "settle", launch });

test("a single virtual budget covers pooled capital, staking, and pledges", () => {
  const book = run(deposit(), pool, pledge("mist", 500));
  assert.equal(book.cash, 2200);
  assert.throws(() => evolve(book, pledge("lumen", 2200.01)), /balance/);
  assert.throws(() => evolve(book, deposit({ amount: 2200.01 })), /balance/);
  assert.throws(() => evolve(book, pledge("mist", 1)), /already/);
  assert.throws(() => evolve(book, settle("mist")), /day 14/);
  assert.equal(book.pledges[0].settled, false);
  const funded = evolve(evolve(book, advance(14)), settle("mist"));
  assert.deepEqual(funded.pledges[0], {
    launch: "mist",
    amount: 500,
    day: 0,
    settled: true,
    accepted: 500,
    refund: 0,
    tokens: 5000,
  });
  assert.equal(book.pledges[0].accepted, 0);
  assert.equal(funded.cash, 2200);
  assert.equal(funded.positions[0].pending, 14);
  assert.equal(funded.positions[1].pending, 7);
  assert.equal(evolve(funded, claim).cash, 2214);
  assert.deepEqual(restore(JSON.stringify(funded)), funded);
});

test("soft cap excludes team liquidity; a shortfall returns every microdollar", () => {
  const mist = launches.find((l) => l.id === "mist");
  assert.equal(preview(mist, 499.999999).success, false);
  assert.equal(preview(mist, 500).success, true);
  assert.equal(preview(mist, 35500).refund, 0);
  const failed = run(
    pledge("mist", 499.99),
    pledge("nova", 1234.567891),
    advance(30),
    settle("mist"),
    settle("nova"),
  );
  assert.equal(failed.cash, 10000);
  assert.equal(failed.claimed, 0);
  for (const p of failed.pledges) {
    assert.ok(p.settled);
    assert.equal(p.refund, p.amount);
    assert.equal(p.accepted, 0);
    assert.equal(p.tokens, 0);
    assert.throws(() => evolve(failed, settle(p.launch)), /already settled/);
  }
});

test("oversubscribed campaign allocates pro rata once and keeps token receipts out of cash", () => {
  const initial = run(advance(6), pledge("lumen", 500));
  assert.equal(initial.cash, 9500);
  const closed = evolve(initial, advance(1));
  assert.equal(closed.pledges[0].settled, false);
  const result = evolve(closed, settle("lumen"));
  const p = result.pledges[0];
  assert.equal(p.day, 6);
  assert.equal(p.accepted, 414.937759);
  assert.equal(p.refund, 85.062241);
  assert.equal(p.tokens, p.accepted / 0.25);
  assert.equal(result.cash, 9585.062241);
  assert.equal(result.claimed, 0);
  assert.throws(() => evolve(restore(JSON.stringify(result)), settle("lumen")), /already settled/);
  assert.equal(evolve(result, advance(365)).cash, result.cash);
});

test("pledges enforce valid campaign, amount, balance, and a strict close day", () => {
  for (const amount of [-1, 0, 0.99, 10000.01, Infinity, NaN, "100"])
    assert.throws(() => run(pledge("lumen", amount)));
  assert.throws(() => run(pledge("unknown", 5)), /Choose/);
  assert.throws(() => run(advance(7), pledge("lumen", 1)), /closed/);
  assert.throws(() => run(advance(7), settle("lumen")), /no pledge/);
  assert.equal(run(pledge("nova", 10000), advance(30), settle("nova")).cash, 10000);
});

test("restore migrates older books and rejects malformed or inconsistent launch receipts", () => {
  const previous = run(deposit(), advance(2));
  const { pledges, ...old } = previous;
  assert.deepEqual(restore(JSON.stringify(old)), previous);
  const raw = run(pledge("lumen", 500));
  const final = run(pledge("lumen", 500), advance(7), settle("lumen"));
  const [p] = final.pledges;
  for (const invalid of [
    { ...raw, pledges: [{ ...raw.pledges[0], tokens: 7 }] },
    { ...final, day: 0 },
    { ...final, cash: 10000 },
    { ...final, pledges: [p, p] },
    { ...final, pledges: null },
    ...[
      { day: 7 },
      { launch: "unknown" },
      { settled: 1 },
      { refund: 500 },
      { tokens: p.tokens + 1 },
      { accepted: 0 },
    ].map((patch) => ({ ...final, pledges: [{ ...p, ...patch }] })),
  ])
    assert.deepEqual(restore(JSON.stringify(invalid)), fresh());
});

const reserveLP = (launch, amount) => ({ type: "reserveLP", launch, amount });
const recoverLP = (launch) => ({ type: "recoverLP", launch });

test("a funded launch holds creator reserves through the full lock, then releases once", () => {
  const before = run(advance(6), reserveLP("lumen", 2345.123456));
  assert.deepEqual(before.locks, [{ launch: "lumen", day: 6, amount: 2345.123456, returned: false }]);
  assert.equal(before.cash, 7654.876544);
  assert.equal(unlockDay(before, "lumen"), 372);
  assert.throws(() => evolve(evolve(before, advance(365)), recoverLP("lumen")), /day 372/);
  const returned = evolve(evolve(before, advance(366)), recoverLP("lumen"));
  assert.equal(returned.cash, 10000);
  assert.equal(returned.claimed, 0);
  assert.equal(returned.locks[0].returned, true);
  assert.equal(before.locks[0].returned, false);
  assert.deepEqual(restore(JSON.stringify(returned)), returned);
  assert.throws(() => evolve(returned, recoverLP("lumen")), /already/);
});

test("neither team nor extra creator liquidity can satisfy the soft cap", () => {
  const before = run(reserveLP("mist", 9500), pledge("mist", 499.99));
  assert.equal(unlockDay(before, "mist"), 14);
  assert.throws(() => evolve(evolve(before, advance(13)), recoverLP("mist")), /day 14/);
  const released = evolve(evolve(before, advance(14)), recoverLP("mist"));
  assert.equal(released.cash, 9500.01);
  assert.equal(released.pledges[0].settled, false);
  const after = evolve(released, settle("mist"));
  assert.equal(after.pledges[0].refund, 499.99);
  assert.equal(after.cash, 10000);
  assert.equal(run(reserveLP("nova", 10000), advance(30), recoverLP("nova")).cash, 10000);
});

test("a later user pledge can move the prospective release date without changing sale allocation", () => {
  const reserved = run(reserveLP("mist", 3000));
  assert.equal(unlockDay(reserved, "mist"), 14);
  const reached = evolve(reserved, pledge("mist", 500));
  assert.equal(unlockDay(reached, "mist"), 194);
  const day14 = evolve(reached, advance(14));
  assert.throws(() => evolve(day14, recoverLP("mist")), /day 194/);
  const settled = evolve(day14, settle("mist"));
  assert.equal(settled.cash, 6500);
  assert.equal(settled.pledges[0].accepted, 500);
  assert.equal(unlockDay(settled, "mist"), 194);
  const after = evolve(evolve(restore(JSON.stringify(settled)), advance(180)), recoverLP("mist"));
  assert.equal(after.cash, 9500);
  assert.equal(after.pledges[0].tokens, 5000);
});

test("creator locks enforce campaign, budget, timing, uniqueness, and minimum deposit", () => {
  assert.throws(() => unlockDay(fresh(), "invalid"), /Choose/);
  assert.throws(() => run(reserveLP("invalid", 1)), /Choose/);
  assert.throws(() => run(recoverLP("lumen")), /no creator/);
  for (const amount of [NaN, Infinity, -1, 0.99, 10000.01, "5"])
    assert.throws(() => run(reserveLP("mist", amount)));
  assert.throws(() => run(advance(7), reserveLP("lumen", 1)), /closed/);
  assert.throws(() => run(reserveLP("mist", 1), reserveLP("mist", 2)), /already/);
  assert.throws(() => run(pool, reserveLP("mist", 6350.01)), /balance/);
  assert.throws(() => run(reserveLP("mist", 9900), pledge("nova", 101)), /balance/);
  const multi = run(reserveLP("lumen", 1), reserveLP("mist", 1), reserveLP("nova", 1));
  assert.equal(multi.cash, 9997);
  assert.deepEqual(restore(JSON.stringify(multi)), multi);
});

test("restore accepts legacy records but rejects invalid, duplicate and premature reserve receipts", () => {
  const previous = run(pool, pledge("nova", 1));
  const { locks, ...legacy } = previous;
  assert.deepEqual(restore(JSON.stringify(legacy)), previous);
  const saved = run(reserveLP("lumen", 1), advance(7));
  const [lock] = saved.locks;
  for (const patch of [
    { locks: null },
    { locks: [lock, lock], cash: 9998 },
    { locks: [{ ...lock, day: 7 }] },
    { locks: [{ ...lock, launch: "unknown" }] },
    { locks: [{ ...lock, amount: 0 }], cash: 10000 },
    { locks: [{ ...lock, returned: true }], cash: 10000 },
    { locks: [{ ...lock, returned: "false" }] },
    { cash: 10000 },
  ])
    assert.deepEqual(restore(JSON.stringify({ ...saved, ...patch })), fresh());
});
