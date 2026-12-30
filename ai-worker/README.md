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


## Workstation engine integration

The AI Worker imports and calls the exact shared workstation engine files used by the browser. The AI integration parser maps natural-language requests with explicit values into those existing functions; it does not maintain a second copy of the formulas:

- `ZerashMathCore.statistics`
- `ZerashMatrixAnalysis.det2`, `det3`, and `multiply2`
- `ZerashFinancialAnalysis`: compound interest, loan payment, amortization, inflation adjustment, ROI, CAGR, break-even and illustrative two-band tax
- `ZerashEngineeringAnalysis`: Ohm's law, electrical power, three-phase power, voltage divider, battery life, LED resistor, RC time constant, roof pitch, right-triangle, rectangular volume, trapezoid, circle segment, Heron triangle area, rebar estimate and simple beam moment

The Worker imports `math-core.js`, `matrix-analysis.js`, `financial-analysis.js`, and `engineering-analysis.js` as shared modules and calls their actual exported global engine objects. The output is labelled with the exact engine method used. Independent reference tests protect the numerical results. Unsupported wording is left to the language model and is not labelled as a verified calculation.

Examples of supported explicit prompts:

- `statistics 1,2,2,3`
- `determinant 3x3 [1,2,3,0,1,4,5,6,0]`
- `multiply [1,2,3,4] by [5,6,7,8]`
- `compound interest P=1000, rate=0.1, n=1, years=1`
- `roof rise=3, run=4`
- `three phase power voltage=400, current=10, pf=0.8`

## Conversation context and current sources

The browser sends up to four previous question/answer pairs to support follow-up questions. The Worker limits and sanitizes this history before sending it to Gemini.

Current-information requests require actual Google Search grounding metadata and at least one source URL. The Worker will refuse an unsourced current answer. Grounding is opt-in and disabled by default with `ENABLE_GOOGLE_SEARCH=false`. Enabling Gemini Google Search grounding through the API may require a billed Gemini project and can incur search-grounding charges. An appropriately authorised adult account holder must review provider billing, terms and account settings before enabling it. Never place API keys in the repository or browser code.

## Regression tests

Run locally from the repository root:

```sh
node --test tests/ai-calculations.test.mjs tests/ai-workstation-engines.test.mjs tests/ai-worker.test.mjs
```

The tests cover independent reference values, invalid inputs, conversation history forwarding, and acceptance/rejection of grounded current answers.
