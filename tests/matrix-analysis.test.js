"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
require("../matrix-analysis.js");
const m=globalThis.ZerashMatrixAnalysis;
test("2x2 determinant matches independent reference",()=>{
 assert.equal(m.det2([1,2,3,4]),-2);
 assert.equal(m.det2([4,7,2,6]),10);
});
test("3x3 determinant matches independent reference",()=>{
 assert.equal(m.det3([1,2,3,0,1,4,5,6,0]),1);
 assert.equal(m.det3([2,0,1,3,0,0,5,1,1]),3);
});
test("2x2 matrix multiplication matches independent reference",()=>{
 assert.deepEqual(m.multiply2([1,2,3,4],[5,6,7,8]),[19,22,43,50]);
 assert.deepEqual(m.multiply2([1,0,0,1],[9,8,7,6]),[9,8,7,6]);
});
test("matrix helpers reject malformed, non-finite and overflowing values",()=>{
 assert.throws(()=>m.det2([1,2,3]),/wrong number/);
 assert.throws(()=>m.det3([1,2,3,4,5,6,7,8,Infinity]),/finite/);
 assert.throws(()=>m.det2([Number.MAX_VALUE,0,0,-2]),/numeric range|finite/);
 assert.throws(()=>m.multiply2([Number.MAX_VALUE,0,0,1],[2,0,0,1]),/numeric range|finite/);
});

test("matrix determinant identifies singular and identity matrices",()=>{
 assert.equal(m.det2([1,2,2,4]),0);
 assert.equal(m.det3([1,0,0,0,1,0,0,0,1]),1);
});
test("matrix multiplication preserves identity on either side",()=>{
 const a=[2,3,5,7],identity=[1,0,0,1];
 assert.deepEqual(m.multiply2(identity,a),a);
 assert.deepEqual(m.multiply2(a,identity),a);
});

test("scaled determinants preserve values for mixed row magnitudes",()=>{
 assert.equal(m.det2([1e200,0,0,1e-200]),1);
 assert.equal(m.det3([1e200,0,0,0,1e-200,0,0,0,1]),1);
});
test("determinants preserve row-swap signs and detect repeated rows",()=>{
 assert.equal(m.det2([0,1,1,0]),-1);
 assert.equal(m.det3([1,2,3,1,2,3,4,5,6]),0);
});
test("scaled multiplication avoids avoidable intermediate overflow",()=>{
 const x=m.multiply2([Number.MAX_VALUE,0,0,1],[0,0,0.5,1]);
 assert.equal(x[0],0);assert.equal(x[3],1);assert.ok(Number.isFinite(x[2]));
});
test("matrix operations reject wrong dimensions",()=>{
 assert.throws(()=>m.det3([1,2,3,4]));
 assert.throws(()=>m.multiply2([1,2,3,4],[1,2,3]));
 assert.equal(m.det2([1,1,1,1]),0);
});
