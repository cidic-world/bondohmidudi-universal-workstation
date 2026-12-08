import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getIdToken } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { PAYMENTS_API_BASE, paymentsApiConfigured } from "./payments-config.js";

(() => {
  "use strict";
  const plans = {
    free: { name: "Free", price: "$0 / forever" },
    plus: { name: "Plus", price: "$4 / month" },
    professional: { name: "Professional", price: "$8 / month" }
  };
  const $ = id => document.getElementById(id);
  const buttons = [...document.querySelectorAll("[data-select-plan]")];
  const message = $("membership-message");
  const statusBadge = $("membership-status");
  let currentUser = null;
  let busy = false;

  function say(text, kind = "info") {
    message.textContent = text;
    statusBadge.textContent = kind === "success" ? "Subscription active" :
      kind === "pending" ? "Payment pending" :
      kind === "error" ? "Action required" : "Sandbox checkout";
    statusBadge.style.borderColor = kind === "success" ? "rgba(70,230,170,.45)" : "";
    statusBadge.style.color = kind === "success" ? "#a8ffe1" : "";
  }

  function setBusy(value) {
    busy = value;
    buttons.forEach(button => { button.disabled = value; });
  }

  function render(plan, state, end) {
    const info = plans[plan] || plans.free;
    $("current-plan").textContent = info.name;
    $("current-price").textContent = info.price;
    $("current-status").textContent = state || "Not subscribed";
    buttons.forEach(button => {
      const selected = button.dataset.selectPlan === plan && state === "Active";
      button.textContent = button.dataset.selectPlan === "free"
        ? (plan === "free" ? "Current plan" : "Continue with Free")
        : (selected ? "Current plan" : "Choose " + plans[button.dataset.selectPlan].name);
      button.setAttribute("aria-pressed", String(selected));
    });
    if (end) {
      const date = new Date(Number(end) * 1000);
      if (!Number.isNaN(date.getTime())) $("current-status").textContent = "Active until " + date.toLocaleDateString();
    }
  }

  async function api(path, options = {}) {
    if (!paymentsApiConfigured) throw new Error("The sandbox Payments Worker URL has not been configured yet.");
    if (!currentUser) throw new Error("Sign in with your verified Zerash account first.");
    const token = await getIdToken(currentUser, true);
    const response = await fetch((PAYMENTS_API_BASE.endsWith("/") ? PAYMENTS_API_BASE.slice(0, -1) : PAYMENTS_API_BASE) + path, {
      ...options,
      headers: {
        "Authorization": "Bearer " + token,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The payment service returned an error (" + response.status + ").");
    return data;
  }

  async function refreshSubscription(showMessage = false) {
    const data = await api("/api/subscription");
    if (data.status === "active" && plans[data.plan]) {
      render(data.plan, "Active", data.currentPeriodEnd);
      if (showMessage) say("Your " + plans[data.plan].name + " membership is active. Payment was confirmed by the sandbox service.", "success");
    } else {
      render("free", "Not subscribed");
      if (showMessage) say("No paid subscription is active yet. You can start a sandbox checkout when ready.");
    }
    return data;
  }

  async function waitForActivation() {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      const data = await api("/api/subscription");
      if (data.status === "active" && data.plan !== "free") {
        render(data.plan, "Active", data.currentPeriodEnd);
        say("Payment confirmed. Your " + plans[data.plan].name + " membership is now active.", "success");
        return true;
      }
    }
    say("The sandbox prompt was sent. Confirmation has not arrived yet. You can refresh this page later to check your membership.", "pending");
    return false;
  }

  async function choosePlan(plan) {
    if (busy) return;
    if (plan === "free") {
      render("free", "Not subscribed");
      say("Free access selected. Any existing paid subscription remains active until its expiry.");
      return;
    }
    if (!currentUser) {
      say("Please sign in with your verified Zerash account, then return here to choose a plan.", "error");
      return;
    }
    if (!paymentsApiConfigured) {
      say("The checkout interface is ready, but the sandbox Worker URL still needs to be added to payments-config.js after the Worker is deployed.", "error");
      return;
    }
    const phoneNumber = window.prompt("Enter the Kenyan M-Pesa number for this sandbox test (e.g. 0712345678):");
    if (phoneNumber === null) return;
    if (!phoneNumber.trim()) {
      say("Enter a phone number to continue.", "error");
      return;
    }
    setBusy(true);
    say("Requesting a sandbox payment prompt. No plan is activated at this stage.", "pending");
    try {
      const result = await api("/api/checkout", {
        method: "POST",
        body: JSON.stringify({ plan, phoneNumber: phoneNumber.trim() })
      });
      if (result.status !== "awaiting_confirmation") throw new Error(result.message || "The sandbox checkout did not start.");
      say("Sandbox prompt requested. Complete the test transaction in the Daraja sandbox, then wait for confirmation.", "pending");
      await waitForActivation();
    } catch (error) {
      say(error.message || "Checkout could not be completed.", "error");
    } finally {
      setBusy(false);
    }
  }

  buttons.forEach(button => button.addEventListener("click", () => choosePlan(button.dataset.selectPlan)));
  $("reset-plan").addEventListener("click", () => {
    say("Your membership status is controlled by the verified payment record. This button no longer changes a paid subscription.");
    if (currentUser) refreshSubscription().catch(error => say(error.message, "error"));
  });
  $("year").textContent = new Date().getFullYear();

  const auth = getAuth(initializeApp(firebaseConfig));
  onAuthStateChanged(auth, async user => {
    currentUser = user;
    if (!user) {
      render("free", "Sign in required");
      say("Sign in with your verified Zerash account to view membership or start sandbox checkout.");
      return;
    }
    try {
      await refreshSubscription();
      if (!paymentsApiConfigured) {
        say("Your account is signed in. Add the deployed sandbox Worker URL to payments-config.js to enable checkout.");
      }
    } catch (error) {
      render("free", "Status unavailable");
      say(error.message, "error");
    }
  });
})();
