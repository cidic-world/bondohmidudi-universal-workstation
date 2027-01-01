/* Zerash Direct Ads — conservative AdSense fallback.
 * A Zerash campaign is shown only after Google's slot explicitly reports unfilled.
 * Google and Zerash events are recorded in separate local analytics buckets.
 */
(() => {
  "use strict";
  const CONFIG_URL = "/zerash-ads.json";
  const STORAGE_KEY = "zerash.directAds.analytics.v1";
  const ALLOWED_PROTOCOLS = new Set(["https:"]);
  const blockedTerms = /casino|betting|gambl|alcohol|beer|wine|vodka|cigarette|tobacco|vape|nicotine|cannabis|marijuana|porn|adult content|weapon|firearm/i;

  function safeUrl(value) {
    try {
      const url = new URL(value, location.origin);
      return ALLOWED_PROTOCOLS.has(url.protocol) ? url.href : null;
    } catch (_) { return null; }
  }
  function readStats() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { zerash: { impressions: 0, clicks: 0 }, google: { slots: 0 } }; }
    catch (_) { return { zerash: { impressions: 0, clicks: 0 }, google: { slots: 0 } }; }
  }
  function track(type) {
    const stats = readStats();
    if (type === "impression") stats.zerash.impressions++;
    if (type === "click") stats.zerash.clicks++;
    if (type === "google-slot") stats.google.slots++;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); } catch (_) {}
  }
  function validCampaign(c) {
    if (!c || c.status !== "active" || !c.id || !c.title || !c.destinationUrl) return false;
    if (blockedTerms.test([c.title, c.description, c.advertiser, c.destinationUrl].join(" "))) return false;
    const destination = safeUrl(c.destinationUrl);
    const mediaSource = c.mediaUrl || c.imageUrl || "";
    const media = mediaSource ? safeUrl(mediaSource) : null;
    if (!destination || (mediaSource && !media)) return false;
    const mediaType = c.mediaType || (/\\.(mp4|webm|ogv|ogg)(?:$|[?#])/i.test(mediaSource) ? "video" : "image");
    const now = Date.now();
    if (c.startsAt && now < Date.parse(c.startsAt)) return false;
    if (c.endsAt && now > Date.parse(c.endsAt)) return false;
    return { ...c, destination, media, mediaType };
  }
  function renderFallback(frame, campaign) {
    if (frame.querySelector(".zerash-direct-ad")) return;
    const link = document.createElement("a");
    link.className = "zerash-direct-ad";
    link.href = campaign.destination;
    link.target = "_blank";
    link.rel = "sponsored noopener noreferrer";
    link.setAttribute("aria-label", "Sponsored by " + (campaign.advertiser || "Zerash partner") + ": " + campaign.title);
    if (campaign.media) {
      if (campaign.mediaType === "video") {
        const video = document.createElement("video");
        video.src = campaign.media;
        video.muted = true;
        video.loop = true;
        video.autoplay = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.setAttribute("aria-label", campaign.imageAlt || campaign.title);
        video.addEventListener("error", () => { video.remove(); }, { once: true });
        link.appendChild(video);
      } else {
        const img = document.createElement("img");
        img.src = campaign.media;
        img.alt = campaign.imageAlt || campaign.title;
        img.loading = "lazy";
        img.addEventListener("error", () => { img.remove(); }, { once: true });
        link.appendChild(img);
      }
    }
    const copy = document.createElement("span");
    copy.className = "zerash-direct-ad-copy";
    const kicker = document.createElement("span");
    kicker.className = "zerash-direct-ad-kicker";
    kicker.textContent = "Sponsored · " + (campaign.advertiser || "Zerash partner");
    const title = document.createElement("span");
    title.className = "zerash-direct-ad-title";
    title.textContent = campaign.title;
    copy.append(kicker, title);
    if (campaign.description) {
      const desc = document.createElement("span");
      desc.className = "zerash-direct-ad-description";
      desc.textContent = campaign.description;
      copy.appendChild(desc);
    }
    const cta = document.createElement("span");
    cta.className = "zerash-direct-ad-cta";
    cta.textContent = campaign.cta || "Learn more →";
    copy.appendChild(cta);
    link.appendChild(copy);
    link.addEventListener("click", () => track("click"), { once: true });
    frame.appendChild(link);
    requestAnimationFrame(() => link.classList.add("is-visible"));
    frame.classList.add("has-zerash-direct-ad");
    track("impression");
  }
  function setupSlot(ins, campaigns) {
    const frame = ins.closest(".ad-slot-frame");
    if (!frame || frame.dataset.zerashFallbackReady === "1") return;
    frame.dataset.zerashFallbackReady = "1";
    let decided = false;
    const show = () => {
      if (decided) return;
      decided = true;
      const placement = frame.dataset.zerashPlacement || "default";
      const eligible = campaigns.filter(c => c.placements?.includes(placement));
      if (eligible.length) renderFallback(frame, eligible[Math.floor(Math.random() * eligible.length)]);
    };
    const observer = new MutationObserver(() => {
      const status = ins.getAttribute("data-ad-status");
      if (status === "unfilled") { observer.disconnect(); show(); }
      if (status === "filled") { observer.disconnect(); decided = true; track("google-slot"); }
    });
    observer.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
    const status = ins.getAttribute("data-ad-status");
    if (status === "unfilled") { observer.disconnect(); show(); }
    else if (status === "filled") { observer.disconnect(); decided = true; track("google-slot"); }
    // No fallback on timeout: only Google's explicit unfilled signal prevents overlap/double serving.
  }
  async function init() {
    const slots = [...document.querySelectorAll(".ad-slot-frame ins.adsbygoogle")];
    if (!slots.length) return;
    let campaigns = [];
    try {
      const [{ initializeApp }, { getFirestore, collection, getDocs, query, where }, { firebaseConfig }] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js"),
        import("/firebase-config.js")
      ]);
      const app = initializeApp(firebaseConfig, "zerash-public-ads");
      const db = getFirestore(app);
      const snapshot = await getDocs(query(collection(db, "adCampaigns"), where("status", "==", "active")));
      campaigns = snapshot.docs.map(d => ({ id: d.id, ...d.data() })).map(validCampaign).filter(Boolean);
    } catch (firestoreError) {
      try {
        const response = await fetch(CONFIG_URL, { cache: "no-store" });
        if (!response.ok) throw new Error("Campaign registry unavailable");
        const data = await response.json();
        campaigns = (Array.isArray(data.campaigns) ? data.campaigns : []).map(validCampaign).filter(Boolean);
      } catch (fallbackError) {
        console.warn("Zerash direct ads are currently unavailable.", firestoreError, fallbackError);
      }
    }
    slots.forEach(ins => setupSlot(ins, campaigns));
  }
  window.ZerashAds = Object.freeze({
    getLocalReport() {
      const stats = readStats();
      return { zerashDirect: stats.zerash, googleAdSense: stats.google, note: "Local browser counts only. Google revenue and official AdSense reporting remain in AdSense; these counts are not billable verification." };
    }
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
