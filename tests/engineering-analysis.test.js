"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
require("../engineering-analysis.js");
const e=globalThis.ZerashEngineeringAnalysis;
test("Ohm law and power calculations",()=>{
 assert.equal(e.electrical("voltage",2,10).value,20);
 assert.equal(e.electrical("current",12,4).value,3);
 assert.equal(e.electrical("resistance",12,3).value,4);
 assert.equal(e.electrical("power",12,2).value,24);
});
test("balanced three-phase real power",()=>{
 const x=e.electrical("threephase",400,10,.8);
 assert.ok(Math.abs(x.value-5542.562584220407)<1e-9);
 assert.match(x.formula,/√3/);
});
test("divider, battery, LED resistor and RC time constant",()=>{
 assert.equal(e.electrical("divider",12,1000,1000).value,6);
 assert.equal(e.electrical("battery",5000,500).value,10);
 assert.equal(e.electrical("led",12,2,20).value,500);
 assert.equal(e.electrical("rc",1000,.0001).value,.1);
});
test("electrical functions reject invalid and overflow inputs",()=>{
 assert.throws(()=>e.electrical("current",12,0));
 assert.throws(()=>e.electrical("divider",12,0,100));
 assert.throws(()=>e.electrical("threephase",400,10,1.1));
 assert.throws(()=>e.electrical("led",2,2,20));
 assert.throws(()=>e.electrical("power",Number.MAX_VALUE,2));
});
test("roof pitch uses consistent units and independent right-triangle values",()=>{
 const x=e.roof(3,4);
 assert.equal(x.angle,Math.atan(.75)*180/Math.PI);
 assert.equal(x.slope,75);
 assert.equal(x.rafter,5);
 assert.throws(()=>e.roof(3,0));
 assert.throws(()=>e.roof(-1,4));
});
test("architecture geometry formulas",()=>{
 assert.equal(e.architecture("pythag",3,4).value,5);
 assert.equal(e.architecture("volume",2,3,4).value,24);
 assert.equal(e.architecture("trapezoid",4,6,3).value,15);
 assert.ok(Math.abs(e.architecture("circle-seg",2,90).value-(Math.PI-2))<1e-12);
 assert.equal(e.architecture("heron",3,4,5).value,6);
});
test("rebar and beam assumptions/formulas",()=>{
 assert.ok(Math.abs(e.architecture("rebar",12,6).value-(144/162*6))<1e-12);
 assert.equal(e.architecture("beam",10,4,1).value,10);
 assert.equal(e.architecture("beam",5,4,2).value,10);
 assert.match(e.architecture("beam",5,4,2).assumptions,/uniformly distributed/);
});
test("architecture rejects invalid dimensions and unsupported modes",()=>{
 assert.throws(()=>e.architecture("volume",1,0,3));
 assert.throws(()=>e.architecture("heron",1,2,3));
 assert.throws(()=>e.architecture("beam",5,0,1));
 assert.throws(()=>e.architecture("missing",1,2,3));
});

test("voltage divider remains stable when resistance sum would overflow",()=>{
 const x=e.electrical("divider",Number.MAX_VALUE,Number.MAX_VALUE,Number.MAX_VALUE);
 assert.equal(x.value,Number.MAX_VALUE/2);
});
test("Heron area remains accurate for large finite, well-scaled sides",()=>{
 const x=e.architecture("heron",1e100,1e100,1e100);
 assert.ok(Number.isFinite(x.value));
 assert.ok(Math.abs(x.value/(Math.sqrt(3)*2.5e199)-1)<1e-12);
});
test("signed Ohm-law inputs remain supported by the declared convention",()=>{
 assert.equal(e.electrical("voltage",-2,5).value,-10);
 assert.equal(e.electrical("power",-12,2).value,-24);
});

