const test = require("node:test");
const assert = require("node:assert/strict");
const W = require("../welcome.js");

const base = { seen: false, authState: "out", hasUser: false, acctOn: false, view: "home", busy: false };
const show = (o) => W.shouldShowWelcome(Object.assign({}, base, o));

test("shows for a first-time signed-out visitor", () => {
  assert.equal(W.KEY, "cz_welcome_v1");
  assert.equal(show({}), true);
  assert.equal(show({ view: "films" }), true);
  assert.equal(show({ view: "" }), true);
});

test("never shows once dismissed or already shown", () => {
  assert.equal(show({ seen: true }), false);
});

test("never shows while auth is loading or unknown", () => {
  assert.equal(show({ authState: undefined }), false);
  assert.equal(show({ authState: "pending" }), false);
  assert.equal(show({ authState: "error" }), false);
});

test("never shows to signed-in users", () => {
  assert.equal(show({ authState: "in" }), false);
  assert.equal(show({ hasUser: true }), false);
  assert.equal(show({ acctOn: true }), false);
});

test("stays out of the way on the account page and over open sheets", () => {
  assert.equal(show({ view: "account" }), false);
  assert.equal(show({ view: "Account" }), false);
  assert.equal(show({ busy: true }), false);
});

test("missing input means no card", () => {
  assert.equal(W.shouldShowWelcome(), false);
  assert.equal(W.shouldShowWelcome({}), false);
});
