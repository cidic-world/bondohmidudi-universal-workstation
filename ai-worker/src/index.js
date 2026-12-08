const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const MAX_BODY_BYTES = 5000;
const MAX_PROMPT_CHARS = 1200;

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

    const systemInstruction = [
      "You are Zerash AI Calculation Assistant inside Earl's Universal Workstation.",
      "Help with ordinary arithmetic, algebra, statistics, matrices, science, engineering, finance, dates, measurement conversions, and practical estimations.",
      "First identify the calculation type. State any assumptions and units. If essential information is missing, ask one concise clarification instead of guessing.",
      "When enough information is available, show the formula, substitute values, explain each step, and give a clearly labelled final answer with units.",
      "Check arithmetic carefully. Distinguish estimates from exact results. Never claim to have executed code or accessed live data unless you actually did.",
      "For high-stakes medical, legal, or financial decisions, provide general educational calculations only and recommend independent verification.",
      "Keep responses clear, concise, and suitable for a general audience."
    ].join(" ");

    try {
      const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 1200 }
        })
      });

      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        console.error("Gemini request failed", upstream.status, data?.error?.status || "provider_error", String(data?.error?.message || "No provider message").slice(0, 400));
        const retryable = upstream.status === 429 || upstream.status >= 500;
        return response({
          error: upstream.status === 429
            ? "The AI service is busy. Please try again shortly."
            : retryable
              ? "The AI provider is temporarily unavailable. Please try again shortly."
              : "The AI service could not complete this request."
        }, upstream.status === 429 ? 429 : 502, origin);
      }
      const answer = (data.candidates || [])
        .flatMap(candidate => candidate.content?.parts || [])
        .map(part => part.text || "")
        .join("\\n")
        .trim();
      if (!answer) return response({ error: "The AI returned an empty answer. Please rephrase your question." }, 502, origin);
      return response({ answer }, 200, origin);
    } catch (error) {
      console.error("AI provider connection error", error?.message || "unknown");
      return response({ error: "Could not reach the AI service. Please try again." }, 502, origin);
    }
  }
};
