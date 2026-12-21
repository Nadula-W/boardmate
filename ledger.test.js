const { test } = require("node:test");
const assert = require("node:assert/strict");
const { due, item, ledger } = require("./ledger");
test("monthly repeats catch up once and stop before overdrawing the fund", () => {
  const fee = {
    ...item("a", "deposit", 1000, "contribution"),
    status: "confirmed",
  };
  const rent = { ...item("a", "rent", 300, "expense"), source: "fund" };
  const g = {
    owner: "a",
    joined: { a: "2026-01" },
    version: 0,
    events: [],
    items: [fee, rent],
    repeats: { [rent.id]: "2026-02-28" },
  };
  due(g, "2026-03-28");
  due(g, "2026-03-28");
  assert.equal(ledger(g).fund, 100);
  assert.equal(g.version, 2);
  due(g, "2026-04-28");
  assert.deepEqual(g.repeats, {});
  assert.equal(ledger(g).fund, 100);
});


test("monthly boarding fees accept installments and reserve pending amounts", () => {
  const { add, month } = require("./ledger");
  const mm = month();
  const g = { joined: { a: mm }, inactive: [], fees: { [mm]: 800000 }, items: [] };
  const submit = (amount) => add(g, { title: "Monthly boarding fee", kind: "contribution", month: mm, amount }, "a");
  const first = submit(700000);
  g.items.push(first);
  assert.throws(() => submit(100001), /Check month and amount/);
  const second = submit(100000);
  g.items.push(second);
  assert.throws(() => submit(1), /Check month and amount/);
  first.status = "confirmed";
  second.status = "confirmed";
  assert.equal(ledger(g).fund, 800000);
  second.status = "rejected";
  assert.equal(submit(100000).amount, 100000);
});
