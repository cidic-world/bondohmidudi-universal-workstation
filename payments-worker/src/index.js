import { createRemoteJWKSet, jwtVerify } from "jose";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff"
};

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

function json(body, status = 200, origin = "") {
  const headers = new Headers(JSON_HEADERS);
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function originAllowed(origin, env) {
  return !!origin && (env.ALLOWED_ORIGINS || "")
    .split(",").map(value => value.trim()).filter(Boolean).includes(origin);
}

function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  if (!originAllowed(origin, env)) return null;
  return new Headers({
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-max-age": "86400",
    "vary": "Origin"
  });
}

async function requireUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("AUTH_REQUIRED");

  const { payload } = await jwtVerify(match[1], FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
    audience: env.FIREBASE_PROJECT_ID,
    algorithms: ["RS256"]
  });

  if (!payload.sub || payload.email_verified !== true) throw new Error("EMAIL_NOT_VERIFIED");
  return { uid: payload.sub, email: payload.email || "" };
}

function nairobiTimestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date()).reduce((out, part) => {
    if (part.type !== "literal") out[part.type] = part.value;
    return out;
  }, {});
  return parts.year + parts.month + parts.day + parts.hour + parts.minute + parts.second;
}

function base64(value) {
  return btoa(value);
}

async function darajaToken(env) {
  if (!env.DARAJA_CONSUMER_KEY || !env.DARAJA_CONSUMER_SECRET) {
    throw new Error("DARAJA_NOT_CONFIGURED");
  }
  const credentials = base64(env.DARAJA_CONSUMER_KEY + ":" + env.DARAJA_CONSUMER_SECRET);
  const response = await fetch("https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials", {
    headers: { Authorization: "Basic " + credentials }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("DARAJA_AUTH_FAILED");
  return data.access_token;
}

async function queryDarajaStatus(env, attempt) {
  if (!env.DARAJA_SHORTCODE || !env.DARAJA_PASSKEY) {
    throw new Error("DARAJA_QUERY_NOT_CONFIGURED");
  }

  const token = await darajaToken(env);
  const timestamp = nairobiTimestamp();
  const password = base64(String(env.DARAJA_SHORTCODE) + String(env.DARAJA_PASSKEY) + timestamp);
  const response = await fetch("https://sandbox.safaricom.co.ke/mpesa/stkpushquery/v1/query", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      BusinessShortCode: String(env.DARAJA_SHORTCODE),
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: attempt.checkout_request_id
    })
  });

  const data = await response.json().catch(() => ({}));
  const resultCode = Number(data.ResultCode);
  if (
    !response.ok ||
    String(data.ResponseCode) !== "0" ||
    data.CheckoutRequestID !== attempt.checkout_request_id ||
    data.MerchantRequestID !== attempt.merchant_request_id ||
    !Number.isInteger(resultCode)
  ) {
    throw new Error("DARAJA_STATUS_NOT_CONFIRMED");
  }

  return { resultCode, description: String(data.ResultDesc || "").slice(0, 250) };
}

function normalizePhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(digits)) return "254" + digits.slice(1);
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  return "";
}

