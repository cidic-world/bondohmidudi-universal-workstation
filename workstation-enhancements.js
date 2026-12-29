/* Zerash Workstation UX layer
 * Presentation and navigation only. Existing calculator panels, handlers,
 * inputs, calculations and result elements remain the source of truth.
 */
(() => {
  "use strict";
  const ready = fn => document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", fn, { once: true }) : fn();

  ready(() => {
    const select = document.getElementById("module-select");
    const layout = document.querySelector(".workstation-layout");
    const leftRail = document.querySelector(".formula-rail.left");
    const center = document.querySelector(".center-column");
    if (!select || !layout || !leftRail || !center || document.getElementById("zerash-workspace-nav")) return;

    const groups = [
      { title: "Everyday & Maths", ids: ["basic","scientific","statistics","matrix","base","symbolic"] },
      { title: "Finance & Markets", ids: ["currency","crypto","finance","roi"] },
      { title: "Engineering & Building", ids: ["electrical","architectural","roof","estimator"] },
      { title: "Tools & Productivity", ids: ["random","datetime","stopwatch","fuel","qr"] }
    ];
    const optionMap = new Map(Array.from(select.options).map(o => [o.value, { id:o.value, label:o.textContent.trim() }]));
    const groupFor = id => groups.find(g => g.ids.includes(id))?.title || "Other";
    const safeRead = (key, fallback) => { try { const v=JSON.parse(localStorage.getItem(key)); return Array.isArray(v)?v:fallback; } catch { return fallback; } };
    let favorites = safeRead("zerash-workstation-favorites", []);
    let recent = safeRead("zerash-workstation-recent", []);

    const nav = document.createElement("section");
    nav.id = "zerash-workspace-nav";
    nav.className = "workspace-nav";
    nav.setAttribute("aria-label", "Calculator workspace navigation");
    nav.innerHTML = `
      <div class="workspace-nav-heading"><span class="workspace-eyebrow">ZERASH WORKSPACE</span><strong>Find a calculator</strong></div>
      <label class="workspace-search-label" for="workspace-search">Search calculators &amp; formulas</label>
      <div class="workspace-search-wrap"><span aria-hidden="true">⌕</span><input id="workspace-search" type="search" placeholder="Try loan, area, sine, ROI…" autocomplete="off"></div>
      <div class="workspace-search-hint" id="workspace-search-hint">Search module names or the active formula reference.</div>
      <div class="workspace-nav-results" id="workspace-nav-results"></div>
      <div class="workspace-subhead"><span>Recently opened</span><button type="button" class="workspace-clear" id="workspace-clear-recent">Clear</button></div>
      <div class="workspace-recent" id="workspace-recent"></div>
      <div class="workspace-subhead"><span>Recent calculations</span><span class="workspace-count" id="workspace-log-count">0</span></div>
      <div class="workspace-calculation-recent" id="workspace-calculation-recent"><p class="workspace-empty">Your calculation log will appear here.</p></div>
      <div class="workspace-subhead"><span>Favourites</span><span class="workspace-count" id="workspace-fav-count">0</span></div>
      <div class="workspace-favourites" id="workspace-favourites"></div>
      <div class="workspace-formula-heading"><span class="workspace-eyebrow">REFERENCE</span><strong>Formula &amp; explanation</strong><span>Formula cards update with the selected calculator.</span></div>
    `;
    leftRail.prepend(nav);

    const mobileToggle = document.createElement("button");
    mobileToggle.type = "button";
    mobileToggle.className = "workspace-mobile-toggle";
    mobileToggle.id = "workspace-mobile-toggle";
    mobileToggle.setAttribute("aria-controls", "zerash-workspace-nav");
    mobileToggle.setAttribute("aria-expanded", "false");
    mobileToggle.textContent = "☷ Workspace";
    const header = center.querySelector(".header-row");
    if (header) header.appendChild(mobileToggle);

    const results = nav.querySelector("#workspace-nav-results");
    const search = nav.querySelector("#workspace-search");
    const recentHost = nav.querySelector("#workspace-recent");
    const favoritesHost = nav.querySelector("#workspace-favourites");
    const calculationRecentHost = nav.querySelector("#workspace-calculation-recent");
    const calculationCount = nav.querySelector("#workspace-log-count");
    const formulaHint = nav.querySelector("#workspace-search-hint");

    function remember(id) {
      recent = [id, ...recent.filter(x => x !== id)].slice(0, 5);
      localStorage.setItem("zerash-workstation-recent", JSON.stringify(recent));
      renderLists();
    }
    function openModule(id) {
      if (!optionMap.has(id)) return;
      select.value = id;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      remember(id);
      closeMobile();
    }
    function makeModuleCard(item, compact=false) {
      const card = document.createElement("div");
      card.className = "workspace-module-card" + (compact ? " compact" : "");
      const open = document.createElement("button");
      open.type = "button"; open.className = "workspace-open-module";
      open.textContent = item.label;
      open.addEventListener("click", () => openModule(item.id));
      const star = document.createElement("button");
      star.type = "button"; star.className = "workspace-star";
      star.textContent = favorites.includes(item.id) ? "★" : "☆";
      star.setAttribute("aria-label", favorites.includes(item.id) ? "Remove favourite" : "Add favourite");
      star.setAttribute("aria-pressed", String(favorites.includes(item.id)));
      star.addEventListener("click", () => {
        favorites = favorites.includes(item.id) ? favorites.filter(x => x !== item.id) : [...favorites, item.id];
        localStorage.setItem("zerash-workstation-favorites", JSON.stringify(favorites));
        renderLists(); renderSearch();
      });
      card.append(open, star);
      return card;
    }
    function renderRecentCalculations() {
      const log = document.getElementById("history-log");
      const entries = log ? Array.from(log.querySelectorAll(".history-item")).slice(0, 5) : [];
      calculationRecentHost.replaceChildren();
      calculationCount.textContent = String(entries.length);
      if (!entries.length) {
        const empty = document.createElement("p");
        empty.className = "workspace-empty";
        empty.textContent = "Your calculation log will appear here.";
        calculationRecentHost.append(empty);
        return;
      }
      entries.forEach(entry => {
        const item = document.createElement("div");
        item.className = "workspace-calculation-item";
        item.textContent = entry.textContent.trim().replace(/\\s+/g, " ");
        calculationRecentHost.append(item);
      });
    }
    function renderLists() {
      recentHost.replaceChildren();
      const recentItems = recent.map(id => optionMap.get(id)).filter(Boolean);
      if (!recentItems.length) recentHost.innerHTML = '<p class="workspace-empty">Your recently opened calculators will appear here.</p>';
      recentItems.forEach(item => recentHost.append(makeModuleCard(item, true)));
      favoritesHost.replaceChildren();
      const favItems = favorites.map(id => optionMap.get(id)).filter(Boolean);
      nav.querySelector("#workspace-fav-count").textContent = String(favItems.length);
      if (!favItems.length) favoritesHost.innerHTML = '<p class="workspace-empty">Star a calculator to keep it here.</p>';
      favItems.forEach(item => favoritesHost.append(makeModuleCard(item, true)));
      renderRecentCalculations();
    }
    function renderSearch() {
      const query = search.value.trim().toLowerCase();
      results.replaceChildren();
      const formulaCards = Array.from(document.querySelectorAll("#formula-list-left .formula-card, #formula-list-right .formula-card"));
      const formulaMatches = query ? formulaCards.filter(card => card.textContent.toLowerCase().includes(query)) : [];
      let moduleMatches = Array.from(optionMap.values()).filter(item => !query || item.label.toLowerCase().includes(query) || item.id.includes(query));
      const matchedIds = new Set(moduleMatches.map(x => x.id));
      if (query && formulaMatches.length && !matchedIds.has(select.value)) {
        const active = optionMap.get(select.value);
        if (active) moduleMatches.push(active);
      }
      groups.forEach(group => {
        const items = moduleMatches.filter(item => group.ids.includes(item.id));
        if (!items.length) return;
        const section = document.createElement("section"); section.className = "workspace-group";
        const heading = document.createElement("h4"); heading.textContent = group.title; section.append(heading);
        items.forEach(item => section.append(makeModuleCard(item)));
        results.append(section);
      });
      const other = moduleMatches.filter(item => !groups.some(g => g.ids.includes(item.id)));
      other.forEach(item => results.append(makeModuleCard(item)));
      if (query && formulaMatches.length) {
        const section = document.createElement("section"); section.className = "workspace-formula-matches";
        const heading = document.createElement("h4"); heading.textContent = "Matching formulas in active reference";
        section.append(heading);
        formulaMatches.slice(0, 5).forEach(card => {
          const line = document.createElement("div"); line.className = "workspace-formula-match";
          line.textContent = card.textContent.trim().replace(/\s+/g, " ");
          section.append(line);
        });
        results.append(section);
      }
      if (!results.children.length) {
        const empty = document.createElement("p"); empty.className = "workspace-empty";
        empty.textContent = query ? "No matching calculator or active formula found." : "Choose a calculator below.";
        results.append(empty);
      }
      formulaHint.textContent = query
        ? "Calculator matches and formula matches from the active reference are shown."
        : "Search module names or formulas from the selected calculator.";
    }

    search.addEventListener("input", renderSearch);
    select.addEventListener("change", () => { remember(select.value); renderSearch(); });
    nav.querySelector("#workspace-clear-recent").addEventListener("click", () => {
      recent = []; localStorage.setItem("zerash-workstation-recent", "[]"); renderLists();
    });
    function closeMobile() {
      leftRail.classList.remove("workspace-mobile-open");
      mobileToggle.setAttribute("aria-expanded", "false");
    }
    mobileToggle.addEventListener("click", () => {
      const open = leftRail.classList.toggle("workspace-mobile-open");
      mobileToggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeMobile();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); search.focus(); search.select();
      }
    });
    const formulaObserver = new MutationObserver(() => {
      if (search.value.trim()) renderSearch();
    });
    ["formula-list-left","formula-list-right"].forEach(id => {
      const target = document.getElementById(id);
      if (target) formulaObserver.observe(target, { childList:true, subtree:true, characterData:true });
    });
    renderLists(); renderSearch(); remember(select.value);
    const historyLog = document.getElementById("history-log");
    if (historyLog) new MutationObserver(renderRecentCalculations).observe(historyLog, { childList:true, subtree:true, characterData:true });
  });
})();
