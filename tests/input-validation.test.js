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

test("ISO calendar dates reject impossible dates and accept leap days",()=>{
  assert.deepEqual(validation.parseISODate("2024-02-29"),{year:2024,month:2,day:29});
  assert.equal(validation.parseISODate("2023-02-29"),null);
  assert.equal(validation.parseISODate("2024-13-01"),null);
  assert.equal(validation.parseISODate("2024-2-01"),null);
});
test("date difference and date shifting are calendar-day based",()=>{
  assert.equal(validation.daysBetween("2024-02-28","2024-03-01"),2);
  assert.equal(validation.daysBetween("2024-03-01","2024-02-28"),-2);
  assert.equal(validation.addDays("2024-02-28",1),"2024-02-29");
  assert.equal(validation.addDays("2024-02-28",2),"2024-03-01");
  assert.throws(()=>validation.addDays("2024-02-30",1));
});
test("age calculation rejects future and invalid birth dates",()=>{
  assert.throws(()=>validation.ageOn("2025-02-29",new Date("2026-01-01T12:00:00Z")));
  assert.throws(()=>validation.ageOn("2030-01-01",new Date("2026-01-01T12:00:00Z")));
});
test("time-zone list validation enforces non-empty and maximum count",()=>{
  assert.deepEqual(validation.validateTimeZones("Europe/Amsterdam, Africa/Nairobi"),["Europe/Amsterdam","Africa/Nairobi"]);
  assert.throws(()=>validation.validateTimeZones("  "));
  assert.throws(()=>validation.validateTimeZones(Array(11).fill("UTC").join(",")));
});