async function startCheckout(request, env, user) {
  if (!env.DB) return json({ error: "Payment database is not connected yet." }, 503, request.headers.get("Origin"));
  if (!env.DARAJA_SHORTCODE || !env.DARAJA_PASSKEY || !env.CALLBACK_TOKEN || !env.PUBLIC_WORKER_URL) {
    return json({ error: "Sandbox payment settings are incomplete on the server." }, 503, request.headers.get("Origin"));
  }

  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "Send checkout details as JSON." }, 415, request.headers.get("Origin"));
  }
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > 2048) {
    return json({ error: "Checkout request is too large." }, 413, request.headers.get("Origin"));
  }
  let body = null;
  try { body = JSON.parse(rawBody); } catch {}
  if (!body || typeof body !== "object" || !["plus", "professional"].includes(body.plan)) {
    return json({ error: "Choose a valid paid plan." }, 400, request.headers.get("Origin"));
  }

  const phone = normalizePhone(body.phoneNumber);
  if (!phone) return json({ error: "Enter a valid Kenyan M-Pesa phone number." }, 400, request.headers.get("Origin"));

  const amountKey = body.plan === "plus" ? "PLUS_AMOUNT_KES" : "PROFESSIONAL_AMOUNT_KES";
  const amount = Number(env[amountKey]);
  if (!Number.isSafeInteger(amount) || amount < 1) {
    return json({ error: "The KES sandbox amount for this plan has not been configured." }, 503, request.headers.get("Origin"));
  }

  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const inserted = await env.DB.prepare(
    `INSERT INTO payment_attempts
       (id, firebase_uid, plan, phone_number, amount_kes, status, created_at, updated_at)
     SELECT ?, ?, ?, ?, ?, 'initiating', ?, ?
     WHERE (
       SELECT COUNT(*) FROM payment_attempts
       WHERE firebase_uid = ?
         AND created_at >= ?
     ) < 3`
  ).bind(id, user.uid, body.plan, phone, amount, now, now, user.uid, now - 600).run();

  if (!inserted.meta || inserted.meta.changes !== 1) {
    return json({
      error: "Too many pending checkout attempts. Wait a few minutes before trying again."
    }, 429, request.headers.get("Origin"));
  }

  try {
    const token = await darajaToken(env);
    const timestamp = nairobiTimestamp();
    const password = base64(String(env.DARAJA_SHORTCODE) + String(env.DARAJA_PASSKEY) + timestamp);
    const callbackUrl = env.PUBLIC_WORKER_URL.replace(/\/$/, "") + "/api/mpesa/callback/" + env.CALLBACK_TOKEN;

    const stkResponse = await fetch("https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        BusinessShortCode: String(env.DARAJA_SHORTCODE),
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: amount,
        PartyA: phone,
        PartyB: String(env.DARAJA_SHORTCODE),
        PhoneNumber: phone,
        CallBackURL: callbackUrl,
        AccountReference: "ZERASH-" + id.slice(0, 12),
        TransactionDesc: "Zerash " + body.plan + " sandbox test"
      })
    });

    const result = await stkResponse.json().catch(() => ({}));
    if (!stkResponse.ok || !result.CheckoutRequestID || !result.MerchantRequestID) {
      await env.DB.prepare(
        "UPDATE payment_attempts SET status = 'failed', result_description = ?, updated_at = ? WHERE id = ?"
      ).bind(String(result.errorMessage || result.ResponseDescription || "Daraja rejected the sandbox request").slice(0, 250), Math.floor(Date.now() / 1000), id).run();
      return json({ error: "Safaricom could not start the sandbox prompt. Check the sandbox settings and try again." }, 502, request.headers.get("Origin"));
    }

    await env.DB.prepare(
      "UPDATE payment_attempts SET status = 'awaiting_confirmation', merchant_request_id = ?, checkout_request_id = ?, updated_at = ? WHERE id = ?"
    ).bind(result.MerchantRequestID, result.CheckoutRequestID, Math.floor(Date.now() / 1000), id).run();

    return json({
      status: "awaiting_confirmation",
      message: "Sandbox payment prompt requested. Complete the test flow in the Daraja sandbox environment.",
      checkoutId: id
    }, 202, request.headers.get("Origin"));
  } catch (error) {
    console.error("Sandbox checkout error:", error.message);
    await env.DB.prepare(
      "UPDATE payment_attempts SET status = 'failed', result_description = ?, updated_at = ? WHERE id = ?"
    ).bind(error.message.slice(0, 250), Math.floor(Date.now() / 1000), id).run();
    return json({ error: "The sandbox checkout could not be started. Check the Worker configuration." }, 502, request.headers.get("Origin"));
  }
}

