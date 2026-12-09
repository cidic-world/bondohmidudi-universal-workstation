"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../input-validation.js");
const validation = globalThis.ZerashInputValidation;

test("reads complete finite numeric values only", () => {
  assert.equal(validation.readNumber("12.5"), 12.5);
  assert.equal(validation.readNumber("-3e2"), -300);
  for (const value of ["", "  ", "12abc", "Infinity", "NaN", "1.2.3"]) {
    assert.ok(Number.isNaN(validation.readNumber(value)), String(value));
  }
});
test("reads safe whole integers only", () => {
  assert.equal(validation.readInteger("-12"), -12);
  for (const value of ["", "2.5", "4abc", "1e2", "9007199254740992"]) {
    assert.ok(Number.isNaN(validation.readInteger(value)), String(value));
  }
});
test("reports the first missing or invalid required value", () => {
  assert.throws(() => validation.requireFinite([1, NaN], ["length", "width"]), /width/);
  assert.doesNotThrow(() => validation.requireFinite([0, -1], ["a", "b"]));
});
