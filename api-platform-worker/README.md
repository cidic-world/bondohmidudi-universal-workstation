# Zerash API & Webhook Platform

This is a separate Cloudflare Worker. It does not modify the calculator engine or the existing payments Worker.

## Features
- Firebase-verified developer dashboard.
- API key creation (shown once), hashed storage and revocation.
- REST calculation endpoint and usage endpoint.
- Monthly request quotas based on the existing verified subscription record: Free 100, Plus 10,000, Professional 50,000.
- Webhook endpoint registration for `calculation.completed` and `api.quota.warning`.
- HMAC-SHA256 signed webhook deliveries, delivery logs and scheduled retries.

## Setup
This Worker shares the existing D1 database using its own tables. From this directory:

```powershell
npm install
npx wrangler d1 execute zerash-workstation-payments --remote --file=./schema.sql
npx wrangler deploy
```

The schema uses `CREATE TABLE IF NOT EXISTS`, so it adds only API-platform tables and leaves payment tables untouched. Run the schema command only once (or safely again if needed). The configured D1 ID is the existing Zerash Workstation database.

After deployment, set the resulting Worker URL in the root `api-platform-config.js` file and commit it. The GitHub Pages dashboard then connects to this Worker.

## Dashboard
Open `/api-platform.html`, sign in with a verified Zerash account, create/revoke keys, register/disable webhooks and view the monthly API quota. The dashboard links to `api-platform-guide.csv`, a spreadsheet-friendly guide for API key handling and webhook setup. Full API keys and webhook signing secrets are shown only once; copy and store them securely when generated.

## API
`POST /api/v1/calculate`

```http
Authorization: Bearer zrk_<64 hex characters>
Content-Type: application/json
```

```json
{"expression":"250 * 1.16"}
```

Supported arithmetic includes +, -, *, /, ^, parentheses, constants `pi` and `e`, and single-argument functions: sin, cos, tan, sqrt, abs, log, log10, exp, floor, ceil and round.

`GET /api/v1/usage` returns the current rolling 30-day usage and limit.

## Webhook verification
Each delivery includes:
- `x-zerash-event`
- `x-zerash-delivery`
- `x-zerash-timestamp`
- `x-zerash-signature: v1=<hex>`

Verify HMAC-SHA256 over `timestamp + "." + raw_request_body` using the endpoint secret. Reject stale timestamps and compare signatures in constant time. Respond with any 2xx status. Failed deliveries retry on the five-minute Cron schedule with exponential backoff, up to eight attempts.

## Security and readiness status
This is an initial API sandbox MVP, not a production security certification. Dashboard create-key and register-webhook requests are now JSON-only and size-limited; unknown subscription plan labels safely fall back to the Free quota; webhook URLs reject credentials, non-HTTPS schemes, nonstandard ports, common local/reserved hostnames and IP-literal destinations. These checks are useful input hardening, but they do not fully prevent DNS rebinding or a public hostname resolving to a private network. Before production use, add DNS-aware egress protection, endpoint ownership verification, per-key burst rate limiting, delivery inspection/replay controls, stronger secret-at-rest protection, broader request validation, abuse monitoring, and independent security testing. Never expose API keys or webhook secrets in logs. Paid access is determined from the existing subscription table; billing/real-money activation is not implemented by this Worker.