async function handleCallback(request, env, token) {
  if (!env.CALLBACK_TOKEN || token !== env.CALLBACK_TOKEN) return json({ error: "Not found." }, 404);
  if (!env.DB) return json({ error: "Database unavailable." }, 503);

  if (!(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "Invalid callback content type." }, 415);
  }
  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).byteLength > 16384) {
    return json({ error: "Callback payload is too large." }, 413);
  }
  let body = null;
  try { body = JSON.parse(rawBody); } catch {}
  const callback = body?.Body?.stkCallback;
  if (!callback?.CheckoutRequestID || !callback?.MerchantRequestID) {
    return json({ error: "Invalid callback payload." }, 400);
  }

  const attempt = await env.DB.prepare(
    "SELECT * FROM payment_attempts WHERE checkout_request_id = ? AND merchant_request_id = ? LIMIT 1"
  ).bind(callback.CheckoutRequestID, callback.MerchantRequestID).first();

  if (!attempt) return json({ error: "Payment attempt not found." }, 404);
  if (attempt.status === "failed") return json({ received: true, duplicate: true });
  if (attempt.status !== "awaiting_confirmation" && attempt.status !== "paid") {
    return json({ error: "Payment attempt is not ready for callback processing." }, 409);
  }

  // A secret callback URL is only an additional barrier. Confirm the final
  // transaction state independently with Daraja before changing payment state.
  let providerStatus;
  try {
    providerStatus = await queryDarajaStatus(env, attempt);
  } catch (error) {
    console.error("Daraja callback verification unavailable:", error.message);
    return json({ error: "Payment status could not yet be verified with Daraja." }, 503);
  }

  const callbackResultCode = Number(callback.ResultCode);
  if (!Number.isInteger(callbackResultCode) || callbackResultCode !== providerStatus.resultCode) {
    console.error("Callback/provider result mismatch for payment attempt", attempt.id);
    return json({ error: "Callback result did not match Daraja's transaction status." }, 409);
  }

  const now = Math.floor(Date.now() / 1000);
  if (providerStatus.resultCode !== 0) {
    if (attempt.status === "paid") return json({ received: true, duplicate: true });
    await env.DB.prepare(
      "UPDATE payment_attempts SET status = 'failed', result_code = ?, result_description = ?, updated_at = ? WHERE id = ? AND status = 'awaiting_confirmation'"
    ).bind(providerStatus.resultCode, providerStatus.description, now, attempt.id).run();
    return json({ received: true, status: "failed" });
  }

  const items = callback.CallbackMetadata?.Item || [];
  const getItem = name => items.find(item => item.Name === name)?.Value;
  const paidAmount = Number(getItem("Amount"));
  const paidPhone = normalizePhone(getItem("PhoneNumber"));
  const receipt = String(getItem("MpesaReceiptNumber") || "").trim();

  if (paidAmount !== attempt.amount_kes || paidPhone !== attempt.phone_number || !receipt) {
    console.error("Callback details mismatch for payment attempt", attempt.id);
    return json({ error: "Callback details did not match the pending payment." }, 409);
  }

  // D1 batch is atomic. The entitlement write is conditional on the payment
  // row being paid, and older callbacks cannot overwrite a newer subscription.
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE payment_attempts SET status = 'paid', result_code = 0, result_description = ?, mpesa_receipt_number = ?, paid_at = ?, updated_at = ? WHERE id = ? AND status = 'awaiting_confirmation'"
    ).bind(providerStatus.description, receipt, now, now, attempt.id),
    env.DB.prepare(
      `INSERT INTO subscriptions
         (firebase_uid, plan, status, current_period_start, current_period_end, last_payment_id, mpesa_receipt_number, updated_at)
       SELECT ?, ?, 'active', ?, ?, ?, ?, ?
       WHERE EXISTS (
         SELECT 1 FROM payment_attempts WHERE id = ? AND status = 'paid'
       )
       ON CONFLICT(firebase_uid) DO UPDATE SET
         plan = excluded.plan,
         status = 'active',
         current_period_start = MAX(COALESCE(subscriptions.current_period_end, 0), excluded.current_period_start),
         current_period_end = MAX(COALESCE(subscriptions.current_period_end, 0), excluded.current_period_start) + 2592000,
         last_payment_id = excluded.last_payment_id,
         mpesa_receipt_number = excluded.mpesa_receipt_number,
         updated_at = excluded.updated_at
       WHERE subscriptions.last_payment_id IS NOT excluded.last_payment_id
         AND excluded.current_period_start >= COALESCE(
           (SELECT created_at FROM payment_attempts WHERE id = subscriptions.last_payment_id),
           0
         )`
    ).bind(attempt.firebase_uid, attempt.plan, attempt.created_at, attempt.created_at + 2592000, attempt.id, receipt, now, attempt.id)
  ]);

  const confirmed = await env.DB.prepare(
    "SELECT status FROM payment_attempts WHERE id = ?"
  ).bind(attempt.id).first();

  if (!confirmed || confirmed.status !== "paid") {
    return json({ error: "Payment confirmation could not be committed." }, 503);
  }

  return json({ received: true, status: "paid" });
}
async function getAccountDashboard(request, env, user) {
  if (!env.DB) return json({ error: "Subscription database is not connected yet." }, 503, request.headers.get("Origin"));
  const row = await env.DB.prepare(
    "SELECT plan, status, current_period_start, current_period_end FROM subscriptions WHERE firebase_uid = ? LIMIT 1"
  ).bind(user.uid).first();
  const now = Math.floor(Date.now() / 1000);
  const active = !!row && row.status === "active" && Number(row.current_period_end) > now;
  const plan = active && ["plus", "professional"].includes(row.plan) ? row.plan : "free";
  const catalog = {
    free: { name: "Free", price: "$0 / forever", apiRequestsPer30Days: 100, requestsPerMinute: 60, developerDashboard: false, apiKeyManagement: false, webhookAutomation: false },
    plus: { name: "Plus", price: "$4 / month", apiRequestsPer30Days: 10000, requestsPerMinute: 120, developerDashboard: true, apiKeyManagement: true, webhookAutomation: false },
    professional: { name: "Professional", price: "$8 / month", apiRequestsPer30Days: 50000, requestsPerMinute: 300, developerDashboard: true, apiKeyManagement: true, webhookAutomation: true }
  };
  const selected = catalog[plan];
  let usage = { metered: false, requestsUsed: null, allowance: selected.apiRequestsPer30Days, window: "rolling 30 days", reason: "API request metering is not available from the shared database." };
  try {
    const usageRow = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM api_usage WHERE firebase_uid = ? AND created_at >= ?"
    ).bind(user.uid, now - 30 * 86400).first();
    usage = {
      metered: true,
      requestsUsed: Number(usageRow?.total || 0),
      allowance: selected.apiRequestsPer30Days,
      window: "rolling 30 days",
      reason: "Usage is counted from the API platform's server-written request records."
    };
  } catch (error) {
    console.error("API usage meter unavailable:", error.message);
  }
  return json({
    account: { email: user.email, emailVerified: true },
    membership: {
      plan,
      status: active ? "active" : "inactive",
      currentPeriodStart: active ? row.current_period_start : null,
      currentPeriodEnd: active ? row.current_period_end : null
    },
    entitlements: {
      calculatorAccess: true,
      apiRequestsPer30Days: selected.apiRequestsPer30Days,
      requestsPerMinute: selected.requestsPerMinute,
      developerDashboard: selected.developerDashboard,
      apiKeyManagement: selected.apiKeyManagement,
      webhookAutomation: selected.webhookAutomation
    },
    usage,
    catalog,
    serverTime: now
  }, 200, request.headers.get("Origin"));
}

