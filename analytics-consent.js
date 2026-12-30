/* Zerash Analytics consent manager — GA4 loads only after visitor acceptance. */
(() => {
  "use strict";
  const MEASUREMENT_ID = "G-TYJTSF3VH9";
  const STORAGE_KEY = "zerash-analytics-consent-v1";
  let choice = null;
  try { choice = localStorage.getItem(STORAGE_KEY); } catch (_) {}

  const loadAnalytics = () => {
    if (window.__zerashGaLoaded) return;
    window.__zerashGaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function(){ window.dataLayer.push(arguments); };
    window.gtag("consent", "default", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied"
    });
    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID, { send_page_view: true });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(MEASUREMENT_ID);
    script.onerror = () => { window.__zerashGaLoaded = false; };
    document.head.appendChild(script);
  };

  const saveChoice = (value) => {
    choice = value;
    try { localStorage.setItem(STORAGE_KEY, value); } catch (_) {}
    panel.remove();
    settingsButton.hidden = false;
    if (value === "accepted") loadAnalytics();
  };

  const panel = document.createElement("section");
  panel.setAttribute("aria-label", "Analytics privacy choices");
  panel.style.cssText = "position:fixed;z-index:2147483000;left:16px;right:16px;bottom:16px;max-width:560px;margin:0 auto;padding:18px;border:1px solid #55749d;border-radius:14px;background:#07152b;color:#f5f8ff;box-shadow:0 12px 40px #0008;font:14px/1.5 system-ui,sans-serif";
  panel.innerHTML = '<strong style="display:block;font-size:15px;margin-bottom:6px">Your privacy choices</strong><p style="margin:0 0 12px;color:#c5d5eb">Zerash can use Google Analytics to understand visits and improve the website. Analytics is optional. Choose whether to allow it.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" data-choice="accepted" style="border:0;border-radius:8px;padding:10px 14px;background:#45d8ef;color:#061329;font-weight:700;cursor:pointer">Accept analytics</button><button type="button" data-choice="rejected" style="border:1px solid #8299b8;border-radius:8px;padding:10px 14px;background:#182b48;color:#fff;font-weight:700;cursor:pointer">Decline</button></div>';
  panel.querySelectorAll("button").forEach(button => {
    button.addEventListener("click", () => saveChoice(button.dataset.choice));
  });

  const settingsButton = document.createElement("button");
  settingsButton.type = "button";
  settingsButton.textContent = "Privacy settings";
  settingsButton.hidden = true;
  settingsButton.style.cssText = "position:fixed;z-index:2147482999;left:12px;bottom:12px;border:1px solid #8299b8;border-radius:8px;padding:8px 11px;background:#07152b;color:#fff;font:12px system-ui,sans-serif;cursor:pointer";
  settingsButton.addEventListener("click", () => {
    settingsButton.hidden = true;
    document.body.appendChild(panel);
  });

  if (choice === "accepted") {
    loadAnalytics();
    document.addEventListener("DOMContentLoaded", () => document.body.appendChild(settingsButton), { once: true });
  } else if (choice === "rejected") {
    document.addEventListener("DOMContentLoaded", () => document.body.appendChild(settingsButton), { once: true });
  } else {
    const show = () => document.body.appendChild(panel);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show, { once: true });
    else show();
  }
  if (choice === "accepted" || choice === "rejected") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => document.body.appendChild(settingsButton), { once: true });
    else document.body.appendChild(settingsButton);
  }
})();
