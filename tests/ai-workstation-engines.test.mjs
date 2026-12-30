import test from "node:test";
import assert from "node:assert/strict";
import { solveWorkstation } from "../ai-worker/src/workstation-engines.mjs";

test("statistics adapter matches population reference values", () => {
  const r=solveWorkstation("statistics 1,2,2,3");
  assert.equal(r.engine,"ZerashMathCore.statistics");
  assert.match(r.answer,/mean: 2/);
  assert.match(r.answer,/median: 2/);
  assert.match(r.answer,/mode: 2/);
  assert.match(r.answer,/variance: 0.5/);
  assert.match(r.answer,/standardDeviation: 0.707106781187/);
});

test("matrix adapters match independent determinant and multiplication references", () => {
  const d=solveWorkstation("determinant [1,2,3,4]");
  assert.equal(d.engine,"ZerashMatrixAnalysis.det2");
  assert.match(d.answer,/-2/);
  const p=solveWorkstation("multiply [1,2,3,4] by [5,6,7,8]");
  assert.match(p.answer,/19, 22; 43, 50/);
});

test("financial adapters match compound, loan, ROI, CAGR and break-even references", () => {
  assert.match(solveWorkstation("compound interest P=1000, rate=0.1, n=1, years=1").answer,/futureValue: 1100/);
  assert.match(solveWorkstation("loan payment P=1000, monthly rate=0.01, payments=12").answer,/monthlyPayment: 88.8487886783/);
  assert.match(solveWorkstation("ROI initial=100, final=150").answer,/percent: 50/);
  assert.match(solveWorkstation("CAGR initial=100, final=121, years=2").answer,/percent: 10/);
  assert.match(solveWorkstation("break-even fixed=1000, price=50, variable=30").answer,/units: 50/);
});

test("engineering adapters match independent reference cases and units", () => {
  assert.match(solveWorkstation("ohm voltage current=2, resistance=5").answer,/value: 10/);
  assert.match(solveWorkstation("roof rise=3, run=4").answer,/rafter: 5/);
  assert.match(solveWorkstation("pythagorean a=3, b=4").answer,/value: 5/);
  assert.match(solveWorkstation("rectangular volume length=2, width=3, depth=4").answer,/value: 24/);
  assert.match(solveWorkstation("trapezoid parallel sides=4, 6, height=3").answer,/value: 15/);
  assert.match(solveWorkstation("rebar diameter_mm=16, length_m=12").answer,/value: 18.962962963/);
});

test("malformed or unsupported prompts are not misclassified as verified calculations", () => {
  assert.equal(solveWorkstation("statistics 1,2,not-a-number"),null);
  assert.equal(solveWorkstation("determinant [1,2,3]"),null);
  assert.equal(solveWorkstation("Explain how a roof truss works"),null);
  assert.throws(()=>solveWorkstation("loan payment P=1000, monthly rate=-1, payments=12"));
});
