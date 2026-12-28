const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../ov-media.js");

test("landscape photo is scaled so the long side is 600", () => {
  assert.deepEqual(M.resizeDims(1200, 800, 600), { w: 600, h: 400, scaled: true });
});

test("portrait photo is scaled so the long side is 600", () => {
  assert.deepEqual(M.resizeDims(800, 1200, 600), { w: 400, h: 600, scaled: true });
});

test("small photo is never upscaled", () => {
  assert.deepEqual(M.resizeDims(300, 200, 600), { w: 300, h: 200, scaled: false });
});

test("photo exactly at the limit is kept as is", () => {
  assert.deepEqual(M.resizeDims(600, 600, 600), { w: 600, h: 600, scaled: false });
});

test("very thin strip keeps at least 1px on the short side", () => {
  assert.deepEqual(M.resizeDims(1, 5000, 600), { w: 1, h: 600, scaled: true });
});

test("default max side is 600", () => {
  assert.equal(M.MAX_SIDE, 600);
  assert.equal(M.resizeDims(3000, 1500).w, 600);
});

test("invalid sizes give null", () => {
  assert.equal(M.resizeDims(0, 100), null);
  assert.equal(M.resizeDims(100, -5), null);
  assert.equal(M.resizeDims("abc", 100), null);
  assert.equal(M.resizeDims(NaN, 100), null);
});

test("result never exceeds the max side for a range of inputs", () => {
  for (const [w, h] of [[4000, 3000], [3000, 4000], [1080, 1920], [601, 10], [10, 601]]) {
    const d = M.resizeDims(w, h, 600);
    assert.ok(Math.max(d.w, d.h) <= 600, `${w}x${h} -> ${d.w}x${d.h}`);
    assert.ok(d.w >= 1 && d.h >= 1);
  }
});
