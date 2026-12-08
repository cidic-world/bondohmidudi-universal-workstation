(() => {
  "use strict";
  if (document.getElementById("zerash-ai-assistant")) return;
  const style = document.createElement("style");
  style.textContent = "#zerash-ai-assistant{margin:14px 0 18px;padding:16px;border:1px solid var(--border-color);border-radius:16px;background:linear-gradient(145deg,var(--card-bg),var(--module-bg));box-shadow:0 8px 22px var(--shadow)} #zerash-ai-assistant .ai-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap} #zerash-ai-assistant .ai-brand{display:flex;align-items:center;gap:10px} #zerash-ai-assistant .ai-mark{width:42px;height:42px;display:grid;place-items:center;border-radius:13px;background:var(--accent);color:white;font-size:21px} #zerash-ai-assistant h3{margin:0;font-size:1.05rem} #zerash-ai-assistant .ai-sub{font-size:.76rem;opacity:.72;margin-top:3px} #zerash-ai-assistant .ai-state{font-size:.7rem;padding:5px 9px;border-radius:20px;background:var(--accent-soft);color:var(--accent);font-weight:700} #zerash-ai-assistant .ai-prompts{display:flex;gap:7px;flex-wrap:wrap;margin:13px 0} #zerash-ai-assistant .ai-prompt{width:auto;margin:0;padding:7px 10px;font-size:.74rem;background:var(--input-bg);color:var(--text-main);border:1px solid var(--border-color);box-shadow:none} #zerash-ai-assistant .ai-chat{min-height:110px;max-height:300px;overflow:auto;padding:11px;border:1px solid var(--border-color);border-radius:11px;background:var(--input-bg)} #zerash-ai-assistant .ai-message{padding:10px 12px;border-radius:10px;margin:0 0 9px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:.86rem;line-height:1.5} #zerash-ai-assistant .ai-message.assistant{background:var(--card-bg);border:1px solid var(--border-color);border-left:3px solid var(--accent)} #zerash-ai-assistant .ai-message.user{background:var(--accent);color:#fff;margin-left:12%} #zerash-ai-assistant .ai-compose{display:flex;gap:8px;align-items:stretch;margin-top:10px} #zerash-ai-assistant .ai-compose textarea{resize:vertical;min-height:48px;max-height:130px;margin:0;flex:1} #zerash-ai-assistant .ai-send{width:auto;min-width:82px;margin:0} #zerash-ai-assistant .ai-foot{font-size:.7rem;opacity:.68;margin:8px 2px 0;line-height:1.4} @media(max-width:520px){#zerash-ai-assistant{padding:12px}#zerash-ai-assistant .ai-compose{flex-direction:column}#zerash-ai-assistant .ai-send{width:100%}#zerash-ai-assistant .ai-message.user{margin-left:4%}}";
  document.head.appendChild(style);
  const host = document.createElement("section");
  host.id = "zerash-ai-assistant";
  host.setAttribute("aria-label", "AI Calculation Assistant");
  host.innerHTML = '<div class="ai-head"><div class="ai-brand"><div class="ai-mark" aria-hidden="true">✦</div><div><h3>Zerash AI Calculation Assistant</h3><div class="ai-sub">Describe a calculation in everyday language</div></div></div><span class="ai-state" id="zai-status">AI READY WHEN CONFIGURED</span></div><div class="ai-prompts"><button type="button" class="ai-prompt" data-prompt="0.18 * 2450">18% of 2,450</button><button type="button" class="ai-prompt" data-prompt="12 * 8">Rectangle area example</button><button type="button" class="ai-prompt" data-prompt="10000 * (1 + 0.05)^3">Compound growth example</button></div><div class="ai-chat" id="zai-chat" aria-live="polite"><div class="ai-message assistant">Hello! Describe a calculation or choose an example. The secure AI service will be connected in the next development step.</div></div><div class="ai-compose"><textarea id="zai-input" rows="2" maxlength="1200" placeholder="E.g. Calculate 15% of 8,400 and explain the steps..." aria-label="Describe your calculation"></textarea><button type="button" class="ai-send" id="zai-send">Ask AI ↗</button></div><div class="ai-foot">AI requests are sent to the secure server endpoint configured in this file. Your provider API key is never stored in this browser.</div>';
  const selector = document.querySelector(".module-selector");
  const center = document.querySelector(".center-column");
  if (selector && center) center.insertBefore(host, selector.nextSibling); else document.body.insertBefore(host, document.body.firstChild);
  const chat = document.getElementById("zai-chat"), input = document.getElementById("zai-input"), status = document.getElementById("zai-status"), send = document.getElementById("zai-send");
  function reply(text, kind) { const el = document.createElement("div"); el.className = "ai-message " + kind; el.textContent = text; chat.appendChild(el); chat.scrollTop = chat.scrollHeight; }
  const AI_ENDPOINT = window.ZERASH_AI_ENDPOINT || "https://zerash-calculator-ai.bondohmidudi.workers.dev";
  const historyKey = "zerash-ai-calculation-history-v1";
  function saveHistory(question, answer) {
    try {
      const entries = JSON.parse(localStorage.getItem(historyKey) || "[]");
      entries.unshift({ question, answer, at: new Date().toISOString() });
      localStorage.setItem(historyKey, JSON.stringify(entries.slice(0, 25)));
    } catch (e) { /* storage may be unavailable */ }
  }
  async function submit(text) {
    const q = text.trim();
    if (!q || send.disabled) return;
    reply(q, "user");
    input.value = "";
    if (!AI_ENDPOINT || !/^https:\/\//.test(AI_ENDPOINT)) {
      reply("The secure AI service has been added to the project, but its Worker URL has not been configured yet. Deploy the Worker, then set window.ZERASH_AI_ENDPOINT to its https://…workers.dev URL.", "assistant");
      status.textContent = "SET WORKER URL";
      return;
    }
    send.disabled = true;
    send.textContent = "Thinking…";
    status.textContent = "CONNECTING";
    const pending = document.createElement("div");
    pending.className = "ai-message assistant";
    pending.textContent = "Working through your calculation…";
    chat.appendChild(pending);
    chat.scrollTop = chat.scrollHeight;
    try {
      const response = await fetch(AI_ENDPOINT.replace(/\/$/, "") + "/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: q })
      });
      const data = await response.json().catch(() => ({}));
      pending.remove();
      if (!response.ok) throw new Error(data.error || "AI request failed (" + response.status + ").");
      const answer = typeof data.answer === "string" ? data.answer : "";
      if (!answer) throw new Error("The AI service returned an empty answer.");
      reply(answer, "assistant");
      saveHistory(q, answer);
      status.textContent = "CONNECTED";
    } catch (error) {
      pending.remove();
      reply(error.message || "Could not connect to the AI service. Please try again.", "assistant");
      status.textContent = "CONNECTION ERROR";
    } finally {
      send.disabled = false;
      send.textContent = "Ask AI ↗";
    }
  }
  document.getElementById("zai-send").addEventListener("click", () => submit(input.value));
  input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(input.value); } });
  host.querySelectorAll("[data-prompt]").forEach(b => b.addEventListener("click", () => { input.value = b.getAttribute("data-prompt"); input.focus(); }));
})();