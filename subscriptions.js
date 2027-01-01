import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, getIdToken } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { PAYMENTS_API_BASE, paymentsApiConfigured } from "./payments-config.js";

(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const plans = {
    free: { name: "Free", price: "$0 / forever", rank: 0 },
    plus: { name: "Plus", price: "$4 / month", rank: 1 },
    professional: { name: "Professional", price: "$8 / month", rank: 2 }
  };
  const labels = [
    ["calculatorAccess", "Existing calculator modules"],
    ["developerDashboard", "Developer dashboard"],
    ["apiKeyManagement", "Create and revoke API keys"],
    ["webhookAutomation", "Webhook automation"]
  ];
  let currentUser = null;
  let accountData = null;
  let previewPlan = null;
  let requestSequence = 0;

  function message(text, kind = "info") {
    const target = $("membership-message");
    if (target) target.textContent = text;
    const badge = $("membership-status");
    if (badge) {
      badge.textContent = kind === "error" ? "Status unavailable" : kind === "ready" ? "Backend verified" : "Account dashboard";
      badge.style.borderColor = kind === "error" ? "rgba(255,120,120,.5)" : "";
      badge.style.color = kind === "error" ? "#ffc1c1" : "";
    }
  }

  async function api(path) {
    if (!paymentsApiConfigured) throw new Error("The account service URL is not configured. The dashboard cannot verify membership yet.");
    if (!currentUser) throw new Error("Sign in with your verified Zerash account to view your membership.");
    const token = await getIdToken(currentUser, true);
    const base = PAYMENTS_API_BASE.replace(/\/$/, "");
    const response = await fetch(base + path, {
      method: "GET",
      cache: "no-store",
      headers: { Authorization: "Bearer " + token, Accept: "application/json" }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Account service returned HTTP " + response.status + ".");
    return data;
  }

  function dateLabel(seconds) {
    if (!seconds) return "Not applicable";
    const date = new Date(Number(seconds) * 1000);
    return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function renderEntitlements(entitlements) {
    const root = $("entitlement-list");
    root.replaceChildren();
    for (const [key, label] of labels) {
      const item = document.createElement("div");
      item.className = "detail";
      const title = document.createElement("span");
      title.textContent = label;
      const value = document.createElement("strong");
      value.textContent = entitlements[key] ? "Included" : (key === "calculatorAccess" ? "Unavailable" : "Not included");
      item.append(title, value);
      root.append(item);
    }
    const limits = document.createElement("div");
    limits.className = "detail";
    const title = document.createElement("span");
    title.textContent = "API allowance / rate limit";
    const value = document.createElement("strong");
    value.textContent = Number(entitlements.apiRequestsPer30Days).toLocaleString() + " / 30 days · " + Number(entitlements.requestsPerMinute).toLocaleString() + " per minute";
    limits.append(title, value);
    root.append(limits);
  }

  function renderPreview() {
    if (!accountData) return;
    const current = accountData.membership.plan;
    const target = previewPlan || current;
    $("preview-current").textContent = plans[current].name;
    $("preview-target").textContent = plans[target].name;
    const direction = target === current ? "No change" : plans[target].rank > plans[current].rank ? "Upgrade preview" : "Downgrade preview";
    $("preview-direction").textContent = direction;
    $("plan-preview-selection").textContent = target === current
      ? "This matches your backend-confirmed plan. Your account is unchanged."
      : direction + ": " + plans[current].name + " → " + plans[target].name + ". This is comparison only; your current " + plans[current].name + " membership and entitlements remain unchanged. No checkout or payment is started.";
    document.querySelectorAll("[data-select-plan]").forEach(button => {
      const selected = button.dataset.selectPlan === previewPlan;
      button.setAttribute("aria-pressed", String(selected));
      button.textContent = selected ? "Preview selected" : "Preview " + plans[button.dataset.selectPlan].name;
    });
  }

  function render(data) {
    accountData = data;
    const plan = plans[data.membership?.plan] ? data.membership.plan : "free";
    const active = data.membership?.status === "active";
    $("account-identity").textContent = data.account?.email || "Verified account";
    $("current-plan").textContent = plans[plan].name;
    $("current-price").textContent = plans[plan].price;
    $("current-status").textContent = active ? "Active" : "Free access";
    $("period-end").textContent = active ? dateLabel(data.membership.currentPeriodEnd) : "Not applicable";
    const usage = data.usage || {};
    $("usage-status").textContent = usage.metered ? "Metered" : "Not connected";
    $("usage-used").textContent = usage.metered && Number.isFinite(usage.requestsUsed) ? Number(usage.requestsUsed).toLocaleString() : "Not yet metered";
    $("usage-limit").textContent = Number(data.entitlements.apiRequestsPer30Days).toLocaleString() + " requests";
    $("usage-window").textContent = usage.window || "Rolling 30 days";
    $("usage-message").textContent = usage.reason || (usage.metered ? "Usage is supplied by the backend meter." : "Usage figures are not available because API metering is not connected. No usage total is estimated.");
    renderEntitlements(data.entitlements);
    if (!previewPlan) previewPlan = plan;
    renderPreview();
    message("Membership and entitlements were returned by the authenticated backend. Plan previews do not alter them.", "ready");
  }

  async function refresh() {
    const sequence = ++requestSequence;
    try {
      const data = await api("/api/account");
      if (sequence === requestSequence) render(data);
    } catch (error) {
      if (sequence !== requestSequence) return;
      $("account-identity").textContent = currentUser ? "Signed in; verification unavailable" : "Sign in required";
      $("current-plan").textContent = "Unverified";
      $("current-price").textContent = "—";
      $("current-status").textContent = "Unavailable";
      $("period-end").textContent = "—";
      $("usage-status").textContent = "Unavailable";
      $("usage-used").textContent = "Unavailable";
      $("usage-limit").textContent = "—";
      $("usage-window").textContent = "—";
      $("entitlement-list").textContent = "Entitlements are hidden until the backend verifies your account.";
      message(error.message, "error");
    }
  }

  document.querySelectorAll("[data-select-plan]").forEach(button => {
    button.addEventListener("click", () => {
      if (!plans[button.dataset.selectPlan] || !accountData) return;
      previewPlan = button.dataset.selectPlan;
      renderPreview();
    });
  });
  $("reset-plan")?.addEventListener("click", () => { previewPlan = null; refresh(); });
  const auth = getAuth(initializeApp(firebaseConfig));
  onAuthStateChanged(auth, user => {
    currentUser = user;
    accountData = null;
    previewPlan = null;
    if (!user) {
      $("account-identity").textContent = "Sign in required";
      $("current-plan").textContent = "Unverified";
      $("current-status").textContent = "Sign in required";
      $("entitlement-list").textContent = "Sign in with your verified Zerash account to load server-confirmed entitlements.";
      message("Sign in with your verified Zerash account to view the subscription dashboard.");
      return;
    }
    refresh();
  });
  $("year").textContent = new Date().getFullYear();
})();