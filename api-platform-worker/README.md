# Zerash API & Webhook Platform

Separate Cloudflare Worker. It does not modify the calculator engine or remove free workstation tools.

## Enforced plan entitlements

| Plan | Existing calculator modules | API quota (rolling 30 days) | Per-key burst limit | Webhooks |
|---|---|---:|---:|---|
| Free | All available | 100 | 60/minute | Not included |
| Plus | All available | 10,000 | 120/minute | Not included |
| Professional | All available | 50,000 | 300/minute | Included after endpoint verification |

The server reads the subscription record from D1 and applies quotas and webhook creation permissions. Browser-side plan labels are not trusted. All current calculator modules remain free and do not require sign-in. Verified Firebase email is required for developer dashboard actions.

## Deploy and database setup

The GitHub Actions workflow runs the security unit tests, applies the idempotent D1 schema, dry-runs Wrangler and deploys the Worker. Manual setup from this directory:

```sh
npm install
npm test
npx wrangler d1 execute zerash-workstation-payments --remote --file=./schema.sql
npx wrangler deploy
```

Before enabling webhook creation, configure a Cloudflare Worker secret named `WEBHOOK_ENCRYPTION_KEY`. Generate 32 random bytes and base64-encode them locally, for example:

```sh
openssl rand -base64 32
npx wrangler secret put WEBHOOK_ENCRYPTION_KEY
```

Paste the generated value only into the secure Wrangler prompt. Never commit it, put it in browser code, or send it in chat. Changing this key later requires planned secret rotation; old encrypted webhook records cannot be decrypted with a different key.

## API

`POST /api/v1/calculate`

```http
Authorization: Bearer zrk_<64 hex characters>
Content-Type: application/json
```

```json
{"expression":"250 * 1.16"}
```

`GET /api/v1/usage` returns the current rolling 30-day usage and plan limit. Per-key fixed-window request limits are also applied server-side.

## Webhook ownership and signing

Only Professional accounts can create webhook endpoints. A new endpoint stays inactive until its owner proves control: the dashboard displays a one-time verification token; the endpoint must answer a GET request containing the `zerash_challenge` query parameter with that exact token as plain text. The dashboard then calls the owner-scoped verification route. Existing endpoints created before this change have no verification record and must be disabled and recreated.

Webhook signing secrets are encrypted with AES-GCM before being stored in D1. The raw secret is shown once. Deliveries include `x-zerash-event`, `x-zerash-delivery`, `x-zerash-timestamp` and `x-zerash-signature: v1=<hex>`. Verify HMAC-SHA256 over `timestamp + "." + raw_request_body`, reject stale timestamps, and compare signatures in constant time.

## SSRF / DNS safety limitation

Registration and each delivery resolve both A and AAAA records through Cloudflare DNS and reject private, loopback, link-local, reserved, and non-global addresses. Redirects are disabled. This materially reduces SSRF risk, but a DNS lookup followed by a normal hostname fetch does not pin the resolved IP; a sophisticated DNS-rebinding / time-of-check-to-time-of-use attack is still possible. Do not describe this Worker as fully SSRF-proof or production-certified until webhook egress is routed through a dedicated proxy that pins and revalidates the destination IP at connection time, and an independent security review has passed.

## Legacy records and readiness

Legacy webhook records are not automatically delivered after the new verification requirement because they lack verification metadata and their secrets may be plaintext. Disable and recreate them after configuring the encryption key. The API Worker still requires independent security testing, abuse monitoring, and operational alerting before production certification. Billing and real-money activation remain separate from this Worker.
