# Zerash Calculator AI Worker

Secure server-side AI proxy for Earl's Universal Workstation.

## Configuration

1. Install Wrangler: `npm install --save-dev wrangler`
2. Log in: `npx wrangler login`
3. Add the Gemini key as a Worker secret (never put it in frontend files):
   `npx wrangler secret put GEMINI_API_KEY`
4. Deploy:
   `npx wrangler deploy`
5. In Cloudflare Workers & Pages → zerash-calculator-ai → Settings → Variables, set `ALLOWED_ORIGINS` to the exact origins of the live calculator, comma-separated with no trailing slashes. The production domain is `https://zerashcalculator.store`; retain `https://cidic-world.github.io` only if that hosted origin is still used. For local testing, add `http://localhost:5500` and/or `http://127.0.0.1:5500` temporarily.
6. Copy the Worker URL and set it as `window.ZERASH_AI_ENDPOINT` in the calculator's `ai-assistant.js` file, followed by a site redeploy.

## Endpoints

- `GET /health` — health check
- `POST /api/ask` — JSON body: `{"prompt":"..." }`

The provider key is read only from the Worker secret `GEMINI_API_KEY`. The Worker restricts browser origins, request size, prompt length, methods, and response caching. CORS is not an authentication mechanism; enable Cloudflare rate limiting before making the endpoint widely public.
