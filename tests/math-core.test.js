"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../math-core.js");
const core = globalThis.ZerashMathCore;

test("factorials preserve valid values and reject unsupported inputs", () => {
  assert.equal(core.factorial(0), 1);
  assert.equal(core.factorial(5), 120);
  assert.ok(Number.isFinite(core.factorial(170)));
  assert.throws(() => core.factorial(171), /0 to 170/);
  assert.throws(() => core.factorial(2.5), /whole number/);
});

test("combinations and permutations avoid factorial-intermediate overflow", () => {
  assert.equal(core.combinations(5, 2), 10);
  assert.equal(core.combinations(170, 85), 9.0);
  assert.equal(core.permutations(5, 2), 20);
  assert.equal(core.combinations(10, 0), 1);
  assert.equal(core.permutations(10, 0), 1);
  assert.throws(() => core.combinations(5, 6), /0 ≤ r ≤ n/);
  assert.throws(() => core.permutations(171, 1), /0 ≤ r ≤ n/);
});

test("statistics calculate stable mean, median and population variance", () => {
  const result = core.statistics([1, 2, 2, 3]);
  assert.equal(result.count, 4);
  assert.equal(result.sum, 8);
  assert.equal(result.mean, 2);
  assert.equal(result.median, 2);
  assert.equal(result.mode, 2);
  assert.equal(result.variance, 0.5);
  assert.equal(result.standardDeviation, Math.sqrt(0.5));
});

test("statistics handle large finite values without avoidable median overflow", () => {
  const result = core.statistics([Number.MAX_VALUE, Number.MAX_VALUE]);
  assert.equal(result.median, Number.MAX_VALUE);
  assert.equal(result.mean, Number.MAX_VALUE);
  assert.throws(() => core.statistics([Number.MAX_VALUE, Number.MAX_VALUE]), /numeric range/);
});

test("statistics reject empty, non-finite, oversized and overflowing datasets", () => {
  assert.throws(() => core.statistics([]), /1–10,000/);
  assert.throws(() => core.statistics([1, Infinity]), /1–10,000/);
  assert.throws(() => core.statistics(Array(10001).fill(1)), /1–10,000/);
  assert.throws(() => core.statistics([Number.MAX_VALUE, Number.MAX_VALUE]), /numeric range/);
});
