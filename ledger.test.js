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
