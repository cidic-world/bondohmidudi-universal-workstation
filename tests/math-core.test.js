"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
require("../math-core.js");
const core = globalThis.ZerashMathCore;

test("rounding preserves large finite values and validates precision", () => {
  assert.equal(core.round(1.23456789), 1.234568);
  assert.equal(core.round(1.23456789, 2), 1.23);
  assert.equal(core.round(1e300), 1e300);
  assert.equal(core.round(Infinity), Infinity);
  assert.throws(() => core.round(1.2, 16), /0 to 15/);
});

test("factorials preserve valid values and reject unsupported inputs", () => {
  assert.equal(core.factorial(0), 1);
  assert.equal(core.factorial(5), 120);
  assert.ok(Number.isFinite(core.factorial(170)));
  assert.throws(() => core.factorial(171), /0 to 170/);
  assert.throws(() => core.factorial(2.5), /whole number/);
});

test("combinations and permutations avoid factorial-intermediate overflow", () => {
  assert.equal(core.combinations(5, 2), 10);
  assert.ok(Math.abs(core.combinations(170, 85) / 9.144841e49 - 1) < 1e-6);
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
  const value = Number.MAX_VALUE / 2;
  const result = core.statistics([value, value]);
  assert.equal(result.median, value);
  assert.equal(result.mean, value);
});

test("statistics reject empty, non-finite, oversized and overflowing datasets", () => {
  assert.throws(() => core.statistics([]), /1–10,000/);
  assert.throws(() => core.statistics([1, Infinity]), /1–10,000/);
  assert.throws(() => core.statistics(Array(10001).fill(1)), /1–10,000/);
  assert.throws(() => core.statistics([Number.MAX_VALUE, Number.MAX_VALUE]), /numeric range/);
});


test("statistics expose sample variance and sample standard deviation separately", () => {
  const result = core.statistics([1, 2, 2, 3]);
  assert.equal(result.variance, 0.5);
  assert.equal(result.sampleVariance, 2 / 3);
  assert.equal(result.sampleStandardDeviation, Math.sqrt(2 / 3));
  const singleton = core.statistics([7]);
  assert.equal(singleton.sampleVariance, null);
  assert.equal(singleton.sampleStandardDeviation, null);
});

test("statistics handle negative values, even medians and tied modes deterministically",()=>{
 const x=core.statistics([-5,-1,-1,3]);
 assert.equal(x.mean,-1);
 assert.equal(x.median,-1);
 assert.equal(x.mode,-1);
 assert.equal(x.range,8);
 const tied=core.statistics([2,1,2,1]);
 assert.equal(tied.mode,2);
});
test("statistics report zero spread for constant datasets",()=>{
 const x=core.statistics([7,7,7]);
 assert.equal(x.variance,0);
 assert.equal(x.standardDeviation,0);
 assert.equal(x.sampleVariance,0);
});

test("surface estimator matches independent area coverage and coat cases",()=>{
 const x=core.surfaceEstimator(4,3,6,2);
 assert.equal(x.area,12);assert.equal(x.totalArea,24);assert.equal(x.units,4);
 assert.throws(()=>core.surfaceEstimator(4,3,0,2));
 assert.throws(()=>core.surfaceEstimator(4,3,6,1.5));
 assert.throws(()=>core.surfaceEstimator(Number.MAX_VALUE,2,1,2));
});
test("fuel estimator matches distance efficiency and price reference values",()=>{
 const x=core.fuel(500,10,200);
 assert.equal(x.litres,50);assert.equal(x.cost,10000);
 assert.equal(core.fuel(0,10,200).cost,0);
 assert.throws(()=>core.fuel(500,0,200));
 assert.throws(()=>core.fuel(500,10,-1));
 assert.throws(()=>core.fuel(Number.MAX_VALUE,Number.MIN_VALUE,200));
});
test("base conversion supports declared bases and rejects invalid digits or unsafe integers",()=>{
 assert.equal(core.baseConvert("1011",2).decimal,11);
 assert.equal(core.baseConvert("17",8).decimal,15);
 assert.equal(core.baseConvert("255",10).hexadecimal,"FF");
 assert.equal(core.baseConvert("ff",16).decimal,255);
 assert.throws(()=>core.baseConvert("102",2));
 assert.throws(()=>core.baseConvert("9007199254740992",10),/safe integer/);
});
