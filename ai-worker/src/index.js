import { solveDeterministic } from "./calculations.mjs";
import { solveWorkstation } from "./workstation-engines.mjs";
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

async function requestGemini(model, contents, systemInstruction, apiKey, useSearch) {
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
          contents,
          ...(useSearch ? { tools: [{ google_search: {} }] } : {}),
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

    const candidate = (data.candidates || [])[0];
    const answer = (candidate?.content?.parts || [])
      .map(part => part.text || "")
      .join("\n")
      .trim();

    if (!answer) {
      return { ok: false, status: 502, providerStatus: "empty_response", message: "Gemini returned no text" };
    }
    const grounding = candidate?.groundingMetadata || {};
    const sources = (grounding.groundingChunks || []).map(chunk => chunk.web).filter(web => web?.uri && web?.title).slice(0, 8).map(web => ({ title: String(web.title).slice(0, 200), url: web.uri }));
    const queries = (grounding.webSearchQueries || []).filter(x => typeof x === "string").slice(0, 5);
    return { ok: true, answer, sources, queries, grounded: sources.length > 0 };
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
    if (!/^application\\/json(?:;|$)/i.test(request.headers.get("content-type") || "")) {
      return response({ error: "Content-Type must be application/json." }, 415, origin);
    }
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return response({ error: "Request is too large." }, 413, origin);
    }

    if (env.AI_RATE_LIMITER) {
      const clientKey = request.headers.get("cf-connecting-ip") || "unknown-client";
      try {
        const { success } = await env.AI_RATE_LIMITER.limit({ key: `zerash-ai:${clientKey}` });
        if (!success) return response({ error: "AI request limit reached. Please wait before trying again." }, 429, origin);
      } catch (error) {
        console.error("AI rate limiter unavailable:", String(error?.message || error));
        return response({ error: "AI request protection is temporarily unavailable. Please try again later." }, 503, origin);
      }
    }

    let rawBody = "";
    try {
      const reader = request.body?.getReader();
      if (!reader) return response({ error: "Request body is required." }, 400, origin);
      const decoder = new TextDecoder();
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BODY_BYTES) {
          await reader.cancel();
          return response({ error: "Request is too large." }, 413, origin);
        }
        rawBody += decoder.decode(value, { stream: true });
      }
      rawBody += decoder.decode();
    } catch {
      return response({ error: "Could not read request body." }, 400, origin);
    }

    let body;
    try { body = JSON.parse(rawBody); } catch { return response({ error: "Send a valid JSON request." }, 400, origin); }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return response({ error: "JSON body must be an object." }, 400, origin);
    }
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return response({ error: "Please enter a calculation question." }, 400, origin);
    if (prompt.length > MAX_PROMPT_CHARS) return response({ error: "Question is too long. Keep it under 1,200 characters." }, 413, origin);

    const history = Array.isArray(body.history) ? body.history.slice(-8).filter(item =>
      item && ["user","assistant"].includes(item.role) && typeof item.content === "string" && item.content.trim()
    ).map(item => ({ role: item.role === "assistant" ? "model" : "user", parts: [{ text: item.content.trim().slice(0, 1200) }] })) : [];

    let workstation;
    try { workstation = solveWorkstation(prompt); }
    catch (error) { return response({ error: error.message || "The requested calculation has invalid inputs.", calculationVerified: false }, 422, origin); }
    if (workstation?.answer) {
      return response({
        answer: workstation.answer,
        modelUsed: "zerash-workstation-engine-adapter",
        calculationVerified: true,
        calculationType: workstation.type,
        engine: workstation.engine
      }, 200, origin);
    }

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

    const needsCurrentSources = /\b(current|currently|today|tonight|latest|recent|right now|this week|this month|news|price|exchange rate|weather|population|president|prime minister|law|regulation|version|release|2026|2027)\b/i.test(prompt);
    const searchEnabled = env.ENABLE_GOOGLE_SEARCH === "true";
    if (needsCurrentSources && !searchEnabled) {
      return response({ error: "This question needs current sources. Live web grounding is not enabled on the AI Worker yet, so I cannot verify a current answer. Please enable Google Search grounding in the Worker configuration first." }, 503, origin);
    }

    const systemInstruction = [
      "You are Zerash AI Calculation Assistant inside Earl's Universal Workstation.",
      "Help with ordinary arithmetic, algebra, statistics, matrices, science, engineering, finance, dates, measurement conversions, and practical estimations.",
      "First identify the calculation type. State any assumptions and units. If essential information is missing, ask one concise clarification instead of guessing.",
      "When enough information is available, show the formula, substitute values, explain each step, and give a clearly labelled final answer with units.",
      "For numerical questions not handled by a workstation calculation engine, show transparent working and state assumptions. Do not claim independent verification for an AI-generated calculation. If a result depends on missing data, an unstated rate, a current value, or an unclear unit, ask for clarification rather than inventing it.",
      "Use the supplied conversation history to resolve follow-up references such as 'that', 'why', and 'change the rate'. Do not invent missing earlier values; ask a concise clarification if the context is insufficient.",
      "When Google Search grounding is available, cite the grounded sources for factual claims that depend on current information. Never invent source titles, URLs, dates, or citations. If no grounded source is returned, say the information could not be verified.",
      "Never claim to have executed code or accessed live data unless you actually did.",
      "For high-stakes medical, legal, or financial decisions, provide general educational calculations only and recommend independent verification.",
      "Keep responses clear, concise, and suitable for a general audience."
    ].join(" ");

    let lastFailure = null;
    for (let index = 0; index < MODEL_CHAIN.length; index++) {
      const model = MODEL_CHAIN[index];
      const contents = [...history, { role: "user", parts: [{ text: prompt }] }];
      const result = await requestGemini(model, contents, systemInstruction, env.GEMINI_API_KEY, needsCurrentSources && searchEnabled);

      if (result.ok) {
        if (index > 0) console.log("Gemini fallback succeeded", model);
        if (needsCurrentSources && !result.grounded) {
          return response({ error: "The search service did not return verifiable source references. I cannot provide an unsourced current answer." }, 502, origin);
        }
        return response({ answer: result.answer, modelUsed: model, sources: result.sources, searchQueries: result.queries, grounded: result.grounded }, 200, origin);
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
