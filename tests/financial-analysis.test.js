"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
require("../financial-analysis.js");
const f=globalThis.ZerashFinancialAnalysis;
test("compound interest matches independent reference case",()=>{const x=f.compound(1000,0.12,12,1);assert.ok(Math.abs(x.futureValue-1126.8250301319697)<1e-9);assert.ok(Math.abs(x.interest-126.8250301319697)<1e-9);});
test("loan payment and totals match independent reference case",()=>{const x=f.loan(100000,0.01,12);assert.ok(Math.abs(x.monthlyPayment-8884.878867834166)<1e-8);assert.ok(Math.abs(x.totalPaid-106618.54641401)<1e-6);assert.ok(Math.abs(x.totalInterest-6618.54641401)<1e-6);});
test("zero-rate loan amortizes principal evenly",()=>{const x=f.amortization(1200,0,12);assert.equal(x.monthlyPayment,100);assert.equal(x.rows[11].balance,0);assert.equal(x.totalInterest,0);});
test("amortization rows reconcile principal and interest",()=>{const x=f.amortization(10000,0.01,12);assert.ok(Math.abs(x.rows.reduce((s,r)=>s+r.principal,0)-10000)<1e-8);assert.ok(x.rows.every(r=>r.interest>=0&&r.principal>0&&r.balance>=0));});
test("inflation adjustment uses annual compounding",()=>{assert.equal(f.inflation(1000,0.05,2).adjustedAmount,1102.5);});
test("ROI and CAGR match independent examples",()=>{assert.equal(f.roi(100,125).percent,25);assert.ok(Math.abs(f.cagr(100,121,2).percent-10)<1e-10);});
test("break-even calculates contribution margin and units",()=>{const x=f.breakEven(10000,50,30);assert.equal(x.contribution,20);assert.equal(x.units,500);});
test("two-band illustrative tax separates both bands",()=>{const x=f.illustrativeTax(1000,10,600,20);assert.equal(x.firstBandTax,60);assert.equal(x.secondBandTax,80);assert.equal(x.tax,140);assert.equal(x.net,860);});
test("rejects invalid financial inputs and unsupported results",()=>{assert.throws(()=>f.loan(1000,-.01,12));assert.throws(()=>f.loan(1000,.01,0));assert.throws(()=>f.cagr(0,100,2));assert.throws(()=>f.breakEven(100,20,20));assert.throws(()=>f.illustrativeTax(100,101,50,10));});
test("loan payment remains stable for very small positive monthly rates",()=>{
 const x=f.loan(100000,1e-12,360);
 assert.ok(Number.isFinite(x.monthlyPayment));
 assert.ok(Math.abs(x.monthlyPayment-100000/360)<1e-6);
});
test("CAGR avoids overflow in the final-to-initial ratio",()=>{
 const x=f.cagr(1e-300,1e300,2);
 assert.ok(Number.isFinite(x.percent));
 assert.ok(x.percent>1e300);
 assert.equal(f.cagr(100,0,2).percent,-100);
});
test("ROI rejects non-positive initial investment and detects overflow",()=>{
 assert.throws(()=>f.roi(0,10),/positive/);
 assert.throws(()=>f.roi(-10,20),/positive/);
 assert.throws(()=>f.roi(1,Number.MAX_VALUE),/numeric range/);
});

test("loan formula handles small rates and long schedules without cancellation",()=>{
 for(const rate of [0,1e-14,1e-10,0.0001,0.2]){
  const x=f.loan(250000,rate,360);
  assert.ok(Number.isFinite(x.monthlyPayment));
  assert.ok(x.monthlyPayment>0);
 }
});
test("CAGR supports extreme ratios using logarithmic arithmetic",()=>{
 assert.ok(Number.isFinite(f.cagr(1e-300,1e300,2).percent));
 assert.equal(f.cagr(100,0,10).percent,-100);
});

test("break-even rejects negative variable costs and non-finite unit estimates",()=>{
 assert.throws(()=>f.breakEven(100,20,-1),/variable cost cannot be negative/);
 assert.throws(()=>f.breakEven(Number.MAX_VALUE,Number.MIN_VALUE,0),/numeric range/);
});
test("illustrative tax output remains finite for extreme inputs",()=>{
 const x=f.illustrativeTax(Number.MAX_VALUE,100,Number.MAX_VALUE,100);
 assert.ok(Number.isFinite(x.tax));
 assert.ok(Number.isFinite(x.net));
});

test("FIRE projection handles immediate target and exact 100-year boundary",()=>{
 const immediate=f.fire(10000,0,0,10000);
 assert.equal(immediate.reached,true);assert.equal(immediate.months,0);
 const exact=f.fire(0,0,10,12000,1200);
 assert.equal(exact.reached,true);assert.equal(exact.months,1200);assert.equal(exact.projectedBalance,12000);
});
test("FIRE projection matches independently calculated monthly compounding",()=>{
 const x=f.fire(1000,0.01,100,10000);
 let expected=1000,months=0;
 while(expected<10000&&months<1200){expected=expected*1.01+100;months++;}
 assert.equal(x.reached,true);assert.equal(x.months,months);
 assert.ok(Math.abs(x.projectedBalance-expected)<1e-8);
});
test("FIRE projection reports unreachable target and rejects invalid boundaries",()=>{
 const x=f.fire(100,0,0,101);
 assert.equal(x.reached,false);assert.equal(x.months,1200);
 assert.throws(()=>f.fire(-1,0,0,100));
 assert.throws(()=>f.fire(0,-1,0,100));
 assert.throws(()=>f.fire(0,0,-1,100));
 assert.throws(()=>f.fire(0,0,0,0));
});

test("cent-rounded amortization reconciles principal, interest and final payment",()=>{
 const x=f.amortization(1000,0.01,12);
 const principal=x.rows.reduce((s,row)=>s+Math.round(row.principal*100),0);
 const interest=x.rows.reduce((s,row)=>s+Math.round(row.interest*100),0);
 assert.equal(principal,100000);assert.equal(x.rows.at(-1).balance,0);
 assert.equal(x.principal,1000);assert.equal(x.totalInterest,interest/100);
 assert.equal(x.totalPaid,x.principal+x.totalInterest);
 assert.equal(x.finalPayment,x.rows.at(-1).interest+x.rows.at(-1).principal);
});
test("amortization rejects unsafe cent precision and negative amortization",()=>{
 assert.throws(()=>f.amortization(Number.MAX_SAFE_INTEGER,0.01,12),/cent-precision|safe/i);
 assert.throws(()=>f.amortization(1000,100,1200),/does not reduce|numeric range/i);
});