test("stair estimate counts treads as one fewer than risers",()=>{
 const source=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","script.js"),"utf8");
 assert.match(source,/ZerashEngineeringAnalysis\\.architecture\\(mode,a,b,Number\\.isFinite\\(rawC\\)\\?rawC:190\\)/);
 const x=e.architecture("stairs",2800,250,190);assert.equal(x.details.treads,14);assert.equal(x.value,3500);
});
test("concrete 1:2:4 estimate cannot silently change its seven-part denominator",()=>{
 const source=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","script.js"),"utf8");
 assert.match(source,/ZerashEngineeringAnalysis\\.architecture\\(mode,a,Number\\.isFinite\\(b\\)\\?b:undefined\\)/);
 const x=e.architecture("concrete",1);assert.equal(x.details.cement,1.54/7*1440);
});

test("small-angle circular segment uses a stable series approximation",()=>{
 const radius=10,angleDegrees=1e-5;
 const x=e.architecture("circle-seg",radius,angleDegrees).value;
 const theta=angleDegrees*Math.PI/180;
 const expected=radius*radius*theta*theta*theta/12;
 assert.ok(Math.abs(x/expected-1)<1e-10);
});
test("extreme-resistance voltage divider remains numerically stable",()=>{
 const x=e.electrical("divider",12,Number.MAX_VALUE,Number.MAX_VALUE);
 assert.equal(x.value,6);
});

test("beam estimator explicitly limits its result to a bending-moment estimate",()=>{
 const x=e.architecture("beam",10,4,1);
 assert.equal(x.value,10);
 assert.match(x.assumptions,/not a structural safety check/i);
 assert.throws(()=>e.architecture("beam",Number.MAX_VALUE,Number.MAX_VALUE,2),/numeric range|finite/i);
});
test("circular segment boundary angles produce finite zero-area endpoints",()=>{
 assert.equal(e.architecture("circle-seg",5,0).value,0);
 assert.ok(Math.abs(e.architecture("circle-seg",5,360).value-25*Math.PI)<1e-10);
});
test("roof calculation preserves the input length unit",()=>{
 const x=e.roof(6,8);
 assert.equal(x.rafter,10);
 assert.match(x.assumptions,/same length unit/i);
});

test("trapezoid area avoids avoidable intermediate overflow",()=>{
 assert.ok(Math.abs(e.architecture("trapezoid",1e308,1e308,1e-308).value-1)<1e-12);
});
test("beam formulas preserve finite values with large loads",()=>{
 assert.ok(Math.abs(e.architecture("beam",Number.MAX_VALUE,2,1).value-Number.MAX_VALUE/2)<1e293);
 assert.ok(Math.abs(e.architecture("beam",Number.MAX_VALUE,2,2).value-Number.MAX_VALUE/2)<1e293);
});
test("stair estimate exposes independent riser tread and run values",()=>{
 const x=e.architecture("stairs",2800,250,190);
 assert.equal(x.details.risers,15);assert.equal(x.details.treads,14);
 assert.equal(x.details.actualRiser,2800/15);assert.equal(x.value,3500);
 assert.throws(()=>e.architecture("stairs",2800,250,0));
});
test("concrete estimate exposes auditable 1:2:4 quantities",()=>{
 const x=e.architecture("concrete",1);
 assert.equal(x.details.dryVolume,1.54);
 assert.equal(x.details.cement,1.54/7*1440);
 assert.equal(x.details.sand,1.54/7*2*1600);
 assert.equal(x.details.aggregate,1.54/7*4*1500);
 assert.throws(()=>e.architecture("concrete",1,6));
});
test("roof pitch remains stable for equal very large dimensions",()=>{
 const x=e.roof(Number.MAX_VALUE/2,Number.MAX_VALUE/2);
 assert.equal(x.angle,45);assert.equal(x.slope,100);
});

test("zero-sided trapezoid returns zero area without division by zero",()=>{
 assert.equal(e.architecture("trapezoid",0,0,5).value,0);
});
test("reinforcement mass avoids unnecessary squared-diameter overflow",()=>{
 const x=e.architecture("rebar",1e150,1e-150);
 assert.ok(Number.isFinite(x.value));
 assert.ok(Math.abs(x.value/(1e150/162)-1)<1e-12);
});
test("three-phase power remains stable with a small power factor",()=>{
 const x=e.electrical("threephase",1e150,1e150,1e-150);
 assert.ok(Number.isFinite(x.value));
 assert.ok(Math.abs(x.value/(Math.sqrt(3)*1e150)-1)<1e-12);
});