async function getSubscription(request, env, user) {
  if (!env.DB) return json({ error: "Subscription database is not connected yet." }, 503, request.headers.get("Origin"));
  const row = await env.DB.prepare(
    "SELECT plan, status, current_period_start, current_period_end FROM subscriptions WHERE firebase_uid = ? LIMIT 1"
  ).bind(user.uid).first();

  if (!row || row.status !== "active" || Number(row.current_period_end) <= Math.floor(Date.now() / 1000)) {
    return json({ plan: "free", status: "inactive" }, 200, request.headers.get("Origin"));
  }
  return json({
    plan: row.plan,
    status: row.status,
    currentPeriodEnd: row.current_period_end
  }, 200, request.headers.get("Origin"));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (url.pathname.startsWith("/api/mpesa/callback/") && request.method === "POST") {
      const token = url.pathname.slice("/api/mpesa/callback/".length);
      return handleCallback(request, env, token);
    }

    const corsHeaders = cors(request, env);
    if (request.method === "OPTIONS") {
      return corsHeaders ? new Response(null, { status: 204, headers: corsHeaders }) : json({ error: "Origin not allowed." }, 403);
    }
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ status: "online", service: "Zerash Workstation Payments", mode: "sandbox" }, 200, originAllowed(origin, env) ? origin : "");
    }
    if (!corsHeaders) return json({ error: "Origin not allowed." }, 403);
    if (url.pathname !== "/api/checkout" && url.pathname !== "/api/subscription" && url.pathname !== "/api/account") return json({ error: "Not found." }, 404, origin);
    if (url.pathname === "/api/checkout" && request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
    if ((url.pathname === "/api/subscription" || url.pathname === "/api/account") && request.method !== "GET") return json({ error: "Method not allowed." }, 405, origin);

    let user;
    try {
      user = await requireUser(request, env);
    } catch (error) {
      const message = error.message === "EMAIL_NOT_VERIFIED"
        ? "Verify your email before starting checkout."
        : "Sign in with a verified Zerash account to continue.";
      return json({ error: message }, 401, origin);
    }

    if (url.pathname === "/api/checkout") {
      try {
        return await startCheckout(request, env, user);
      } catch (error) {
        console.error("Checkout processing error:", error.message);
        return json({ error: "Checkout could not be processed." }, 500, origin);
      }
    }
    if (url.pathname === "/api/account") return getAccountDashboard(request, env, user);
    return getSubscription(request, env, user);
  }
};
