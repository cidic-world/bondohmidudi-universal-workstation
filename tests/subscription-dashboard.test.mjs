import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const plans = await readFile(new URL("../plans.html", import.meta.url), "utf8");
const client = await readFile(new URL("../subscriptions.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../payments-worker/src/index.js", import.meta.url), "utf8");
const apiWorker = await readFile(new URL("../api-platform-worker/src/index.js", import.meta.url), "utf8");

test("subscription dashboard exposes account, entitlements, usage and plan comparison", () => {
  for (const id of ["account-identity", "current-plan", "entitlement-list", "usage-used", "usage-limit", "preview-direction"]) {
    assert.match(plans, new RegExp('id="' + id + '"'));
  }
  assert.match(client, /api\("\/api\/account"\)/);
  assert.match(client, /Upgrade preview/);
  assert.match(client, /Downgrade preview/);
});

test("browser previews cannot mutate membership or start checkout", () => {
  assert.match(client, /previewPlan = button\.dataset\.selectPlan/);
  assert.doesNotMatch(client, /\/api\/checkout/);
  assert.doesNotMatch(client, /POST/);
  assert.match(client, /do not alter them/);
});

test("subscription backend returns server-owned entitlements and recorded usage", () => {
  assert.match(worker, /async function getAccountDashboard/);
  assert.match(worker, /await requireUser\(request, env\)/);
  assert.match(worker, /apiRequestsPer30Days/);
  assert.match(worker, /webhookAutomation/);
  assert.match(worker, /FROM api_usage WHERE firebase_uid = \\?/);
  assert.match(worker, /usage,/);
  assert.match(worker, /url\.pathname === "\/api\/account"/);
});

test("API platform enforces paid API key creation and Professional webhooks server-side", () => {
  assert.match(apiWorker, /if\(plan==="free"\)return json\(\{error:"API key creation is included with Plus and Professional/);
  assert.match(apiWorker, /if\(plan!=="professional"\)return json\(\{error:"Webhook automation is included with Professional/);
});
