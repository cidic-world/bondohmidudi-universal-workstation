const test = require("node:test");
const assert = require("node:assert/strict");
const v = require("../special-input-validation.js");

test("2D plot validation rejects blank, malformed and excessive inputs", () => {
  assert.throws(() => v.validatePlot({ expression:"", xmin:-1, xmax:1, samples:100, parameter:"a", parameterValue:1 }));
  assert.throws(() => v.validatePlot({ expression:"x", xmin:1, xmax:1, samples:100, parameter:"a", parameterValue:1 }));
  assert.throws(() => v.validatePlot({ expression:"x", xmin:0, xmax:10, samples:"100.5", parameter:"a", parameterValue:1 }));
  assert.throws(() => v.validatePlot({ expression:"x", xmin:0, xmax:10, samples:100, parameter:"x", parameterValue:1 }));
  assert.equal(v.validatePlot({ expression:"sin(x)", xmin:"-10", xmax:"10", samples:"400", parameter:"a", parameterValue:"2" }).samples, 400);
});

test("3D surface validation enforces finite ordered axes and bounded grid size", () => {
  assert.throws(() => v.validateSurface({ expression:"x*y", xmin:"", xmax:5, ymin:-5, ymax:5, steps:20 }));
  assert.throws(() => v.validateSurface({ expression:"x*y", xmin:-5, xmax:5, ymin:5, ymax:-5, steps:20 }));
  assert.throws(() => v.validateSurface({ expression:"x*y", xmin:-5, xmax:5, ymin:-5, ymax:5, steps:121 }));
  assert.equal(v.validateSurface({ expression:"x*y", xmin:-5, xmax:5, ymin:-5, ymax:5, steps:40 }).steps, 40);
});

test("OCR image validation accepts supported image types and rejects invalid or oversized files", () => {
  assert.equal(v.validateImageFile({ type:"image/png", size:1024 }), true);
  assert.throws(() => v.validateImageFile({ type:"application/pdf", size:1024 }));
  assert.throws(() => v.validateImageFile({ type:"image/png", size:0 }));
  assert.throws(() => v.validateImageFile({ type:"image/jpeg", size:10 * 1024 * 1024 + 1 }));
  assert.throws(() => v.validateImageDimensions(6000, 5000));
  assert.equal(v.validateImageDimensions(1920, 1080), true);
});

test("date parsing and day arithmetic handle leap days and invalid calendar dates", () => {
  assert.deepEqual(v.parseISODate("2024-02-29"), { year:2024, month:2, day:29 });
  assert.equal(v.parseISODate("2025-02-29"), null);
  assert.equal(v.daysBetween("2024-02-28", "2024-03-01"), 2);
  assert.equal(v.daysBetween("2024-03-01", "2024-02-28"), -2);
  assert.equal(v.addDays("2024-02-28", "1"), "2024-02-29");
  assert.throws(() => v.addDays("2024-02-28", "1.5"));
});

test("age calculation rejects future birthdates and handles month/year rollover", () => {
  assert.deepEqual(v.ageOn("2000-01-31", new Date(2024, 1, 29)), { years:24, months:0, days:29 });
  assert.deepEqual(v.ageOn("2000-01-31", new Date(2024, 2, 1)), { years:24, months:1, days:1 });
  assert.throws(() => v.ageOn("2030-01-01", new Date(2026, 0, 1)));
});

test("time zone list is bounded and requires at least one entry", () => {
  assert.deepEqual(v.validateTimeZones("Europe/London, Africa/Nairobi"), ["Europe/London", "Africa/Nairobi"]);
  assert.throws(() => v.validateTimeZones(" , "));
  assert.throws(() => v.validateTimeZones(Array(11).fill("UTC").join(",")));
});
