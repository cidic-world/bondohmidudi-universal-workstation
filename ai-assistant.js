(() => {
  "use strict";
  const host = document.getElementById("zerash-ai-assistant");
  if (!host) return;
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
  function recentContext() {
    try {
      const entries = JSON.parse(localStorage.getItem(historyKey) || "[]");
      return entries.slice(0, 4).reverse().flatMap(item => [
        { role: "user", content: String(item.question || "").slice(0, 1200) },
        { role: "assistant", content: String(item.answer || "").slice(0, 1200) }
      ]);
    } catch (e) { return []; }
  }
  function appendSources(sources) {
    if (!Array.isArray(sources) || !sources.length) return;
    const block = document.createElement("div");
    block.className = "ai-message assistant ai-sources";
    const heading = document.createElement("strong");
    heading.textContent = "Sources";
    block.appendChild(heading);
    const list = document.createElement("ul");
    for (const source of sources.slice(0, 8)) {
      try {
        const url = new URL(source.url);
        if (url.protocol !== "https:") continue;
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = String(source.title || url.hostname).slice(0, 200);
        item.appendChild(link);
        list.appendChild(item);
      } catch (e) { /* Ignore malformed source URLs. */ }
    }
    if (list.childElementCount) {
      block.appendChild(list);
      chat.appendChild(block);
      chat.scrollTop = chat.scrollHeight;
    }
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
        body: JSON.stringify({ prompt: q, history: recentContext() })
      });
      const data = await response.json().catch(() => ({}));
      pending.remove();
      if (!response.ok) throw new Error(data.error || "AI request failed (" + response.status + ").");
      const answer = typeof data.answer === "string" ? data.answer : "";
      if (!answer) throw new Error("The AI service returned an empty answer.");
      const trustNote = data.calculationVerified === true
        ? "\n\nCalculated by Zerash's deterministic calculation engine."
        : "\n\nAI-generated response. Numerical results in this response have not been independently verified.";
      reply(answer + trustNote, "assistant");
      appendSources(data.sources);
      saveHistory(q, answer);
      status.textContent = data.calculationVerified === true ? "CALCULATION VERIFIED" : "AI CONNECTED";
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