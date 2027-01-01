import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const plans = await readFile(new URL("../plans.html", import.meta.url), "utf8");
const subscriptions = await readFile(new URL("../subscriptions.js", import.meta.url), "utf8");

test("pricing page clearly identifies preview-only membership selection", () => {
  assert.match(plans, /Individual membership · Preview/);
  assert.match(plans, /plan-preview-selection/);
  assert.match(plans, /no checkout, payment prompt, charge, renewal or plan upgrade/i);
  assert.match(plans, /\$4\s*<small>\/ month<\/small>/);
  assert.match(plans, /\$8\s*<small>\/ month<\/small>/);
});

test("plan preview never starts payment or asks for payment credentials", () => {
  assert.match(subscriptions, /function choosePlan\(plan\)/);
  assert.match(subscriptions, /previewPlan = plan/);
  assert.doesNotMatch(subscriptions, /\/api\/checkout/);
  assert.doesNotMatch(subscriptions, /window\.prompt/);
  assert.doesNotMatch(subscriptions, /Daraja sandbox/);
});

test("preview selection explicitly does not grant paid access", () => {
  assert.match(subscriptions, /does not activate paid access or change your account/);
  assert.match(subscriptions, /actual membership and feature access have not changed/);
});
