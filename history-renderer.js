(function (root) {
  "use strict";

  function renderHistoryEntries(container, entries, filter, maxEntries) {
    if (!container) return;

    const query = String(filter || "").toLowerCase();
    const limit = Number.isFinite(maxEntries) && maxEntries >= 0 ? maxEntries : 30;
    const filtered = (Array.isArray(entries) ? entries : []).filter(entry =>
      String(entry && entry.text != null ? entry.text : "").toLowerCase().includes(query)
    );

    container.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "history-item";
      empty.style.justifyContent = "center";
      empty.style.color = "gray";
      empty.textContent = "No entries";
      container.appendChild(empty);
      return;
    }

    filtered.slice(0, limit).forEach(entry => {
      const item = document.createElement("div");
      item.className = "history-item";

      const text = document.createElement("span");
      text.textContent = String(entry.text == null ? "" : entry.text);

      const when = document.createElement("span");
      when.className = "when";
      when.textContent = String(entry.when == null ? "" : entry.when);

      item.append(text, when);
      container.appendChild(item);
    });
  }

  root.ZerashHistoryRenderer = Object.freeze({ renderHistoryEntries });
})(typeof window !== "undefined" ? window : globalThis);
