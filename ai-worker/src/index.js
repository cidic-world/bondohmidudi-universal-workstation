import { solveDeterministic } from "./calculations.mjs";
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const MAX_BODY_BYTES = 5000;
const MAX_PROMPT_CHARS = 1200;
const MODEL_CHAIN = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];

function allowedOrigin(origin, env) {
  const configured = (env.ALLOWED_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  return !!origin && configured.includes(origin);
}

function response(body, status, origin) {
  const headers = new Headers(JSON_HEADERS);
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  }
  headers.set("x-content-type-options", "nosniff");
  return new Response(JSON.stringify(body), { status, headers });
}

function isTemporaryFailure(status) {
  return status === 408 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function requestGemini(model, prompt, systemInstruction, apiKey) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort("Gemini request timed out"), 25000);
  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1200 }
        }),
        signal: controller.signal
      }
    );

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status,
        providerStatus: data?.error?.status || "provider_error",
        message: String(data?.error?.message || "No provider message").slice(0, 300)
      };
    }

    const answer = (data.candidates || [])
      .flatMap(candidate => candidate.content?.parts || [])
      .map(part => part.text || "")
      .join("\n")
      .trim();

    if (!answer) {
      return { ok: false, status: 502, providerStatus: "empty_response", message: "Gemini returned no text" };
    }
    return { ok: true, answer };
  } catch (error) {
    const timedOut = error?.name === "AbortError" || String(error?.message || "").toLowerCase().includes("timed out");
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      providerStatus: timedOut ? "timeout" : "connection_error",
      message: String(error?.message || "Provider connection failed").slice(0, 200)
    };
  } finally {
    clearTimeout(timeout);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const originAllowed = allowedOrigin(origin, env);

    if (request.method === "OPTIONS") {
      if (!originAllowed) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-methods": "POST, GET, OPTIONS",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400",
          "vary": "Origin"
        }
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return response({ status: "online", service: "Zerash Calculator AI" }, 200, originAllowed ? origin : "");
    }

    if (url.pathname !== "/api/ask") return response({ error: "Not found" }, 404, originAllowed ? origin : "");
    if (request.method !== "POST") return response({ error: "Method not allowed" }, 405, originAllowed ? origin : "");
    if (!originAllowed) return response({ error: "Origin not allowed. Configure ALLOWED_ORIGINS for your calculator website." }, 403, "");

    if (!env.GEMINI_API_KEY) return response({ error: "AI service is not configured on the server." }, 503, origin);
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_BODY_BYTES) return response({ error: "Request is too large." }, 413, origin);

    let body;
    try { body = await request.json(); } catch { return response({ error: "Send a valid JSON request." }, 400, origin); }
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return response({ error: "Please enter a calculation question." }, 400, origin);
    if (prompt.length > MAX_PROMPT_CHARS) return response({ error: "Question is too long. Keep it under 1,200 characters." }, 413, origin);

    const deterministic = solveDeterministic(prompt);
    if (deterministic?.type === "calculation_error") {
      return response({ error: deterministic.error, calculationVerified: false }, 422, origin);
    }
    if (deterministic?.answer) {
      return response({
        answer: deterministic.answer,
        modelUsed: "zerash-deterministic-engine",
        calculationVerified: true,
        calculationType: deterministic.type
      }, 200, origin);
    }

    const systemInstruction = [
      "You are Zerash AI Calculation Assistant inside Earl's Universal Workstation.",
      "Help with ordinary arithmetic, algebra, statistics, matrices, science, engineering, finance, dates, measurement conversions, and practical estimations.",
      "First identify the calculation type. State any assumptions and units. If essential information is missing, ask one concise clarification instead of guessing.",
      "When enough information is available, show the formula, substitute values, explain each step, and give a clearly labelled final answer with units.",
      "For numerical questions not handled by the deterministic calculation engine, show transparent working and state assumptions. Do not claim independent verification for an AI-generated calculation. If a result depends on missing data, an unstated rate, a current value, or an unclear unit, ask for clarification rather than inventing it.",
      "Never claim to have executed code or accessed live data unless you actually did.",
      "For high-stakes medical, legal, or financial decisions, provide general educational calculations only and recommend independent verification.",
      "Keep responses clear, concise, and suitable for a general audience."
    ].join(" ");

    let lastFailure = null;
    for (let index = 0; index < MODEL_CHAIN.length; index++) {
      const model = MODEL_CHAIN[index];
      const result = await requestGemini(model, prompt, systemInstruction, env.GEMINI_API_KEY);

      if (result.ok) {
        if (index > 0) console.log("Gemini fallback succeeded", model);
        return response({ answer: result.answer, modelUsed: model }, 200, origin);
      }

      lastFailure = result;
      console.error("Gemini model failed", model, result.status, result.providerStatus, result.message);

      const hasFallback = index < MODEL_CHAIN.length - 1;
      if (!hasFallback || !isTemporaryFailure(result.status)) break;
      console.warn("Trying configured Gemini fallback model", MODEL_CHAIN[index + 1]);
    }

    const temporary = lastFailure && isTemporaryFailure(lastFailure.status);
    return response({
      error: temporary
        ? "The AI service is temporarily busy. Please try again shortly."
        : "The AI service could not complete this request."
    }, temporary ? 503 : 502, origin);
  }
};
