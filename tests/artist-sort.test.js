// Run with: node --test tests/artist-sort.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../artist_sort.js");

const works = () => [
  { i: "a", t: "بيت", y: "2010", rt: 7.2, pv: 300 },
  { i: "b", t: "ألف", y: "2018", rt: 0, pv: 0 },
  { i: "c", t: "جيم", y: "", rt: 8.5, pv: 1000 },
  { i: "d", t: "دال", y: "2002", rt: 5.0, pv: 40 },
  { i: "e", t: "هاء", y: "2018", rt: 7.2, pv: 50 },
  { i: "f", t: "واو", y: "1995", rt: 0, pv: 0 },
];
const ids = (list) => list.map((w) => w.i).join(",");

test("new: year descending, missing year last, title breaks ties", () => {
  // ألف و هاء سنة 2018، الترتيب بالعنوان؛ الناقص السنة آخر خالص
  assert.equal(ids(S.sortWorks(works(), "new")), "b,e,a,d,f,c");
});

test("old: year ascending, missing year still last", () => {
  assert.equal(ids(S.sortWorks(works(), "old")), "f,d,a,b,e,c");
});

test("rating_desc: highest first, unrated last", () => {
  // c 8.5، ثم a و e بـ7.2 (تعادل: اللي عدد أصواته أكبر يطلع الأول)، ثم d، ثم غير المقيّم
  assert.equal(ids(S.sortWorks(works(), "rating_desc")), "c,a,e,d,b,f");
});

test("rating_asc: lowest first, unrated still last", () => {
  // d 5.0، ثم a و e بـ7.2 (تعادل: اللي عدد أصواته أكبر يطلع الأول)، ثم c، ثم غير المقيّم
  assert.equal(ids(S.sortWorks(works(), "rating_asc")), "d,a,e,c,b,f");
});

test("pop_desc: most votes first, works with no votes last", () => {
  assert.equal(ids(S.sortWorks(works(), "pop_desc")), "c,a,e,d,b,f");
});

test("pop_asc: fewest votes first, works with no votes still last", () => {
  assert.equal(ids(S.sortWorks(works(), "pop_asc")), "d,e,a,c,b,f");
});

test("unknown mode falls back to the default (new)", () => {
  assert.equal(S.norm("bogus"), "new");
  assert.equal(ids(S.sortWorks(works(), "bogus")), ids(S.sortWorks(works(), "new")));
});

test("sort does not mutate the input list", () => {
  const list = works();
  const before = ids(list);
  S.sortWorks(list, "pop_asc");
  assert.equal(ids(list), before);
});

test("equal keys keep input order (stable)", () => {
  const same = [
    { i: "x1", t: "نفس", y: "2000", rt: 0, pv: 0 },
    { i: "x2", t: "نفس", y: "2000", rt: 0, pv: 0 },
    { i: "x3", t: "نفس", y: "2000", rt: 0, pv: 0 },
  ];
  assert.equal(ids(S.sortWorks(same, "new")), "x1,x2,x3");
  assert.equal(ids(S.sortWorks(same, "pop_desc")), "x1,x2,x3");
});

test("default order matches the old year-desc comparator exactly", () => {
  const old = (a, b) => (parseInt(b.y, 10) || 0) - (parseInt(a.y, 10) || 0) || String(a.t).localeCompare(String(b.t), "ar");
  const list = works();
  const expected = list.slice().sort(old).map((w) => w.i).join(",");
  assert.equal(ids(S.sortWorks(list, "new")), expected);
});
