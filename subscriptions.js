(function(){
  "use strict";
  const KEY = "zerash_subscription_preview_v1";
  const plans = {
    free: {name:"Free", price:"$0 / forever", status:"Not subscribed"},
    plus: {name:"Plus", price:"$4 / month", status:"Preview selected"},
    professional: {name:"Professional", price:"$8 / month", status:"Preview selected"}
  };
  const get = id => document.getElementById(id);
  function readPlan(){
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      return saved && plans[saved.plan] ? saved.plan : "free";
    } catch (_) { return "free"; }
  }
  function render(plan, message){
    const info = plans[plan] || plans.free;
    get("current-plan").textContent = info.name;
    get("current-price").textContent = info.price;
    get("current-status").textContent = info.status;
    document.querySelectorAll("[data-select-plan]").forEach(button => {
      const selected = button.dataset.selectPlan === plan;
      button.textContent = selected ? (plan === "free" ? "Current preview" : "Selected in preview") : "Choose " + plans[button.dataset.selectPlan].name;
      button.disabled = selected;
      button.setAttribute("aria-pressed", String(selected));
      button.style.opacity = selected ? ".7" : "1";
      button.style.cursor = selected ? "default" : "pointer";
    });
    document.querySelectorAll("[data-plan-card]").forEach(card => {
      card.style.outline = card.dataset.planCard === plan ? "2px solid rgba(37,223,255,.7)" : "none";
      card.style.outlineOffset = "3px";
    });
    if(message) get("membership-message").textContent = message;
  }
  document.querySelectorAll("[data-select-plan]").forEach(button => {
    button.addEventListener("click", () => {
      const plan = button.dataset.selectPlan;
      if(!plans[plan]) return;
      try { localStorage.setItem(KEY, JSON.stringify({plan, selectedAt:new Date().toISOString(), mode:"preview"})); }
      catch (_) { get("membership-message").textContent = "Your browser could not save this preview selection. You can still compare the plans."; }
      render(plan, plans[plan].name + " is selected for preview on this device. No payment has been taken and no paid access has been activated.");
    });
  });
  get("reset-plan").addEventListener("click", () => {
    try { localStorage.removeItem(KEY); } catch (_) {}
    render("free", "Your local plan preview has been reset to Free. No payment or subscription was involved.");
  });
  get("year").textContent = new Date().getFullYear();
  render(readPlan());
})();