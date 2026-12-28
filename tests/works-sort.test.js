const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../works_sort.js");

const W = (i, y) => ({ i, y });

test("upcoming = year after the last released year; missing year is not upcoming", () => {
  assert.equal(S.LAST_RELEASED_YEAR, 2026);
  assert.equal(S.isUpcoming(W(1, 2027)), true);
  assert.equal(S.isUpcoming(W(1, "2028")), true);
  assert.equal(S.isUpcoming(W(1, 2026)), false);
  assert.equal(S.isUpcoming(W(1, 1960)), false);
  assert.equal(S.isUpcoming(W(1, null)), false);
  assert.equal(S.isUpcoming(W(1, "")), false);
  assert.equal(S.isUpcoming({}), false);
  assert.equal(S.isUpcoming(W(1, 2027), 2027), false);
});

test("releasedFirst puts released works first and keeps each group's order", () => {
  const list = [W("a", 2028), W("b", 2027), W("c", 2026), W("d", 2025), W("e", null), W("f", 2024)];
  const out = S.releasedFirst(list);
  assert.deepEqual(out.map(x => x.i), ["c", "d", "e", "f", "a", "b"]);
  assert.deepEqual(list.map(x => x.i), ["a", "b", "c", "d", "e", "f"], "input not mutated");
});

test("releasedFirst handles empty / missing lists", () => {
  assert.deepEqual(S.releasedFirst([]), []);
  assert.deepEqual(S.releasedFirst(null), []);
});

test("default order only when sort is 'new' and the user did not pick it", () => {
  assert.equal(S.useDefaultOrder("new", false), true);
  assert.equal(S.useDefaultOrder("", false), true);
  assert.equal(S.useDefaultOrder("new", true), false);
  assert.equal(S.useDefaultOrder("old", false), false);
  assert.equal(S.useDefaultOrder("az", false), false);
  assert.equal(S.useDefaultOrder("long", true), false);
});
