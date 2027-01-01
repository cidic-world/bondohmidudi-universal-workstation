import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const plans = await readFile(new URL("../plans.html", import.meta.url), "utf8");
const subscriptions = await readFile(new URL("../subscriptions.js", import.meta.url), "utf8");

test("pricing page clearly identifies preview-only membership selection", () => {
  assert.match(plans, /Individual membership · Preview/);
  assert.match(plans, /Account subscription dashboard/);
  assert.match(plans, /plan-preview-selection/);
  assert.match(plans, /no checkout, payment prompt, charge, renewal or plan upgrade/i);
  assert.match(plans, /\$4\s*<small>\/ month<\/small>/);
  assert.match(plans, /\$8\s*<small>\/ month<\/small>/);
});

test("browser dashboard reads verified account data and never starts checkout", () => {
  assert.match(subscriptions, /api\("\/api\/account"\)/);
  assert.match(subscriptions, /getIdToken\(currentUser, true\)/);
  assert.doesNotMatch(subscriptions, /\/api\/checkout/);
  assert.doesNotMatch(subscriptions, /method:\s*["']POST["']/);
});

test("plan preview is comparison-only and cannot grant membership", () => {
  assert.match(subscriptions, /previewPlan = button\.dataset\.selectPlan/);
  assert.match(subscriptions, /This is comparison only/);
  assert.match(subscriptions, /membership and entitlements remain unchanged/);
});
