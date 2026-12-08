// Public endpoint for the separate Cloudflare Payments Worker.
// Replace this placeholder with the deployed sandbox Worker origin after deployment.
// Example: https://zerash-workstation-payments.YOUR-SUBDOMAIN.workers.dev
export const PAYMENTS_API_BASE = "https://YOUR-PAYMENTS-WORKER.workers.dev";
export const paymentsApiConfigured = !PAYMENTS_API_BASE.includes("YOUR-PAYMENTS-WORKER");
