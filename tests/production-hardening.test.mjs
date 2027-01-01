import test from "node:test";
import assert from "node:assert/strict";
import worker from "../ai-worker/src/index.js";

const origin = "https://zerashcalculator.store";
const env = { ALLOWED_ORIGINS: origin, GEMINI_API_KEY: "test-key" };
const makeRequest = (body, headers = {}) => new Request("https://worker.example/api/ask", {
  method: "POST",
  headers: { Origin: origin, "content-type": "application/json", ...headers },
  body
});

test("AI Worker rejects non-JSON requests", async () => {
  const res = await worker.fetch(makeRequest("prompt=hello", { "content-type": "text/plain" }), env);
  assert.equal(res.status, 415);
});

test("AI Worker rejects non-object JSON payloads", async () => {
  const res = await worker.fetch(makeRequest("[]"), env);
  assert.equal(res.status, 400);
});

test("AI Worker rejects oversized streamed bodies", async () => {
  const res = await worker.fetch(makeRequest(JSON.stringify({ prompt: "x".repeat(6000) })), env);
  assert.equal(res.status, 413);
});

test("AI Worker enforces configured rate limiter responses", async () => {
  const limited = { ...env, AI_RATE_LIMITER: { limit: async () => ({ success: false }) } };
  const res = await worker.fetch(makeRequest(JSON.stringify({ prompt: "hello" })), limited);
  assert.equal(res.status, 429);
});

test("AI Worker fails closed when configured rate limiter errors", async () => {
  const limited = { ...env, AI_RATE_LIMITER: { limit: async () => { throw new Error("binding unavailable"); } } };
  const res = await worker.fetch(makeRequest(JSON.stringify({ prompt: "hello" })), limited);
  assert.equal(res.status, 503);
});

test("AI Worker rejects origins outside the configured allowlist", async () => {
  const res = await worker.fetch(new Request("https://worker.example/api/ask", {
    method: "POST",
    headers: { Origin: "https://untrusted.example", "content-type": "application/json" },
    body: JSON.stringify({ prompt: "hello" })
  }), env);
  assert.equal(res.status, 403);
});
