"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
require("../expression-parser.js");

const evaluate = globalThis.ZerashExpressionParser.evaluate;

test("supports arithmetic precedence and parentheses", () => {
  assert.equal(evaluate("2+3*(4^2)"), 50);
  assert.equal(evaluate("(2+3)*(4-1)"), 15);
  assert.equal(evaluate("2(3+4)"), 14);
});

test("supports right-associative powers and unary signs", () => {
  assert.equal(evaluate("2^3^2"), 512);
  assert.equal(evaluate("-2^2"), -4);
  assert.equal(evaluate("2^-2"), 0.25);
});

test("supports constants and implicit multiplication", () => {
  assert.equal(evaluate("2pi"), 2 * Math.PI);
  assert.equal(evaluate("2e"), 2 * Math.E);
  assert.equal(evaluate("phi"), (1 + Math.sqrt(5)) / 2);
  assert.equal(evaluate("g"), 9.80665);
  assert.equal(evaluate("c"), 299792458);
});

test("supports degree-based trig and math functions", () => {
  assert.ok(Math.abs(evaluate("sin(30)") - 0.5) < 1e-12);
  assert.ok(Math.abs(evaluate("cos(60)") - 0.5) < 1e-12);
  assert.equal(evaluate("sqrt(81)+abs(-2)"), 11);
  assert.equal(evaluate("ln(e)"), 1);
  assert.equal(evaluate("log(100)"), 2);
});

test("supports the existing unit shortcuts", () => {
  assert.equal(evaluate("1km+50cm"), 1000.5);
  assert.equal(evaluate("10g"), 0.01);
  assert.equal(evaluate("2kg+500g"), 2.5);
  assert.equal(evaluate("3m+20cm"), 3.2);
});

test("rejects malformed, unsupported, and unsafe expressions", () => {
  for (const expression of [
    "", "2+", "(2+3", "2+3)", "1/0", "1%0",
    "sqrt(-1)", "unknown(1)", "1;globalThis.process.exit()",
    "Math.max(1,2)", "2**3"
  ]) {
    assert.throws(() => evaluate(expression), undefined, expression || "empty input");
  }
});

test("enforces input, token, and nesting limits", () => {
  assert.throws(() => evaluate("1+".repeat(130) + "1"), /too long|too complex/i);
  assert.throws(() => evaluate("(".repeat(33) + "1" + ")".repeat(33)), /nesting/i);
});


test("rejects overflow in intermediate operations and unit conversions", () => {
  assert.throws(() => evaluate("1e308*2/2"), /numeric range/i);
  assert.throws(() => evaluate("1e308km"), /numeric range/i);
  assert.throws(() => evaluate("tan(90)"), /undefined/i);
  assert.throws(() => evaluate("tan(270)"), /undefined/i);
});

test("unit addition and subtraction require compatible physical dimensions",()=>{
 assert.equal(evaluate("1km+50cm"),1000.5);
 assert.equal(evaluate("2kg+500g"),2.5);
 assert.throws(()=>evaluate("1km+1kg"),/incompatible units/);
 assert.throws(()=>evaluate("1m-1kg"),/incompatible units/);
});
test("unit multiplication division and integer powers preserve dimensional validity",()=>{
 assert.equal(evaluate("1km/500m"),2);
 assert.equal(evaluate("(2m)^2"),4);
 assert.equal(evaluate("1km*1kg+500m*1kg"),1500000);
 assert.throws(()=>evaluate("(4m)^0.5"),/whole-number exponent/);
 assert.throws(()=>evaluate("sqrt(4m)"),/dimensionless/);
});
test("unit suffix parsing preserves the gravity constant and mixed-scale conversions",()=>{
 assert.equal(evaluate("g"),9.80665);
 assert.equal(evaluate("2*g"),2*9.80665);
 assert.equal(evaluate("10g"),0.01);
 assert.equal(evaluate("1km+500m"),1500);
});
