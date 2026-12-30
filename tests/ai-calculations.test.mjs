import test from "node:test";
import assert from "node:assert/strict";
import { solveDeterministic } from "../ai-worker/src/calculations.mjs";

test("percentage questions are evaluated deterministically with working", () => {
  const result = solveDeterministic("What is 18% of 2,450?");
  assert.equal(result.type, "percentage");
  assert.match(result.answer, /441/);
  assert.match(result.answer, /Formula:/);
});

test("arithmetic respects parentheses, precedence and powers", () => {
  assert.match(solveDeterministic("Calculate 2+3*(4^2)").answer, /Result: 50/);
  assert.match(solveDeterministic("What is (10 - 4) / 3?").answer, /Result: 2/);
  assert.match(solveDeterministic("2^3^2").answer, /Result: 512/);
});

test("division by zero and malformed expressions are rejected", () => {
  assert.equal(solveDeterministic("calculate 10 / 0").type, "calculation_error");
  assert.equal(solveDeterministic("calculate 2 +").type, "calculation_error");
  assert.equal(solveDeterministic("calculate 2 + alert(1)"), null);
});

test("common length, mass, volume and time conversions use standard factors", () => {
  const distance = solveDeterministic("Convert 125 kilometres to miles");
  assert.equal(distance.type, "unit_conversion");
  assert.match(distance.answer, /77\.671/);
  assert.match(solveDeterministic("5 kg to pounds").answer, /11\.0231/);
  assert.match(solveDeterministic("2 litres to millilitres").answer, /2000/);
  assert.match(solveDeterministic("2 hours to minutes").answer, /120/);
});

test("temperature conversions handle Fahrenheit and Celsius", () => {
  assert.match(solveDeterministic("100 celsius to fahrenheit").answer, /212/);
  assert.match(solveDeterministic("32 fahrenheit to celsius").answer, /0/);
});

test("unsupported questions are left for the language model", () => {
  assert.equal(solveDeterministic("Explain compound interest in simple terms"), null);
  assert.equal(solveDeterministic("What is the current exchange rate from USD to KES?"), null);
});

test("linear equations are solved with exact coefficient balancing", () => {
  assert.match(solveDeterministic("Solve 3x + 7 = 28").answer, /x = 7/);
  assert.match(solveDeterministic("2x + 3 = 5x - 6").answer, /x = 3/);
  assert.match(solveDeterministic("-x + 4 = 1").answer, /x = 3/);
});

test("linear equation edge cases distinguish no and infinitely many solutions", () => {
  assert.match(solveDeterministic("Solve x + 1 = x + 2").answer, /no solution/i);
  assert.match(solveDeterministic("Solve x + 1 = x + 1").answer, /infinitely many/i);
  assert.equal(solveDeterministic("Solve x^2 = 9"), null);
});
