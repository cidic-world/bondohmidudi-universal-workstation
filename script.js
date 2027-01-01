

// ============================================================
// UTILITIES
// ============================================================
const $ = id => document.getElementById(id);

// Provide programmatic names for select controls without visible labels.
document.querySelectorAll("select[id]").forEach(select => {
  const hasLabel = select.labels && select.labels.length > 0;
  if (!hasLabel && !select.hasAttribute("aria-label")) {
    const name = select.id.replace(/[-_]+/g, " ").replace(/\b\w/g, c => c.toUpperCase());
    select.setAttribute("aria-label", "Select " + name);
  }
});
const num = id => window.ZerashInputValidation.readNumber($(id).value);
const integer = id => window.ZerashInputValidation.readInteger($(id).value);
const requireValues = (values, labels) => window.ZerashInputValidation.requireFinite(values, labels);
const round = (v, p = 6) => window.ZerashMathCore.round(v, p);

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================
const toastContainer = $("toast-container");
function toast(msg, ms = 2200) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

// ============================================================
// SAFE EXPRESSION PARSER
// ============================================================
// The parser is loaded from expression-parser.js before this file.
// Keep this wrapper so existing calculator event handlers remain unchanged.
function evaluateExpression(input) {
  if (!window.ZerashExpressionParser ||
      typeof window.ZerashExpressionParser.evaluate !== "function") {
    throw new Error("Expression parser is unavailable. Reload the workstation.");
  }
  return window.ZerashExpressionParser.evaluate(input);
}
function escapeMathHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

// ============================================================
// HISTORY LOG
// ============================================================
const historyItems = [];
const historyLogContainer = $("history-log");
const MAX_HISTORY = 30;

function addLogEntry(textLine) {
  const stamp = new Date().toLocaleTimeString();
  historyItems.unshift({ text: textLine, when: stamp });
  renderHistory();
  drawHistoryChart();
}

function renderHistory() {
  const filter = $("history-search").value || "";
  window.ZerashHistoryRenderer.renderHistoryEntries(
    historyLogContainer,
    historyItems,
    filter,
    MAX_HISTORY
  );
}

$("history-search").addEventListener("input", renderHistory);
$("history-clear").addEventListener("click", () => {
  historyItems.length = 0;
  renderHistory(); drawHistoryChart();
  toast("History cleared");
});
$("history-undo").addEventListener("click", () => {
  if (!historyItems.length) return toast("Nothing to undo");
  historyItems.shift(); renderHistory(); drawHistoryChart();
  toast("Removed last entry");
});
$("history-export").addEventListener("click", () => {
  if (!historyItems.length) return toast("Nothing to export");
  const rows = [["Timestamp", "Entry"], ...historyItems.map(h => [h.when, h.text.replace(/"/g, '""')])];
  const csv = rows.map(r => r.map(c => `"${c}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "earl-history.csv"; a.click();
  URL.revokeObjectURL(url);
  toast("Exported CSV");
});

// Copy buttons on result boxes
document.querySelectorAll(".result-box").forEach(box => {
  const btn = document.createElement("button");
  btn.className = "small copy-btn";
  btn.textContent = "📋";
  btn.title = "Copy";
  btn.addEventListener("click", () => {
    const text = box.textContent.replace("📋", "").trim();
    navigator.clipboard.writeText(text).then(() => toast("Copied!")).catch(() => toast("Copy failed"));
  });
  box.appendChild(btn);
});

// Voice input — converts spoken number words into numeric characters.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

function spokenNumberToDigits(transcript) {
  const small = {
    zero:0, oh:0, o:0, one:1, two:2, three:3, four:4, five:5, six:6,
    seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13,
    fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19
  };
  const tens = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };
  const scales = { thousand:1000, million:1000000, billion:1000000000 };
  const words = String(transcript || "").toLowerCase()
    .replace(/-/g, " ").replace(/,/g, " ").replace(/\band\b/g, " ")
    .replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return "";

  const decimalAt = words.findIndex(w => w === "point" || w === "decimal");
  const integerWords = decimalAt < 0 ? words : words.slice(0, decimalAt);
  const decimalWords = decimalAt < 0 ? [] : words.slice(decimalAt + 1);
  const negative = integerWords[0] === "minus" || integerWords[0] === "negative";
  const clean = negative || integerWords[0] === "plus" ? integerWords.slice(1) : integerWords;
  const isDigitWord = w => /^\d$/.test(w) || (Object.prototype.hasOwnProperty.call(small, w) && small[w] < 10);

  let integer = "";
  if (clean.length > 1 && clean.every(isDigitWord)) {
    integer = clean.map(w => /^\d$/.test(w) ? w : String(small[w])).join("");
  } else {
    let current = 0, total = 0, found = false;
    for (const word of clean) {
      if (/^\d+$/.test(word)) { current += Number(word); found = true; }
      else if (Object.prototype.hasOwnProperty.call(small, word)) { current += small[word]; found = true; }
      else if (Object.prototype.hasOwnProperty.call(tens, word)) { current += tens[word]; found = true; }
      else if (word === "hundred") { current = (current || 1) * 100; found = true; }
      else if (Object.prototype.hasOwnProperty.call(scales, word)) {
        total += (current || 1) * scales[word]; current = 0; found = true;
      } else if (word !== "minus" && word !== "negative" && word !== "plus") {
        return String(transcript).replace(/[^\d.\-+*/ ]/g, "").trim();
      }
    }
    integer = found ? String(total + current) : "";
  }

  const fraction = decimalAt < 0 ? "" : decimalWords.map(w =>
    /^\d$/.test(w) ? w :
    (Object.prototype.hasOwnProperty.call(small, w) && small[w] < 10 ? String(small[w]) : "")
  ).join("");
  if (!integer && decimalAt < 0) return String(transcript).replace(/[^\d.\-+*/ ]/g, "").trim();
  return (negative ? "-" : integerWords[0] === "plus" ? "+" : "") +
    (integer || "0") + (decimalAt >= 0 ? "." + fraction : "");
}

if (SR) {
  let activeRecognition = null;
  document.querySelectorAll("input[type=text],input[type=number]").forEach(inp => {
    const mic = document.createElement("button");
    mic.className = "mic-btn small";
    mic.textContent = "🎤";
    mic.title = "Speak numbers into this field";
    mic.setAttribute("aria-label", "Voice input");
    mic.setAttribute("aria-pressed", "false");
    mic.type = "button";
    mic.style.margin = "0 0 0 4px";
    inp.parentNode.insertBefore(mic, inp.nextSibling);

    mic.addEventListener("click", () => {
      if (!window.isSecureContext) { toast("Voice input requires HTTPS or localhost"); return; }
      if (activeRecognition) { activeRecognition.stop(); activeRecognition = null; }

      const rec = new SR();
      activeRecognition = rec;
      rec.lang = "en-GB";
      rec.interimResults = true;
      rec.continuous = false;
      mic.textContent = "●";
      mic.classList.add("is-listening");
      mic.setAttribute("aria-pressed", "true");
      mic.title = "Listening… click to stop";
      toast("Listening… speak the number");

      rec.onresult = event => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) transcript += event.results[i][0].transcript + " ";
        const spoken = spokenNumberToDigits(transcript);
        if (spoken) {
          inp.value = spoken;
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
      };
      rec.onerror = event => {
        if (event.error !== "no-speech" && event.error !== "aborted") {
          toast(event.error === "not-allowed" ? "Allow microphone access in your browser" : "Voice input error: " + event.error);
        }
      };
      rec.onend = () => {
        if (activeRecognition === rec) activeRecognition = null;
        mic.textContent = "🎤";
        mic.title = "Speak numbers into this field";
        mic.classList.remove("is-listening");
        mic.setAttribute("aria-pressed", "false");
        inp.dispatchEvent(new Event("change", { bubbles: true }));
      };
      try { rec.start(); }
      catch (error) {
        activeRecognition = null;
        mic.textContent = "🎤";
        mic.classList.remove("is-listening");
        mic.setAttribute("aria-pressed", "false");
        toast("Could not start microphone. Try again.");
      }
    });
  });
} else {
  console.info("Voice input is unavailable: this browser does not support SpeechRecognition.");
}

// Clear buttons (×) on inputs
document.querySelectorAll("input[type=text],input[type=number],input[type=date]").forEach(inp => {
  if (inp.dataset.noClear) return;
  const wrap = document.createElement("div");
  wrap.className = "input-row";
  inp.parentNode.insertBefore(wrap, inp);
  wrap.appendChild(inp);
  const x = document.createElement("button");
  x.type = "button"; x.className = "clear-x"; x.textContent = "×"; x.title = "Clear";
  wrap.appendChild(x);
  x.addEventListener("click", () => {
    inp.value = "";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
});

// ============================================================
// THEME / ACCENT / DENSITY / MOTION
// ============================================================
const themeToggle = $("theme-toggle");
if (!localStorage.getItem("theme") && window.matchMedia("(prefers-color-scheme: dark)").matches) {
  document.documentElement.setAttribute("data-theme", "dark");
}
document.documentElement.setAttribute("data-theme", localStorage.getItem("theme") || "dark");
document.documentElement.setAttribute("data-accent", localStorage.getItem("accent") || "blue");
document.documentElement.setAttribute("data-density", localStorage.getItem("density") || "comfortable");
document.documentElement.setAttribute("data-reduce-motion", localStorage.getItem("motion") || "false");

themeToggle.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
});
$("accent-cycle").addEventListener("click", () => {
  const order = ["blue", "green", "purple", "orange"];
  const cur = document.documentElement.getAttribute("data-accent") || "blue";
  const next = order[(order.indexOf(cur) + 1) % order.length];
  document.documentElement.setAttribute("data-accent", next);
  localStorage.setItem("accent", next);
  toast("Accent: " + next);
});
$("density-toggle").addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-density");
  const next = cur === "compact" ? "comfortable" : "compact";
  document.documentElement.setAttribute("data-density", next);
  localStorage.setItem("density", next);
});
$("motion-toggle").addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-reduce-motion") === "true";
  const next = cur ? "false" : "true";
  document.documentElement.setAttribute("data-reduce-motion", next);
  localStorage.setItem("motion", next);
});

// ============================================================
// KEYBOARD SHORTCUTS
// ============================================================
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) active.value = "";
  }
  if (e.key === "Enter" && e.target.tagName === "INPUT") {
    const panel = e.target.closest(".module-panel");
    const btn = panel && panel.querySelector("button:not(.small):not(.ghost)");
    if (btn) btn.click();
  }
  if (e.ctrlKey && e.key.toLowerCase() === "h") {
    e.preventDefault();
    $("history-search").focus();
  }
});

// ============================================================
// MODULE SELECTOR
// ============================================================
const panels = {};
document.querySelectorAll(".module-panel").forEach(p => panels[p.id.replace("panel-", "")] = p);
$("module-select").addEventListener("change", e => {
  Object.values(panels).forEach(p => p.classList.remove("active"));
  const target = panels[e.target.value];
  if (target) target.classList.add("active");
});

// ============================================================
// 1. BASIC + LIVE CALC
// ============================================================
function computeBasic() {
  const a = num("calc-num1"), b = num("calc-num2");
  const op = $("calc-operation").value;
  const out = $("calc-result");
  if (![a,b].every(Number.isFinite)) { out.textContent = "Enter two valid numbers."; return null; }
  let r, sign;
  if (op === "add") { r = a + b; sign = "+"; }
  else if (op === "subtract") { r = a - b; sign = "−"; }
  else if (op === "multiply") { r = a * b; sign = "×"; }
  else {
    if (b === 0) { out.textContent = "Cannot divide by 0"; return null; }
    r = a / b; sign = "÷";
  }
  if (!Number.isFinite(r)) { out.textContent = "Result exceeds the supported numeric range."; return null; }
  out.textContent = "Answer: " + round(r);
  return `${a} ${sign} ${b} = ${round(r)}`;
}
["calc-num1","calc-num2","calc-operation"].forEach(id => $(id).addEventListener("input", computeBasic));
$("calc-btn").addEventListener("click", () => { const l = computeBasic(); if (l) addLogEntry(l); });

// ============================================================
// 2. EXPRESSION PARSER
// ============================================================
$("expr-btn").addEventListener("click", () => {
  const out = $("expr-result");
  try {
    const v = evaluateExpression($("expr-input").value);
    out.textContent = "= " + round(v);
    addLogEntry(`= ${round(v)}   [${$("expr-input").value}]`);
  } catch (err) { out.textContent = "Error: " + err.message; }
});

// ============================================================
// 3. SCIENTIFIC
// ============================================================
const angleMode = $("angle-mode");
function toRad(v) {
  const m = angleMode.value;
  if (m === "rad") return v;
  if (m === "grad") return v * Math.PI / 200;
  return v * Math.PI / 180;
}
function fromRad(v) {
  const m = angleMode.value;
  if (m === "rad") return v;
  if (m === "grad") return v * 200 / Math.PI;
  return v * 180 / Math.PI;
}
function factorial(n) { return window.ZerashMathCore.factorial(n); }
function nCr(n, r) { return window.ZerashMathCore.combinations(n, r); }
function nPr(n, r) { return window.ZerashMathCore.permutations(n, r); }

$("sci-btn").addEventListener("click", () => {
  const x = num("sci-x"), y = num("sci-y");
  const out = $("sci-result");
  const op = $("sci-operation").value;
  let r, desc;
  try {
    requireValues([x], ["x"]);
    if (["pow","nCr","nPr"].includes(op)) requireValues([y], ["y"]);
    if (["asin","acos"].includes(op) && (x < -1 || x > 1)) throw new Error("x must be between -1 and 1.");
    if (op === "fact" && (!Number.isInteger(x) || x < 0 || x > 170)) throw new Error("Factorial requires a whole number from 0 to 170.");
    if (["nCr","nPr"].includes(op) && (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || y > x || x > 170)) throw new Error("Use whole numbers with 0 ≤ y ≤ x ≤ 170.");
    switch (op) {
      case "sin": r = Math.sin(toRad(x)); desc = `sin(${x})`; break;
      case "cos": r = Math.cos(toRad(x)); desc = `cos(${x})`; break;
      case "tan": {
        const radians = toRad(x);
        if (Math.abs(Math.cos(radians)) < 1e-12) {
          throw new Error("Tangent is undefined at this angle.");
        }
        r = Math.tan(radians); desc = `tan(${x})`; break;
      }
      case "asin": r = fromRad(Math.asin(x)); desc = `asin(${x})`; break;
      case "acos": r = fromRad(Math.acos(x)); desc = `acos(${x})`; break;
      case "atan": r = fromRad(Math.atan(x)); desc = `atan(${x})`; break;
      case "log": if (x <= 0) throw new Error("x must be > 0"); r = Math.log(x); desc = `ln(${x})`; break;
      case "log10": if (x <= 0) throw new Error("x must be > 0"); r = Math.log10(x); desc = `log10(${x})`; break;
      case "pow": r = Math.pow(x, y); desc = `${x}^${y}`; break;
      case "sqrt": if (x < 0) throw new Error("x must be ≥ 0"); r = Math.sqrt(x); desc = `√${x}`; break;
      case "fact": r = factorial(x); desc = `${x}!`; break;
      case "nCr": r = nCr(x, y); desc = `${x}C${y}`; break;
      case "nPr": r = nPr(x, y); desc = `${x}P${y}`; break;
    }
    if (!isFinite(r) || isNaN(r)) throw new Error("Invalid result");
    out.textContent = `${desc} = ${round(r)}`;
    addLogEntry(`🔬 ${desc} = ${round(r)}`);
  } catch (err) { out.textContent = "Error: " + err.message; }
});

const CONSTANTS = { pi: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, c: 299792458, g: 9.80665, avogadro: 6.02214076e23 };
document.querySelectorAll("[data-const]").forEach(btn => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.const;
    $("const-result").textContent = `${key} = ${CONSTANTS[key]}`;
    const expr = $("expr-input");
    expr.value = (expr.value || "") + CONSTANTS[key];
  });
});

// ============================================================
// 4. STATISTICS
// ============================================================
$("stat-btn").addEventListener("click", () => {
  const raw = $("stat-input").value;
  const tokens = raw.trim() ? raw.trim().split(/[\s,;\n]+/) : [];
  const data = tokens.map(Number);
  if (!data.length || data.some(n => !Number.isFinite(n))) return $("stat-result").textContent = "Enter only valid finite numbers, separated by spaces or commas.";
  if (data.length > 10000) return $("stat-result").textContent = "Please limit the dataset to 10,000 values.";
  try {
    const stats = window.ZerashMathCore.statistics(data);
    $("stat-result").textContent =
      `N=${stats.count}\nSum=${round(stats.sum)}\nMean=${round(stats.mean)}\nMedian=${round(stats.median)}\nMode=${stats.mode}\n` +
      `Population Var=${round(stats.variance)}\nPopulation Std=${round(stats.standardDeviation)}\nSample Var=${stats.sampleVariance === null ? "N/A (n<2)" : round(stats.sampleVariance)}\nSample Std=${stats.sampleStandardDeviation === null ? "N/A (n<2)" : round(stats.sampleStandardDeviation)}\nMin=${stats.min}  Max=${stats.max}  Range=${round(stats.range)}`;
    addLogEntry(`📈 Stats: N=${stats.count}, mean=${round(stats.mean)}, σ=${round(stats.standardDeviation)}`);
    drawBarChart("stat-chart", data);
  } catch (error) {
    $("stat-result").textContent = "Error: " + error.message;
  }
});

function drawBarChart(canvasId, values) {
  const c = $(canvasId); if (!c) return;
  const ctx = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth, H = c.clientHeight;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  if (!values.length) return;
  const pad = 20;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min;
  if (span === 0) return;
  const innerH = H - pad * 2;
  const baseline = pad + (max / span) * innerH;
  const yFor = value => pad + ((max - value) / span) * innerH;
  const bw = (W - pad * 2) / values.length;
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent") || "#007bff";
  values.forEach((value, i) => {
    const y = yFor(value);
    ctx.fillRect(pad + i * bw, Math.min(baseline, y), bw * 0.8, Math.abs(baseline - y));
  });
}

// ============================================================
// 5. MATRIX
// ============================================================
$("matrix-op").addEventListener("change", e => {
  $("matrix-b-wrap").style.display = e.target.value === "mul22" ? "block" : "none";
});
$("matrix-btn").addEventListener("click", () => {
  const op = $("matrix-op").value;
  const ids = op === "det2" ? ["m00","m01","m10","m11"] : op === "det3" ? ["m00","m01","m02","m10","m11","m12","m20","m21","m22"] : ["m00","m01","m10","m11","n00","n01","n10","n11"];
  const v = id => num(id);
  let out;
  try {
    requireValues(ids.map(num), ids);
    if (op === "det2") out = `det(A) = ${window.ZerashMatrixAnalysis.det2([v("m00"),v("m01"),v("m10"),v("m11")])}`;
    else if (op === "det3") {
      const values=["m00","m01","m02","m10","m11","m12","m20","m21","m22"].map(v);
      out = `det(A) = ${window.ZerashMatrixAnalysis.det3(values)}`;
    } else {
      const A=[v("m00"),v("m01"),v("m10"),v("m11")], B=[v("n00"),v("n01"),v("n10"),v("n11")];
      const C=window.ZerashMatrixAnalysis.multiply2(A,B);
      out = `A×B = [[${C[0]}, ${C[1]}], [${C[2]}, ${C[3]}]]`;
    }
    if (op === "mul22") {
      const values = out.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) || [];
      if (values.length !== 4 || values.some(value => !Number.isFinite(Number(value)))) {
        throw new Error("Matrix result exceeds the supported numeric range.");
      }
    } else if (!Number.isFinite(Number(out.split(" = ").pop()))) {
      throw new Error("Matrix result exceeds the supported numeric range.");
    }
    $("matrix-result").textContent = out;
    addLogEntry("🔢 " + out);
  } catch (err) { $("matrix-result").textContent = "Error: " + err.message; }
});

// ============================================================
// 6. BASE + BITWISE
// ============================================================
$("base-convert").addEventListener("click", () => {
  const from = parseInt($("base-from").value, 10);
  const raw = $("base-input").value.trim();
  const out = $("base-result");
  try {
    if (!raw || ![2,8,10,16].includes(from)) throw new Error("Choose a supported base and enter a value.");
    const validDigits = from === 2 ? /^[01]+$/ : from === 8 ? /^[0-7]+$/ : from === 10 ? /^\d+$/ : /^[0-9a-f]+$/i;
    if (!validDigits.test(raw)) throw new Error("The value contains digits not valid for base " + from);
    const dec = parseInt(raw, from);
    if (!Number.isSafeInteger(dec)) throw new Error("Value exceeds the safe integer range.");
    out.textContent = `Decimal: ${dec}\nBinary:  ${dec.toString(2)}\nOctal:   ${dec.toString(8)}\nHexadecimal: ${dec.toString(16).toUpperCase()}`;
    addLogEntry(`💻 Base${from} ${raw} → dec ${dec}`);
  } catch (err) { out.textContent = "Error: " + err.message; }
});
$("bit-btn").addEventListener("click", () => {
  const a = integer("bit-a"), b = integer("bit-b");
  const op = $("bit-op").value;
  let r;
  if (![a,b].every(Number.isSafeInteger) || a < -2147483648 || a > 4294967295 ||
      (op !== "not" && (b < -2147483648 || b > 4294967295)) ||
      (["shl","shr"].includes(op) && (b < 0 || b > 31))) {
    $("bit-result").textContent = "Enter valid 32-bit integers; shift counts must be 0–31.";
    return;
  }
  switch (op) {
    case "and": r = a & b; break;
    case "or":  r = a | b; break;
    case "xor": r = a ^ b; break;
    case "not": r = ~a; break;
    case "shl": r = a << b; break;
    case "shr": r = a >> b; break;
  }
  $("bit-result").textContent = `= ${r}  (bin ${r.toString(2)})`;
  addLogEntry(`💻 Bitwise ${op}: ${r}`);
});

// ============================================================
// 7. CURRENCY
// ============================================================
let currencyRequestId = 0;
const MAX_CACHED_RATE_AGE_MS = 48 * 60 * 60 * 1000;
$("convert-btn").addEventListener("click", () => {
  const requestId = ++currencyRequestId;
  const amount = num("currency-amount");
  const dir = $("currency-direction").value;
  const box = $("converter-result");
  if (isNaN(amount) || amount <= 0) { box.textContent = "Enter a valid amount."; return; }
  const [from, to] = dir.split("-");
  box.innerHTML = `<span class="skeleton"></span> fetching…`;
  fetch(`https://open.er-api.com/v6/latest/${from}`)
    .then(r => { if (!r.ok) throw new Error("Network error"); return r.json(); })
    .then(d => {
      if (d.result !== "success" || !d.rates) throw new Error("Exchange-rate provider did not return a successful rates response.");
      const rate = Number(d.rates[to]);
      if (!Number.isFinite(rate) || rate <= 0) throw new Error("A valid exchange rate is unavailable.");
      const out = amount * rate;
      if (!Number.isFinite(out)) throw new Error("Converted amount exceeds the supported numeric range.");
      const fetchedAt = Date.now();
      if (requestId !== currencyRequestId) return;
      const providerUpdatedAt = Date.parse(d.time_last_update_utc || "");
      const updateLabel = Number.isFinite(providerUpdatedAt)
        ? `provider update ${new Date(providerUpdatedAt).toLocaleString()}`
        : "provider update time unavailable";
      box.textContent = `${out.toFixed(2)} ${to} · indicative rate · ${updateLabel}`;
      addLogEntry(`💱 ${amount} ${from} = ${out.toFixed(2)} ${to}`);
      if (Number.isFinite(providerUpdatedAt)) {
        localStorage.setItem("rate_" + dir, JSON.stringify({ rate, fetchedAt, providerUpdatedAt }));
      } else {
        localStorage.removeItem("rate_" + dir);
      }
    })
    .catch(err => {
      if (requestId !== currencyRequestId) return;
      const raw = localStorage.getItem("rate_" + dir);
      let cached = null;
      try { cached = raw ? JSON.parse(raw) : null; } catch { cached = null; }
      const rate = Number(cached && cached.rate);
      const providerUpdatedAt = Number(cached && cached.providerUpdatedAt);
      const ageMs = Date.now() - providerUpdatedAt;
      const cacheValid = Number.isFinite(rate) && rate > 0 && Number.isFinite(providerUpdatedAt) &&
        providerUpdatedAt > 0 && ageMs >= 0 && ageMs <= MAX_CACHED_RATE_AGE_MS;
      if (cacheValid) {
        box.textContent = `${(amount * rate).toFixed(2)} ${to} · cached indicative rate, provider updated ${Math.floor(ageMs / 60000)} min ago · live refresh failed`;
      } else {
        box.textContent = "Live rate unavailable: " + err.message +
          (cached ? ". Cached rate has no valid provider update time or is older than 48 hours, so it was not used." : ". No cached rate is available.");
      }
    });
});

// ============================================================
// 8. CRYPTO
// ============================================================
$("crypto-btn").addEventListener("click", () => {
  const coin = $("crypto-coin").value, vs = $("crypto-vs").value;
  const box = $("crypto-result");
  box.innerHTML = `<span class="skeleton"></span>`;
  fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(coin)}&vs_currencies=${encodeURIComponent(vs)}`)
    .then(r => { if (!r.ok) throw new Error("Price provider returned HTTP " + r.status); return r.json(); })
    .then(d => {
      const price = Number(d && d[coin] && d[coin][vs]);
      if (!Number.isFinite(price) || price <= 0) throw new Error("A valid market price is unavailable.");
      box.textContent = `1 ${coin.toUpperCase()} = ${price.toLocaleString()} ${vs.toUpperCase()} · indicative quote`;
      addLogEntry(`🪙 ${coin} = ${price} ${vs.toUpperCase()}`);
    })
    .catch(err => {
      box.textContent = "Live crypto price unavailable: " + err.message + ". No sample price is substituted.";
    });
});

// ============================================================
// 9. ELECTRICAL
// ============================================================
const elecHints = {
  voltage: ["Current (A)", "Resistance (Ω)", "—"],
  current: ["Voltage (V)", "Resistance (Ω)", "—"],
  resistance: ["Voltage (V)", "Current (A)", "—"],
  power: ["Voltage (V)", "Current (A)", "—"],
  threephase: ["Line Voltage (V)", "Line Current (A)", "Power Factor (0-1)"],
  divider: ["Vin", "R1", "R2"],
  battery: ["Capacity (mAh)", "Load (mA)", "—"],
  led: ["Supply (V)", "LED Vf (V)", "Current (mA)"],
  rc: ["Resistance (Ω)", "Capacitance (F)", "—"]
};
$("ohm-mode").addEventListener("change", e => {
  const h = elecHints[e.target.value];
  $("elec-a").placeholder = h[0]; $("elec-b").placeholder = h[1]; $("elec-c").placeholder = h[2];
});
$("ohm-mode").dispatchEvent(new Event("change"));

$("elec-btn").addEventListener("click", () => {
  const mode = $("ohm-mode").value;
  const a = num("elec-a"), b = num("elec-b"), c = num("elec-c");
  const out = $("elec-result");
  let desc;
  try {
    const required = { voltage:[a,b], current:[a,b], resistance:[a,b], power:[a,b], threephase:[a,b,c], divider:[a,b,c], battery:[a,b], led:[a,b,c], rc:[a,b] }[mode];
    if (!required) throw new Error("Choose a valid electrical calculation.");
    requireValues(required, ["first value","second value","third value"]);
    if (["current","resistance","battery","rc"].includes(mode) && b === 0) throw new Error("The divisor or load value must be greater than zero.");
    if (mode === "threephase" && (a < 0 || b < 0 || c < 0 || c > 1)) throw new Error("Line voltage and current must be non-negative; power factor must be between 0 and 1.");
    if (mode === "divider" && (b <= 0 || c <= 0)) throw new Error("Both voltage-divider resistances must be greater than zero.");
    if (mode === "rc" && (a <= 0 || b <= 0)) throw new Error("Resistance and capacitance must both be greater than zero.");
    if (mode === "battery" && (a <= 0 || b <= 0)) throw new Error("Capacity and load must be positive.");
    if (mode === "led" && (a <= b || c <= 0)) throw new Error("Supply voltage must exceed LED forward voltage and current must be positive.");
    const calculation = window.ZerashEngineeringAnalysis.electrical(
      mode, a, b, ["threephase","divider","led"].includes(mode) ? c : undefined
    );
    const computed = calculation.value;
    switch (mode) {
      case "voltage": desc = `V = ${a} × ${b} = ${round(computed)} V`; break;
      case "current": desc = `I = ${a}/${b} = ${round(computed)} A`; break;
      case "resistance": desc = `R = ${a}/${b} = ${round(computed)} Ω`; break;
      case "power": desc = `P = ${a} × ${b} = ${round(computed)} W`; break;
      case "threephase": desc = `P = √3 × ${a} × ${b} × ${c} = ${round(computed)} W`; break;
      case "divider": desc = `Vout = ${a} × ${c}/(${b}+${c}) = ${round(computed)} V`; break;
      case "battery": desc = `Life ≈ ${round(computed,2)} h (${round(computed/24,2)} days)`; break;
      case "led": desc = `R = (${a} − ${b})/${c/1000} = ${round(computed)} Ω`; break;
      case "rc": desc = `τ = ${a} × ${b} = ${round(computed)} s`; break;
    }
    out.textContent = desc;
    addLogEntry(`⚡ ${desc}`);
  } catch (err) { out.textContent = "Error: " + err.message; }
});

const COLOR_VALUES = { black:0, brown:1, red:2, orange:3, yellow:4, green:5, blue:6, violet:7, grey:8, white:9 };
["band1","band2","band3"].forEach(id => {
  const sel = $(id);
  Object.keys(COLOR_VALUES).forEach(c => {
    const o = document.createElement("option"); o.value = c; o.textContent = c; sel.appendChild(o);
;  });
  sel.value = id === "band1" ? "brown" : id === "band2" ? "black" : "red";
});
$("resistor-btn").addEventListener("click", () => {
  const v1 = COLOR_VALUES[$("band1").value], v2 = COLOR_VALUES[$("band2").value], mult = Math.pow(10, COLOR_VALUES[$("band3").value]);
  const ohm = (v1 * 10 + v2) * mult;
  $("resistor-result").textContent = `R = ${ohm} Ω  (${ohm >= 1000 ? (ohm/1000)+" kΩ" : ohm+" Ω"})`;
  addLogEntry(`⚡ Resistor = ${ohm} Ω`);
});

// ============================================================
// 10. FINANCE + AMORTIZATION (ENHANCED)
// ============================================================
const finHints = {
  compound: "A = P(1 + r/n)^(nt)  →  P, r (decimal), n, t (years)",
  loan:     "Fixed-rate monthly repayment estimate → P, monthly rate (decimal), n payments; excludes fees/variable rates",
  inflation:"Future = P × (1 + r)^n  →  P, annual rate, years",
  amort:    "Searchable schedule: P, monthly rate, n payments",
  fire:     "Years to target: current P, monthly rate, monthly contribution"
};
$("fin-mode").addEventListener("change", e => {
  $("fin-hint").textContent = finHints[e.target.value];
  $("amort-container").innerHTML = "";
  $("amort-ui").style.display = e.target.value === "amort" ? "block" : "none";
});
$("fin-hint").textContent = finHints["compound"];

// Amortization state
let amortState = {
  rows: [],
  filtered: [],
  page: 1,
  perPage: 25,
  sort: "asc",
  range: "all",
  search: ""
};

function buildAmortRows(P, rate, n) {
  const denominator = rate === 0 ? 1 : -Math.expm1(-n * Math.log1p(rate));
  const M = rate === 0 ? P / n : P * rate / denominator;
  if (!Number.isFinite(M)) throw new Error("Unable to calculate a finite payment for these inputs.");
  // Build the displayed schedule in integer cents so displayed principal,
  // interest and balances reconcile exactly to the displayed opening principal.
  const openingCents = Math.round(P * 100);
  const paymentCents = Math.round(M * 100);
  if (!Number.isSafeInteger(openingCents) || !Number.isSafeInteger(paymentCents)) {
    throw new Error("The displayed amortization schedule supports amounts up to the safe cent-precision range.");
  }
  let balanceCents = openingCents;
  const rows = [];
  for (let i = 1; i <= n; i++) {
    const interestCents = Math.round((balanceCents / 100) * rate * 100);
    const principalCents = i === n ? balanceCents : paymentCents - interestCents;
    if (principalCents <= 0 || !Number.isSafeInteger(interestCents)) {
      throw new Error("The rounded payment cannot reduce the balance; review the rate and term.");
    }
    balanceCents = Math.max(0, balanceCents - principalCents);
    if (![interestCents, principalCents, balanceCents].every(Number.isSafeInteger)) {
      throw new Error("Amortization schedule exceeds the supported numeric range.");
    }
    rows.push({
      n: i,
      interest: interestCents / 100,
      principal: principalCents / 100,
      balance: balanceCents / 100
    });
  }
  return { rows, monthlyPayment: paymentCents / 100 };
}

function renderAmortUI() {
  const ui = $("amort-ui");
  const table = $("amort-table");
  const summary = $("amort-summary");

  let rows = amortState.rows.slice();
  if (amortState.range !== "all") {
    const map = { year1: 12, year2: 24, year3: 36, year5: 60, year10: 120 };
    rows = rows.slice(0, map[amortState.range] || rows.length);
  }

  if (amortState.search) {
    const q = amortState.search.toLowerCase();
    rows = rows.filter(r =>
      String(r.n).includes(q) ||
      String(r.interest).includes(q) ||
      String(r.principal).includes(q) ||
      String(r.balance).includes(q)
    );
  }

  switch (amortState.sort) {
    case "asc":      rows.sort((a, b) => a.n - b.n); break;
    case "desc":     rows.sort((a, b) => b.n - a.n); break;
    case "int-desc": rows.sort((a, b) => b.interest - a.interest); break;
    case "pri-desc": rows.sort((a, b) => b.principal - a.principal); break;
    case "bal-desc": rows.sort((a, b) => b.balance - a.balance); break;
  }

  amortState.filtered = rows;

  const totalInterest = amortState.rows.reduce((s, r) => s + r.interest, 0);
  const totalPrincipal = amortState.rows.reduce((s, r) => s + r.principal, 0);
  const totalPaid = totalInterest + totalPrincipal;
  summary.innerHTML = `
    <div>Total Interest<strong>${totalInterest.toFixed(2)}</strong></div>
    <div>Total Principal<strong>${totalPrincipal.toFixed(2)}</strong></div>
    <div>Total Paid<strong>${totalPaid.toFixed(2)}</strong></div>
  `;

  const totalPages = Math.max(1, Math.ceil(rows.length / amortState.perPage));
  if (amortState.page > totalPages) amortState.page = totalPages;
  const start = (amortState.page - 1) * amortState.perPage;
  const pageRows = rows.slice(start, start + amortState.perPage);

  table.innerHTML = "";
  const header = document.createElement("tr");
  ["#", "Interest", "Principal", "Balance"].forEach(h => {
    const th = document.createElement("th");
    th.textContent = h;
    header.appendChild(th);
  });
  table.appendChild(header);

  pageRows.forEach(r => {
    const tr = document.createElement("tr");
    [r.n, r.interest.toFixed(2), r.principal.toFixed(2), r.balance.toFixed(2)].forEach(cell => {
      const td = document.createElement("td");
      td.textContent = cell;
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });

  $("amort-page-label").textContent = `Page ${amortState.page} / ${totalPages}  (${rows.length} rows)`;
  ui.style.display = "block";
}

// Amortization controls
$("amort-search").addEventListener("input", e => {
  amortState.search = e.target.value.trim();
  amortState.page = 1;
  renderAmortUI();
});
$("amort-range").addEventListener("change", e => {
  amortState.range = e.target.value;
  amortState.page = 1;
  renderAmortUI();
});
$("amort-sort").addEventListener("change", e => {
  amortState.sort = e.target.value;
  amortState.page = 1;
  renderAmortUI();
});
$("amort-prev").addEventListener("click", () => {
  if (amortState.page > 1) { amortState.page--; renderAmortUI(); }
});
$("amort-next").addEventListener("click", () => {
  const totalPages = Math.max(1, Math.ceil(amortState.filtered.length / amortState.perPage));
  if (amortState.page < totalPages) { amortState.page++; renderAmortUI(); }
});
$("amort-reset").addEventListener("click", () => {
  amortState.page = 1;
  amortState.sort = "asc";
  amortState.range = "all";
  amortState.search = "";
  $("amort-search").value = "";
  $("amort-range").value = "all";
  $("amort-sort").value = "asc";
  renderAmortUI();
});

$("amort-export").addEventListener("click", () => {
  if (!amortState.filtered.length) return toast("Nothing to export");
  const rows = [
    ["#", "Interest", "Principal", "Balance"],
    ...amortState.filtered.map(r => [r.n, r.interest.toFixed(2), r.principal.toFixed(2), r.balance.toFixed(2)])
  ];
  const csv = rows.map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "amortization.csv";
  a.click();
  URL.revokeObjectURL(url);
  toast("Exported amortization CSV");
});

// Main finance calculator
$("fin-btn").addEventListener("click", () => {
  const mode = $("fin-mode").value;
  const p = num("fin-p"), r = num("fin-r"), n = num("fin-n"), t = num("fin-t");
  const out = $("fin-result");
  $("amort-container").innerHTML = "";
  let desc;
  try {
    if (mode === "compound") {
      requireValues([p,r,n,t], ["P","rate","compounds per year","years"]);
      if (p <= 0 || r < 0 || n <= 0 || !Number.isInteger(n) || t < 0) throw new Error("P and n must be positive; rate and years cannot be negative; n must be a whole number.");
      const A = p * Math.pow(1 + r/n, n*t);
      if (!Number.isFinite(A)) throw new Error("Result exceeds the supported numeric range.");
      desc = `A = ${round(A,2)}`;
      drawGrowthChart(p, r, n, t);
      $("amort-ui").style.display = "none";
    } else if (mode === "loan") {
      requireValues([p,r,n], ["principal","monthly rate","payments"]);
      if (p <= 0 || r < 0 || n <= 0 || !Number.isInteger(n) || n > 1200) throw new Error("Use positive principal, non-negative rate, and 1–1,200 whole payments.");
      const denominator = r === 0 ? 1 : -Math.expm1(-n * Math.log1p(r));
      const M = r === 0 ? p / n : p * r / denominator;
      if (!Number.isFinite(M)) throw new Error("Result exceeds the supported numeric range.");
      desc = `Monthly payment = ${round(M,2)}`;
      $("amort-ui").style.display = "none";
    } else if (mode === "inflation") {
      requireValues([p,r,n], ["principal","rate","years"]);
      if (p <= 0 || r <= -1 || n < 0) throw new Error("Principal must be positive, rate must exceed -1, and years cannot be negative.");
      const adjusted = p * Math.pow(1+r, n);
      if (!Number.isFinite(adjusted)) throw new Error("Result exceeds the supported numeric range.");
      desc = `Adjusted = ${round(adjusted, 2)}`;
      $("amort-ui").style.display = "none";
    } else if (mode === "amort") {
      requireValues([p,r,n], ["principal","monthly rate","payments"]);
      if (p <= 0 || r < 0 || n <= 0 || !Number.isInteger(n) || n > 1200) throw new Error("Use positive principal, non-negative rate, and 1–1,200 whole payments.");
      const result = buildAmortRows(p, r, n);
      amortState.rows = result.rows;
      amortState.filtered = result.rows;
      amortState.page = 1;
      amortState.sort = "asc";
      amortState.range = "all";
      amortState.search = "";
      $("amort-search").value = "";
      $("amort-range").value = "all";
      $("amort-sort").value = "asc";
      renderAmortUI();
      desc = `Monthly payment = ${round(result.monthlyPayment,2)}   (searchable below)`;
    } else if (mode === "fire") {
      const target = t;
      requireValues([p,r,n,target], ["current balance","monthly rate","monthly contribution","target"]);
      const projection = window.ZerashFinancialAnalysis.fire(p,r,n,target,1200);
      desc = projection.reached
        ? `Reached target in ${projection.months} months (${projection.years.toFixed(1)} years); projected balance ${round(projection.projectedBalance,2)}`
        : `Target not reached within 100 years; projected balance ${round(projection.projectedBalance,2)}`;
      $("amort-ui").style.display = "none";
    }
    out.textContent = desc;
    addLogEntry(`💰 ${desc}`);
  } catch (err) { out.textContent = "Error: " + err.message; }
});

function drawGrowthChart(p, r, n, t) {
  const c = $("fin-chart"); if (!c) return;
  const ctx = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth, H = c.clientHeight;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  const steps = Math.max(10, Math.min(600, Math.floor(t * 12)));
  const points = [];
  for (let i = 0; i <= steps; i++) points.push(p * Math.pow(1 + r/n, n*(i/12)));
  const max = Math.max(...points);
  const pad = 12;
  ctx.beginPath();
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent") || "#007bff";
  ctx.lineWidth = 2;
  points.forEach((v, i) => {
    const x = pad + (i / (points.length - 1)) * (W - pad * 2);
    const y = H - pad - (v / max) * (H - pad * 2);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
}

// ============================================================
// 11. ROI / CAGR / BREAK-EVEN
// ============================================================
const roiHints = {
  roi: "ROI = (final − initial)/initial × 100  →  A=initial, B=final",
  cagr: "CAGR = (final/initial)^(1/years) − 1  →  A=initial, B=final, C=years",
  breakeven: "Units = Fixed / (Price − Variable)  →  A=Fixed, B=Price, C=Var",
  tax: "Illustrative two-rate estimate only: A=income, B=rate%, C=threshold, D=rate2% above threshold; not jurisdiction-specific"
};
$("roi-mode").addEventListener("change", e => $("roi-hint").textContent = roiHints[e.target.value]);
$("roi-hint").textContent = roiHints["roi"];

$("roi-btn").addEventListener("click", () => {
  const mode = $("roi-mode").value;
  const a = num("roi-a"), b = num("roi-b"), c = num("roi-c"), d = num("roi-d");
  let desc;
  try {
    if (mode === "roi") {
      requireValues([a,b], ["initial value","final value"]);
      if (a <= 0) throw new Error("Initial investment must be positive.");
      const change = b - a;
      const percent = change / a * 100;
      if (![change, percent].every(Number.isFinite)) throw new Error("Result exceeds the supported numeric range.");
      desc = `ROI = ${round(percent, 2)} %`;
    } else if (mode === "cagr") {
      requireValues([a,b,c], ["initial value","final value","years"]);
      if (a <= 0 || b < 0 || c <= 0) throw new Error("Initial value and years must be positive; final value cannot be negative.");
      const percent = b === 0 ? -100 : Math.expm1((Math.log(b) - Math.log(a)) / c) * 100;
      if (!Number.isFinite(percent)) throw new Error("Result exceeds the supported numeric range.");
      desc = `CAGR = ${round(percent, 2)} %`;
    } else if (mode === "breakeven") {
      requireValues([a,b,c], ["fixed cost","selling price","variable cost"]);
      if (a < 0 || b <= 0 || c < 0 || b <= c) throw new Error("Fixed cost must be non-negative, variable cost cannot be negative, and selling price must exceed variable cost.");
      desc = `Break-even = ${round(a / (b - c), 2)} units`;
    } else if (mode === "tax") {
      requireValues([a,b,c,d], ["income","first tax rate","threshold","second tax rate"]);
      if (a < 0 || c < 0 || b < 0 || b > 100 || d < 0 || d > 100) throw new Error("Income and threshold must be non-negative; tax rates must be 0–100%.");
      const income = a, rate = b/100, threshold = c, rate2 = d/100;
      const tax = income <= threshold ? income * rate : threshold * rate + (income - threshold) * rate2;
      desc = `Tax ≈ ${round(tax, 2)}  (net ${round(income - tax, 2)})`;
    }
    if (/(?:NaN|Infinity)/.test(desc) || !desc) throw new Error("Result exceeds the supported numeric range.");
    $("roi-result").textContent = desc;
    addLogEntry(`📊 ${desc}`);
  } catch (err) { $("roi-result").textContent = "Error: " + err.message; }
});
// ============================================================
// 12. ARCHITECTURAL
// ============================================================
const archHints = {
  pythag: "A, B = lengths in the same unit → hypotenuse C in that unit",
  volume: "A=Length, B=Width, C=Depth (all in metres; output m³)",
  stairs: "A=Total rise, B=Tread depth, C=Max riser (opt, default 190)",
  trapezoid: "A=Parallel sides a,b and perpendicular height (all in metres; output m²)",
  "circle-seg": "A=Radius in metres, B=Central angle in degrees (output m²)",
  heron: "A, B, C = triangle side lengths in metres (output m²)",
  rebar: "A=Diameter (mm), B=Length (m)",
  concrete: "Approx. fixed 1:2:4 mix: A=wet concrete volume (m³), B=must be 7 total parts; uses 1.54 dry-volume factor and assumed bulk densities",
  beam: "Bending-moment estimate only: simply supported; A=centre point load (kN) or full-span UDL (kN/m), B=span (m), C=1 point / 2 UDL; excludes shear, deflection and capacity checks"
};
$("arch-mode").addEventListener("change", e => $("arch-hint").textContent = archHints[e.target.value]);
$("arch-hint").textContent = archHints["pythag"];

$("arch-btn").addEventListener("click", () => {
  const mode = $("arch-mode").value;
  const a = num("arch-a"), b = num("arch-b"), c = num("arch-c");
  let desc;
  try {
    if (mode === "pythag") {
      requireValues([a,b], ["A","B"]);
      if (a < 0 || b < 0) throw new Error("Lengths cannot be negative.");
      desc = `C = √(${a}² + ${b}²) = ${round(Math.hypot(a,b))} (same length unit as inputs)`;
    } else if (mode === "volume") {
      requireValues([a,b,c], ["length","width","depth"]);
      if ([a,b,c].some(v => v <= 0)) throw new Error("Dimensions must be greater than zero.");
      desc = `Volume = ${a} × ${b} × ${c} = ${round(a*b*c, 4)} m³`;
    } else if (mode === "stairs") {
      requireValues([a,b], ["total rise","tread depth"]);
      if (a <= 0 || b <= 0 || (Number.isFinite(c) && c <= 0)) throw new Error("Rise, tread depth and any supplied maximum riser must be positive.");
      const maxRiser = Number.isFinite(c) ? c : 190;
      const risers = Math.ceil(a / maxRiser);
      const actual = a / risers;
      const treads = Math.max(0, risers - 1);
      const run = treads * b;
      desc = `Risers: ${risers} @ ${round(actual,1)} mm; treads: ${treads} @ ${round(b,1)} mm; total horizontal run ≈ ${round(run,0)} mm (preliminary layout estimate only)`;
      if (b < 250) desc += "\\n⚠️ Tread depth is below the calculator's 250 mm screening value; verify local requirements and the complete stair design.";
    } else if (mode === "trapezoid") {
      requireValues([a,b,c], ["side a","side b","height"]);
      if ([a,b,c].some(v => v < 0)) throw new Error("Dimensions cannot be negative.");
      desc = `Area = (${a}+${b})/2 × ${c} = ${round((a+b)/2*c, 4)} m²`;
    } else if (mode === "circle-seg") {
      requireValues([a,b], ["radius","angle"]);
      if (a < 0 || b < 0 || b > 360) throw new Error("Radius must be non-negative and angle must be 0–360 degrees.");
      const rad = b * Math.PI / 180;
      desc = `Segment area = ${round(window.ZerashEngineeringAnalysis.architecture("circle-seg", a, b).value, 4)} m²`;
    } else if (mode === "heron") {
      requireValues([a,b,c], ["side a","side b","side c"]);
      if ([a,b,c].some(v => v <= 0) || a+b <= c || a+c <= b || b+c <= a) throw new Error("Enter positive sides that satisfy the triangle inequality.");
      const ss = (a + b + c) / 2;
      desc = `Area = ${round(window.ZerashEngineeringAnalysis.architecture("heron", a, b, c).value, 4)} m²`;
    } else if (mode === "rebar") {
      requireValues([a,b], ["diameter","length"]);
      if (a <= 0 || b < 0) throw new Error("Diameter must be positive and length cannot be negative.");
      const wPerM = (a*a) / 162;
      desc = `Rebar ⌀${a}mm: ${round(wPerM, 3)} kg/m × ${b}m = ${round(wPerM*b, 3)} kg`;
    } else if (mode === "concrete") {
      requireValues([a], ["volume"]);
      if (a <= 0 || (Number.isFinite(b) && b !== 7)) throw new Error("This estimate uses a fixed 1:2:4 mix, so total ratio parts must be 7.");
      // Approximate material quantities for a fixed 1:2:4 volumetric mix.
      // Convert wet concrete volume to dry constituent volume using a conventional 1.54 factor.
      const dryVolume = a * 1.54;
      const cement = (dryVolume / 7) * 1440;
      const sand = (dryVolume / 7) * 2 * 1600;
      const agg = (dryVolume / 7) * 4 * 1500;
      desc = `For ${a} m³ concrete (1:2:4):\nCement ≈ ${round(cement,0)} kg\nSand ≈ ${round(sand,0)} kg\nAggregate ≈ ${round(agg,0)} kg\nEstimate only; verify mix design and material properties with the project engineer.`;
    } else if (mode === "beam") {
      requireValues([a,b,c], ["load","span","load type"]);
      if (a < 0 || b <= 0 || ![1,2].includes(c)) throw new Error("Load must be non-negative, span positive, and load type must be 1 or 2.");
      const beamEstimate = window.ZerashEngineeringAnalysis.architecture("beam",a,b,c);
      desc = `Max moment M ≈ ${round(beamEstimate.value,3)} kN·m (preliminary estimate only; not a structural design, code check or safety approval)`;
    } else {
      throw new Error("Choose a supported architectural calculation.");
    }
    if (/(?:NaN|Infinity)/.test(desc)) throw new Error("Result exceeds the supported numeric range.");
    $("arch-result").textContent = desc;
    addLogEntry(`📐 ${desc.split("\n")[0]}`);
  } catch (err) { $("arch-result").textContent = "Error: " + err.message; }
});
// ============================================================
// 13. ROOF PITCH
// ============================================================
$("roof-btn").addEventListener("click", () => {
  const rise = num("roof-rise"), run = num("roof-run");
  if (![rise,run].every(Number.isFinite) || rise < 0 || run <= 0) return $("roof-result").textContent = "Enter a non-negative rise and a positive run.";
  const angle = Math.atan(rise / run) * 180 / Math.PI;
  const slope = (rise / run) * 100;
  const rafter = Math.hypot(rise, run);
  if (![angle, slope, rafter].every(Number.isFinite)) return $("roof-result").textContent = "Result exceeds the supported numeric range.";
  const out = `Pitch = ${round(angle,2)}°  |  Slope = ${round(slope,2)}%  |  Rafter length = ${round(rafter,4)}`;
  $("roof-result").textContent = out;
  addLogEntry(`🏠 ${out}`);
});

// ============================================================
// 14. ESTIMATOR
// ============================================================
$("est-btn").addEventListener("click", () => {
  const L = num("est-len"), W = num("est-wid"), C = num("est-cov");
  const coats = $("est-coats").value.trim() === "" ? 2 : num("est-coats");
  if (![L,W,C,coats].every(Number.isFinite) || L <= 0 || W <= 0 || C <= 0 || coats <= 0 || !Number.isInteger(coats) || coats > 100)
    return $("est-result").textContent = "Enter positive dimensions and coverage, and 1–100 whole coats.";
  const area = L * W, total = area * coats, units = Math.ceil(total / C);
  if (![area, total, units].every(Number.isFinite)) {
    $("est-result").textContent = "Estimate exceeds the supported numeric range.";
    return;
  }
  const out = `Area = ${round(area,2)} m² × ${coats} coat(s) = ${round(total,2)} m² → ${units} unit(s) needed`;
  $("est-result").textContent = out;
  addLogEntry(`🎨 ${out}`);
});

// ============================================================
// 15. RANDOM / PASSWORD / DICE
// ============================================================
$("rnd-btn").addEventListener("click", () => {
  const min = integer("rnd-min"), max = integer("rnd-max");
  if (![min,max].every(Number.isSafeInteger) || min >= max || min < -2147483648 || max > 2147483647)
    return $("rnd-result").textContent = "Enter whole-number bounds in the supported 32-bit range, with minimum below maximum.";
  const v = Math.floor(Math.random() * (max - min + 1)) + min;
  $("rnd-result").textContent = `${v}`;
  addLogEntry(`🎲 Random ${min}..${max} → ${v}`);
});
$("pwd-btn").addEventListener("click", () => {
  const len = integer("pwd-len"), count = integer("pwd-count");
  if (!Number.isSafeInteger(len) || len < 8 || len > 128 || !Number.isSafeInteger(count) || count < 1 || count > 20) {
    $("pwd-result").textContent = "Choose a password length of 8–128 and a count of 1–20.";
    return;
  }
  let pool = "";
  if ($("pwd-upper").checked) pool += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if ($("pwd-lower").checked) pool += "abcdefghijklmnopqrstuvwxyz";
  if ($("pwd-num").checked)   pool += "0123456789";
  if ($("pwd-sym").checked)   pool += "!@#$%^&*()-_=+[]{}<>?";
  if (!pool) return $("pwd-result").textContent = "Select at least one character set";
  const out = [];
  for (let i = 0; i < count; i++) {
    let pwd = "";
    const arr = new Uint32Array(len);
    crypto.getRandomValues(arr);
    for (let j = 0; j < len; j++) pwd += pool[arr[j] % pool.length];
    out.push(pwd);
  }
  $("pwd-result").textContent = out.join("\n");
  addLogEntry(`🔐 Generated ${count} passwords`);
});
$("dice-btn").addEventListener("click", () => {
  const n = integer("dice-count"), s = integer("dice-sides");
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(s) || n < 1 || n > 100 || s < 2 || s > 1000000) {
    $("dice-result").textContent = "Choose 1–100 dice and 2–1,000,000 sides.";
    return;
  }
  const rolls = Array.from({length:n}, () => Math.floor(Math.random()*s)+1);
  const sum = rolls.reduce((a,b)=>a+b,0);
  $("dice-result").textContent = `${rolls.join(" + ")}  = ${sum}`;
  addLogEntry(`🎲 ${rolls.join("+")} = ${sum}`);
});

// ============================================================
// 16. DATE & TIME
// ============================================================
$("dt-diff").addEventListener("click", () => {
  try {
    const days = window.ZerashSpecialInputValidation.daysBetween($("dt-from").value, $("dt-to").value);
    const out = `${Math.abs(days)} days  (${round(Math.abs(days)/365.25, 2)} years)`;
    $("dt-diff-result").textContent = out;
    addLogEntry(`📅 ${out}`);
  } catch (error) { $("dt-diff-result").textContent = error.message; }
});
$("dt-age").addEventListener("click", () => {
  try {
    const age = window.ZerashSpecialInputValidation.ageOn($("dt-birth").value, new Date());
    const out = `Age: ${age.years} years, ${age.months} months, ${age.days} days`;
    $("dt-age-result").textContent = out;
    addLogEntry(`📅 ${out}`);
  } catch (error) { $("dt-age-result").textContent = error.message; }
});
$("dt-shift-btn").addEventListener("click", () => {
  try {
    const out = window.ZerashSpecialInputValidation.addDays($("dt-base").value, $("dt-shift").value);
    $("dt-shift-result").textContent = out;
    addLogEntry(`📅 ${out}`);
  } catch (error) { $("dt-shift-result").textContent = error.message; }
});
$("tz-btn").addEventListener("click", () => {
  try {
    const zones = window.ZerashSpecialInputValidation.validateTimeZones($("tz-list").value);
    const now = new Date();
    const lines = zones.map(z => {
      try { return `${z}: ${new Intl.DateTimeFormat("en-GB", { timeZone: z, timeStyle:"medium", dateStyle:"medium" }).format(now)}`; }
      catch { return `${z}: invalid zone`; }
    });
    $("tz-result").textContent = lines.join("\n");
  } catch (error) { $("tz-result").textContent = error.message; }
});

// ============================================================
// 17. STOPWATCH / TIMER
// ============================================================
let swStart = 0, swElapsed = 0, swRunning = false, swTimerId = null, swLapTimes = [];
function fmtTime(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const msec = ms % 1000;
  return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}.${String(msec).padStart(3,"0")}`;
}
function tickSW() {
  const now = Date.now();
  $("sw-display").textContent = fmtTime(swElapsed + (now - swStart));
}
$("sw-start").addEventListener("click", () => {
  if (swRunning) return;
  swStart = Date.now(); swRunning = true;
  swTimerId = setInterval(tickSW, 30);
});
$("sw-stop").addEventListener("click", () => {
  if (!swRunning) return;
  swElapsed += Date.now() - swStart; swRunning = false;
  clearInterval(swTimerId);
  $("sw-display").textContent = fmtTime(swElapsed);
});
$("sw-reset").addEventListener("click", () => {
  swElapsed = 0; swRunning = false; clearInterval(swTimerId);
  swLapTimes = [];
  $("sw-display").textContent = "00:00.000";
  $("sw-laps").textContent = "No laps yet";
});
$("sw-lap").addEventListener("click", () => {
  const now = swRunning ? swElapsed + (Date.now() - swStart) : swElapsed;
  swLapTimes.push(now);
  $("sw-laps").innerHTML = swLapTimes.map((t, i) => `<div>Lap ${i+1}: ${fmtTime(t)}</div>`).join("");
});

let tmId = null;
$("tm-start").addEventListener("click", () => {
  clearInterval(tmId);
  let remaining = integer("tm-secs");
  if (!Number.isSafeInteger(remaining) || remaining <= 0 || remaining > 604800) {
    $("tm-display").textContent = "Enter a whole number of seconds from 1 to 604,800 (7 days).";
    return;
  }
  const disp = $("tm-display");
  disp.textContent = fmtTime(remaining * 1000);
  tmId = setInterval(() => {
    remaining--;
    if (remaining <= 0) {
      clearInterval(tmId);
      disp.textContent = "⏰ Time's up!";
      toast("Timer finished");
      return;
    }
    disp.textContent = fmtTime(remaining * 1000);
  }, 1000);
});

// ============================================================
// 18. FUEL
// ============================================================
$("fuel-btn").addEventListener("click", () => {
  const d = num("fuel-dist"), e = num("fuel-eff"), p = num("fuel-price");
  if (![d,e,p].every(Number.isFinite) || d < 0 || e <= 0 || p < 0)
    return $("fuel-result").textContent = "Enter non-negative distance and price, and positive fuel efficiency.";
  const liters = d / e, cost = liters * p;
  if (![liters, cost].every(Number.isFinite)) return $("fuel-result").textContent = "Fuel estimate exceeds the supported numeric range.";
  const out = `Fuel needed: ${round(liters,2)} L  →  Cost: ${round(cost,2)}`;
  $("fuel-result").textContent = out;
  addLogEntry(`⛽ ${out}`);
});

function generateRealQR() {
  const canvas = $("qr-canvas");
  const payload = buildQRPayload();
  const size = parseInt($("qr-size").value, 10) || 256;
  const ecLevel = $("qr-ec").value || "M";
  const status = $("qr-status");

  // Clear previous QR
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);

  if (typeof QRCode === "undefined") {
    drawFallbackQR(canvas, payload);
    status.textContent = "⚠️ QR library not loaded — showing visual fallback (not scannable).";
    return;
  }

  // Create a temporary div for the library (it needs a container)
  const temp = document.createElement("div");
  temp.style.position = "absolute";
  temp.style.left = "-9999px";
  document.body.appendChild(temp);

  const levelMap = { L: QRCode.CorrectLevel.L, M: QRCode.CorrectLevel.M, Q: QRCode.CorrectLevel.Q, H: QRCode.CorrectLevel.H };

  try {
    const qr = new QRCode(temp, {
      text: payload,
      width: size,
      height: size,
      colorDark: "#000000",
      colorLight: "#ffffff",
      correctLevel: levelMap[ecLevel] || QRCode.CorrectLevel.M
    });

    // Wait a tiny bit for the library to render, then copy to our canvas
    setTimeout(() => {
      const img = temp.querySelector("img") || temp.querySelector("canvas");
      if (img) {
        ctx.drawImage(img, 0, 0, size, size);
        status.textContent = `✅ Scannable QR (${size}px, EC ${ecLevel}). ${payload.length} chars encoded.`;
      } else {
        drawFallbackQR(canvas, payload);
        status.textContent = "⚠️ Could not render QR — fallback shown.";
      }
      document.body.removeChild(temp);
    }, 50);
  } catch (err) {
    document.body.removeChild(temp);
    drawFallbackQR(canvas, payload);
    status.textContent = "⚠️ QR error — visual fallback shown.";
    console.error(err);
  }
}

// ============================================================
// 20. HISTORY MINI CHART
// ============================================================
function drawHistoryChart() {
  const c = $("history-chart"); if (!c) return;
  const ctx = c.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const W = c.clientWidth, H = c.clientHeight;
  c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  const nums = [];
  historyItems.forEach(h => {
    const m = h.text.match(/-?\d+(\.\d+)?/g);
    if (m) nums.push(parseFloat(m[m.length - 1]));
  });
  if (!nums.length) return;
  const recent = nums.slice(0, 20).reverse();
  const max = Math.max(...recent.map(Math.abs), 1);
  const pad = 8;
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent") || "#007bff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  recent.forEach((v, i) => {
    const x = pad + (i / Math.max(recent.length - 1, 1)) * (W - pad * 2);
    const y = H - pad - (Math.abs(v) / max) * (H - pad * 2);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
}
// ============================================================
// 21. FORMULA GALLERY — 10 formulas per module, auto-updates
// ============================================================
const FORMULAS = {
  basic: [
    { t: "Addition", e: "a + b = c", d: "Sum of two numbers" },
    { t: "Subtraction", e: "a − b = c", d: "Difference of two numbers" },
    { t: "Multiplication", e: "a × b = c", d: "Product of two numbers" },
    { t: "Division", e: "a ÷ b = c", d: "Quotient (b ≠ 0)" },
    { t: "Modulo", e: "a mod b", d: "Remainder after division" },
    { t: "Percentage", e: "(a / b) × 100", d: "a as % of b" },
    { t: "Percent Change", e: "((new − old) / old) × 100", d: "Relative change" },
    { t: "Power", e: "a ^ b", d: "a raised to b" },
    { t: "Square Root", e: "√a", d: "Principal square root" },
    { t: "Order of Ops", e: "PEMDAS / BODMAS", d: "Parentheses, Exponents, ×÷, +−" }
  ],
  scientific: [
    { t: "Sine", e: "sin(θ) = opposite / hypotenuse", d: "Right-triangle ratio" },
    { t: "Cosine", e: "cos(θ) = adjacent / hypotenuse", d: "Right-triangle ratio" },
    { t: "Tangent", e: "tan(θ) = opposite / adjacent", d: "Slope ratio" },
    { t: "Pythagorean ID", e: "sin²θ + cos²θ = 1", d: "Fundamental identity" },
    { t: "Euler's Formula", e: "e^(iθ) = cos θ + i·sin θ", d: "Complex rotation" },
    { t: "Natural Log", e: "ln(x) = ∫₁ˣ (1/t) dt", d: "Inverse of eˣ" },
    { t: "Log Base 10", e: "log₁₀(x) = ln(x) / ln(10)", d: "Common log" },
    { t: "Factorial", e: "n! = 1·2·3···n", d: "n(n−1)!" },
    { t: "Combination", e: "nCr = n! / (r!(n−r)!)", d: "Unordered selections" },
    { t: "Permutation", e: "nPr = n! / (n−r)!", d: "Ordered selections" }
  ],
  statistics: [
    { t: "Mean", e: "μ = (Σxᵢ) / n", d: "Arithmetic average" },
    { t: "Median", e: "Middle value of sorted set", d: "50th percentile" },
    { t: "Mode", e: "Most frequent value", d: "Peak of distribution" },
    { t: "Variance", e: "σ² = Σ(xᵢ − μ)² / n", d: "Spread around mean" },
    { t: "Std Deviation", e: "σ = √σ²", d: "Typical distance from mean" },
    { t: "Range", e: "max − min", d: "Total span" },
    { t: "Z-Score", e: "z = (x − μ) / σ", d: "Standardised score" },
    { t: "Covariance", e: "cov(X,Y) = Σ(xᵢ−μₓ)(yᵢ−μᵧ)/n", d: "Joint variability" },
    { t: "Correlation", e: "r = cov(X,Y) / (σₓ·σᵧ)", d: "Normalised covariance" },
    { t: "Sum", e: "Σxᵢ = x₁ + x₂ + … + xₙ", d: "Total of all values" }
  ],
  matrix: [
    { t: "2×2 Determinant", e: "det = a·d − b·c", d: "For [[a,b],[c,d]]" },
    { t: "3×3 Determinant", e: "a(ei−fh) − b(di−fg) + c(dh−eg)", d: "Laplace expansion" },
    { t: "Matrix Product", e: "Cᵢⱼ = Σ Aᵢₖ · Bₖⱼ", d: "Row × column" },
    { t: "Identity property", e: "I · A = A", d: "Reference identity; not a separate calculator operation" },
    { t: "Singular matrix", e: "det(A) = 0", d: "A matrix with zero determinant; determinant operations are supported" }
  ],
  base: [
    { t: "Decimal → Binary", e: "n = Σ bᵢ · 2ⁱ", d: "Repeated ÷2" },
    { t: "Decimal → Hex", e: "n = Σ hᵢ · 16ⁱ", d: "0–9, A–F" },
    { t: "Decimal → Octal", e: "n = Σ oᵢ · 8ⁱ", d: "Repeated ÷8" },
    { t: "Bitwise AND", e: "A & B", d: "1 if both bits 1" },
    { t: "Bitwise OR", e: "A | B", d: "1 if any bit 1" },
    { t: "Bitwise XOR", e: "A ^ B", d: "1 if bits differ" },
    { t: "Bitwise NOT", e: "~A = −(A+1)", d: "Inverts all bits" },
    { t: "Left Shift", e: "A << n = A × 2ⁿ", d: "Multiply by power of 2" },
    { t: "Right Shift", e: "A >> n = ⌊A / 2ⁿ⌋", d: "Divide by power of 2" },
    { t: "Two's Complement", e: "−x = ~x + 1", d: "Signed integer encoding" }
  ],
  currency: [
    { t: "Direct Conversion", e: "Amount × Rate = Result", d: "Simple multiplication" },
    { t: "Inverse Rate", e: "1 / Rate", d: "Reverse direction" },
    { t: "Cross Rate", e: "(A→B) × (B→C) = A→C", d: "Via intermediate currency" },
    { t: "Bid / Ask", e: "Ask − Bid = Spread", d: "Dealer's margin" },
    { t: "Percent Spread", e: "((Ask − Bid)/Ask) × 100", d: "Relative cost" },
    { t: "Forward Rate", e: "S × (1+r_d)/(1+r_f)", d: "Interest parity" },
    { t: "PPP", e: "S = P_d / P_f", d: "Purchasing power parity" },
    { t: "Real Rate", e: "Nominal − Inflation", d: "Fisher approximation" },
    { t: "Fee Impact", e: "Net = Amount × (1 − fee)", d: "Post-fee amount" },
    { t: "Round-Trip", e: "A→B→A − 1", d: "Loss from two conversions" }
  ],
  crypto: [
    { t: "Market Cap", e: "Price × Circulating Supply", d: "Total valuation" },
    { t: "Volume / Cap", e: "24h Volume ÷ Market Cap", d: "Liquidity ratio" },
    { t: "P/E (N/A)", e: "—", d: "Crypto has no earnings" },
    { t: "Staking APY", e: "Rewards / Staked × 100", d: "Annual percentage yield" },
    { t: "Hash Rate", e: "Hashes / Second", d: "Network security" },
    { t: "Gas Fee", e: "Gas Used × Gas Price", d: "Transaction cost" },
    { t: "Slippage", e: "((Exec − Expected)/Expected) × 100", d: "Trade impact" },
    { t: "Impermanent Loss", e: "2√k / (1 + r) − 1", d: "AMM LP loss" },
    { t: "Fear & Greed", e: "0 – 100 Index", d: "Sentiment gauge" },
    { t: "Halving", e: "Reward / 2", d: "Every ~4 years" }
  ],
  electrical: [
    { t: "Ohm's Law (V)", e: "V = I × R", d: "Voltage" },
    { t: "Ohm's Law (I)", e: "I = V / R", d: "Current" },
    { t: "Ohm's Law (R)", e: "R = V / I", d: "Resistance" },
    { t: "Electric Power", e: "P = V × I", d: "Watts" },
    { t: "Power (I²R)", e: "P = I² × R", d: "Alternative form" },
    { t: "Three-Phase", e: "P = √3 × V × I × PF", d: "AC power" },
    { t: "Voltage Divider", e: "Vout = Vin × R₂/(R₁+R₂)", d: "Resistive split" },
    { t: "RC Time Constant", e: "τ = R × C", d: "63% charge time" },
    { t: "Battery Life", e: "t = Capacity / Load", d: "mAh ÷ mA → hours" },
    { t: "LED Resistor", e: "R = (Vs − Vf) / I", d: "Current limiting" }
  ],
  finance: [
    { t: "Compound Interest", e: "A = P(1 + r/n)^(n·t)", d: "Growth over time" },
    { t: "Continuous", e: "A = P·e^(r·t)", d: "n → ∞ limit" },
    { t: "Loan Payment", e: "M = P·r(1+r)ⁿ / ((1+r)ⁿ − 1)", d: "Monthly instalment" },
    { t: "Simple Interest", e: "I = P × r × t", d: "No compounding" },
    { t: "Effective Rate", e: "EAR = (1 + r/n)ⁿ − 1", d: "Annualised rate" },
    { t: "Inflation Adj.", e: "Future = P × (1 + i)ⁿ", d: "Cost over time" },
    { t: "Rule of 72", e: "Years ≈ 72 / r%", d: "Doubling estimate" },
    { t: "Present Value", e: "PV = FV / (1 + r)ⁿ", d: "Discount future cash" },
    { t: "Future Value", e: "FV = PV × (1 + r)ⁿ", d: "Grow present cash" },
    { t: "FIRE Number", e: "Target = Annual Expense / 0.04", d: "4% rule" }
  ],
  roi: [
    { t: "ROI", e: "ROI = (Final − Initial)/Initial × 100", d: "Return %" },
    { t: "CAGR", e: "CAGR = (Final/Initial)^(1/n) − 1", d: "Annualised growth" },
    { t: "Break-Even", e: "Units = Fixed / (Price − Var)", d: "No-profit point" },
    { t: "Gross Profit", e: "Revenue − COGS", d: "Profit before overheads" },
    { t: "Net Profit", e: "Revenue − All Costs", d: "Bottom line" },
    { t: "Margin %", e: "(Profit / Revenue) × 100", d: "Profitability" },
    { t: "Tax (Simple)", e: "Income × Rate", d: "Flat tax" },
    { t: "Tax (Bracket)", e: "T₁·r₁ + (I − T₁)·r₂", d: "Progressive" },
    { t: "Payback Period", e: "Initial / Annual Cash Flow", d: "Recovery time" },
    { t: "NPV", e: "Σ CFₜ / (1+r)ᵗ", d: "Discounted cash" }
  ],
  architectural: [
    { t: "Pythagorean", e: "C = √(A² + B²)", d: "Hypotenuse" },
    { t: "Volume", e: "V = L × W × D", d: "Rectangular solid" },
    { t: "Trapezoid Area", e: "A = (a + b)/2 × h", d: "Parallel sides" },
    { t: "Circle Segment", e: "A = ½r²(θ − sin θ)", d: "θ in radians" },
    { t: "Heron's Formula", e: "A = √(s(s−a)(s−b)(s−c))", d: "s = (a+b+c)/2" },
    { t: "Rebar Weight", e: "W = d² / 162 (kg/m)", d: "d in mm" },
    { t: "Concrete Mix", e: "1 : 2 : 4 (C:S:A)", d: "Standard ratio" },
    { t: "Beam Moment", e: "M = P·L / 4", d: "Point load, centre" },
    { t: "UDL Moment", e: "M = w·L² / 8", d: "Distributed load" },
    { t: "Stair Risers", e: "n = ⌈Total Rise / Max Riser⌉", d: "Preliminary count; verify local requirements" }
  ],
  roof: [
    { t: "Pitch Angle", e: "θ = atan(rise / run)", d: "Degrees" },
    { t: "Slope %", e: "(rise / run) × 100", d: "Percentage grade" },
    { t: "Rafter Length", e: "√(rise² + run²)", d: "Hypotenuse" },
    { t: "Roof Area", e: "Plan Area / cos θ", d: "Actual surface" },
    { t: "Pitch Ratio", e: "rise : 12", d: "Common US notation" },
    { t: "Common Pitch", e: "4:12, 6:12, 8:12", d: "Typical residential" },
    { t: "Overhang", e: "Additional eave length", d: "Usually 300–600 mm" },
    { t: "Ridge Length", e: "Building Length", d: "Top of roof" },
    { t: "Hip Length", e: "√(half-span² + rise²)", d: "For hip roofs" },
    { t: "Snow Load", e: "ρ × depth × cos θ", d: "Regional factor" }
  ],
  estimator: [
    { t: "Wall Area", e: "A = L × H", d: "Per wall" },
    { t: "Total Area", e: "A = Σ Lᵢ × Hᵢ", d: "All walls" },
    { t: "Paint Volume", e: "V = (A × coats) / coverage", d: "Litres needed" },
    { t: "Tile Count", e: "N = ⌈A / tile_area⌉", d: "Add 10% waste" },
    { t: "Wastage", e: "A × 1.10", d: "10% buffer" },
    { t: "Door/Window Deduct", e: "A_net = A − A_openings", d: "Subtract openings" },
    { t: "Primer", e: "A × 1 coat", d: "Sealer coat" },
    { t: "Coverage (Paint)", e: "≈ 10 m² / L", d: "Typical" },
    { t: "Coverage (Tile)", e: "Length × Width", d: "Per unit" },
    { t: "Cost Estimate", e: "N × Price per unit", d: "Total spend" }
  ],
  random: [
    { t: "Uniform Random", e: "x = a + R·(b − a)", d: "R ∈ [0,1)" },
    { t: "Integer Range", e: "⌊R × (max − min + 1)⌋ + min", d: "Inclusive" },
    { t: "Dice Roll", e: "⌊R × sides⌋ + 1", d: "1 to sides" },
    { t: "Sum of Dice", e: "Σ rolls", d: "Total" },
    { t: "Password Entropy", e: "H = L × log₂(N)", d: "Bits of security" },
    { t: "Character Pool", e: "N = upper + lower + digit + symbol", d: "Total choices" },
    { t: "Brute-Force Time", e: "2ᴴ / guesses_per_sec", d: "Seconds to crack" },
    { t: "Gaussian (Box-Muller)", e: "z = √(−2 ln U₁)·cos(2πU₂)", d: "Normal deviate" },
    { t: "Shuffle (Fisher–Yates)", e: "for i from n−1 to 1", d: "Uniform permutation" },
    { t: "UUID v4 Entropy", e: "122 random bits", d: "≈ 5.3 × 10³⁶" }
  ],
  datetime: [
    { t: "Days Between", e: "Δ = (D₂ − D₁) / 86400000", d: "Milliseconds" },
    { t: "Age", e: "Y = Now − Birthdate", d: "Broken down" },
    { t: "Leap Year", e: "Y%4=0 ∧ (Y%100≠0 ∨ Y%400=0)", d: "Feb 29 rule" },
    { t: "Day of Week", e: "Zeller's Congruence", d: "0 = Saturday" },
    { t: "Julian Date", e: "JD = Unix / 86400 + 2440587.5", d: "Astronomical" },
    { t: "Week Number", e: "ISO 8601", d: "1–53" },
    { t: "Add Days", e: "New = Base + Δ·86400000", d: "Milliseconds" },
    { t: "Time Zone Offset", e: "UTC ± hh:mm", d: "Regional" },
    { t: "Epoch", e: "1970-01-01 00:00 UTC", d: "Unix zero" },
    { t: "ISO Format", e: "YYYY-MM-DDTHH:mm:ssZ", d: "Standard" }
  ],
  stopwatch: [
    { t: "Elapsed", e: "t = Now − Start", d: "Milliseconds" },
    { t: "Format", e: "mm:ss.mmm", d: "Display" },
    { t: "Lap Time", e: "Lₙ = Tₙ − Tₙ₋₁", d: "Split" },
    { t: "Average Lap", e: "Σ Lᵢ / n", d: "Mean split" },
    { t: "Best Lap", e: "min(Lᵢ)", d: "Fastest" },
    { t: "Worst Lap", e: "max(Lᵢ)", d: "Slowest" },
    { t: "Countdown", e: "Remaining = Total − Elapsed", d: "Timer" },
    { t: "Drift", e: "Actual − Nominal", d: "setInterval error" },
    { t: "FPS Drop", e: "Δ Frame Time", d: "Perf metric" },
    { t: "Precision", e: "performance.now()", d: "Sub-ms" }
  ],
  fuel: [
    { t: "Fuel Used", e: "L = Distance / Efficiency", d: "Litres" },
    { t: "Trip Cost", e: "Cost = L × Price", d: "Total" },
    { t: "Cost / km", e: "Price / Efficiency", d: "Per km" },
    { t: "MPG ↔ L/100km", e: "L/100 = 235.215 / MPG", d: "Conversion" },
    { t: "Range", e: "Tank × Efficiency", d: "Total distance" },
    { t: "CO₂ Emissions", e: "≈ 2.31 kg / L petrol", d: "Climate impact" },
    { t: "Efficiency Drop", e: "City vs Highway", d: "Usage pattern" },
    { t: "Load Factor", e: "Weight / Rated", d: "Impact on range" },
    { t: "Idle Fuel", e: "≈ 0.6 L / hour", d: "Wasted at idle" },
    { t: "Fuel per Passenger", e: "L / passengers", d: "Carpool benefit" },
    { t: "Annual Cost", e: "Weekly × 52", d: "Budget" }
  ],
  qr: [
    { t: "Data Capacity", e: "≈ 3 KB (v40, EC-L)", d: "Max storage" },
    { t: "Error Correction", e: "L 7%, M 15%, Q 25%, H 30%", d: "Recoverable damage" },
    { t: "Module Count", e: "21 + 4(v − 1)", d: "v = version" },
    { t: "Finder Pattern", e: "7 × 7", d: "Three corners" },
    { t: "Quiet Zone", e: "4 modules", d: "White border" },
    { t: "Mask Pattern", e: "8 options", d: "Optimises contrast" },
    { t: "Format Info", e: "15 bits", d: "EC + mask" },
    { t: "Version Info", e: "18 bits", d: "v ≥ 7" },
    { t: "WiFi Format", e: "WIFI:T:WPA;S:ssid;P:pass;;", d: "Auto-join" },
    { t: "vCard Format", e: "BEGIN:VCARD…END:VCARD", d: "Contact card" }
  ]
};

// Map module key → human-readable name
const MODULE_DISPLAY_NAMES = {
  basic: "Basic Calculator",
  scientific: "Scientific & Constants",
  statistics: "Statistics",
  matrix: "Matrix Operations",
  base: "Base & Programmer",
  currency: "Currency Converter",
  crypto: "Crypto Prices",
  electrical: "Electrical Engineering",
  finance: "Finance & Loans",
  roi: "ROI / CAGR / Break-even",
  architectural: "Architectural & Structural",
  roof: "Roof Pitch",
  estimator: "Paint / Tile Estimator",
  random: "Random & Password",
  datetime: "Date & Age",
  stopwatch: "Stopwatch / Timer",
  fuel: "Fuel Cost",
  qr: "QR Code Generator"
};

function renderFormulas(moduleKey) {
  const list = FORMULAS[moduleKey] || FORMULAS.basic;
  const name = MODULE_DISPLAY_NAMES[moduleKey] || "Calculator";

  const leftList = document.getElementById("formula-list-left");
  const rightList = document.getElementById("formula-list-right");
  const leftName = document.getElementById("formula-module-name-left");
  const rightName = document.getElementById("formula-module-name-right");

  if (leftName) leftName.textContent = name;
  if (rightName) rightName.textContent = name;

  // Split into two halves of 5 each
  const half = Math.ceil(list.length / 2);
  const leftItems  = list.slice(0, half);
  const rightItems = list.slice(half);

  const buildCards = (items, container, startIdx) => {
    if (!container) return;
    container.innerHTML = "";
    items.forEach((f, i) => {
      const card = document.createElement("div");
      card.className = "formula-card";
      card.style.animationDelay = (i * 30) + "ms";
      card.innerHTML = `
        <span class="f-title">${startIdx + i + 1}. ${f.t}</span>
        <span class="f-eq">${f.e}</span>
        <span class="f-desc">${f.d}</span>
      `;
      container.appendChild(card);
    });
  };

  buildCards(leftItems,  leftList,  0);
  buildCards(rightItems, rightList, half);
}

// Initial render
renderFormulas("basic");

// Hook into the module selector — updates formulas whenever the user switches module
const moduleSelectEl = document.getElementById("module-select");
if (moduleSelectEl) {
  moduleSelectEl.addEventListener("change", function () {
    renderFormulas(this.value);
  });
}
// ============================================================
// 21. SYMBOLIC ENGINE — nerdamer + mathjs + KaTeX
// ============================================================
(function initSymbolicEngine() {
  // Wait until all deferred CDN libs are ready
  function waitForLibs(cb, tries = 0) {
    if (window.nerdamer && window.math && window.katex) return cb();
    if (tries > 60) {
      console.warn("Symbolic libraries failed to load in time.");
      return;
    }
    setTimeout(() => waitForLibs(cb, tries + 1), 100);
  }

  // ---- Render helpers ----
  function katexRender(el, tex, fallbackText) {
    if (!el) return;
    if (window.katex && window.katex.render) {
      try {
        katex.render(tex, el, { throwOnError: false, displayMode: true });
        return;
      } catch (e) { /* fall through */ }
    }
    el.textContent = fallbackText || tex;
  }

  function toLatex(expr) {
    // nerdamer has .toTeX(); fall back to plain text if missing.
    try {
      if (typeof expr === "string") return expr;
      if (expr && typeof expr.toTeX === "function") return expr.toTeX();
      return String(expr);
    } catch (e) { return String(expr); }
  }

  // ---- Tab switching inside Symbolic Engine ----
  const symTabs = document.querySelectorAll(".sym-tab");
  const symSections = document.querySelectorAll(".sym-section");
  symTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const key = tab.dataset.sym;
      symTabs.forEach(t => t.classList.toggle("active", t === tab));
      symSections.forEach(s =>
        s.classList.toggle("active", s.dataset.symSection === key)
      );
    });
  });

  // ---- Example fill buttons ----
  document.querySelectorAll(".sym-examples button[data-fill]").forEach(btn => {
    btn.addEventListener("click", () => {
      const [targetId, value] = btn.dataset.fill.split("|");
      const input = document.getElementById(targetId);
      if (input) {
        input.value = value;
        input.focus();
      }
    });
  });

  // ---- SOLVE ----
  const solveBtn = document.getElementById("sym-solve-btn");
  if (solveBtn) {
    solveBtn.addEventListener("click", () => {
      const input = document.getElementById("sym-solve-input").value.trim();
      const variable = document.getElementById("sym-solve-var").value.trim() || "x";
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(variable)) { document.getElementById("sym-solve-result").textContent = "Use a simple variable name such as x or theta."; return; }
      const outEl = document.getElementById("sym-solve-result");
      const solsEl = document.getElementById("sym-solve-solutions");
      const stepsEl = document.getElementById("sym-solve-steps");
      if (solsEl) solsEl.innerHTML = "";
      if (stepsEl) stepsEl.textContent = "";

      if (!input) {
        katexRender(outEl, "\\text{Enter an equation}", "Enter an equation");
        return;
      }

      try {
        // Normalise "A = B" into "(A) - (B) = 0" so nerdamer can solve it.
        let eq = input;
        if (eq.includes("=")) {
          const parts = eq.split("=");
          if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) throw new Error("Enter exactly one complete equation with a single equals sign.");
          eq = `(${parts[0]}) - (${parts[1]})`;
        }

        const solutions = nerdamer.solveEquations(eq, variable);
        if (!solutions || !solutions.length) {
          katexRender(outEl, "\\text{No solution found}", "No solution found");
          return;
        }

        // Render the primary equation with KaTeX
        const eqTex = eq.replace(/\*/g, " \\cdot ");
        katexRender(outEl, `${eqTex} = 0`, eq);

        // List each solution
        if (solsEl) {
          solutions.forEach((s, i) => {
            const card = document.createElement("div");
            card.className = "sym-solution";
            let tex = "";
            let plain = "";
            try {
              tex = toLatex(s);
              plain = String(s);
            } catch (e) {
              tex = String(s);
              plain = String(s);
            }
            card.innerHTML = `
              <span class="sol-label">Solution ${i + 1}</span>
              <span class="sol-body" data-tex="${tex.replace(/"/g, '&quot;')}"></span>
            `;
            solsEl.appendChild(card);
            const body = card.querySelector(".sol-body");
            katexRender(body, `${variable} = ${tex}`, `${variable} = ${plain}`);
          });
        }

        // Step hint
        if (stepsEl) {
          stepsEl.innerHTML =
            `<strong>Method:</strong> nerdamer isolated <em>${escapeMathHtml(variable)}</em> symbolically.\n` +
            `<strong>Input:</strong> ${escapeMathHtml(input)}\n` +
            `<strong>Rewrite:</strong> ${escapeMathHtml(eq)} = 0\n` +
            `<strong>Solutions:</strong> ${solutions.length}`;
        }

        addLogEntry(`🧠 Solve ${variable}: ${solutions.map(s => String(s)).join(", ")}`);
      } catch (err) {
        katexRender(outEl, "\\text{Error solving equation}", "Error: " + err.message);
        if (stepsEl) stepsEl.textContent = "Error: " + err.message;
      }
    });
  }

  // ---- DIFFERENTIATE ----
  const diffBtn = document.getElementById("sym-diff-btn");
  if (diffBtn) {
    diffBtn.addEventListener("click", () => {
      const input = document.getElementById("sym-diff-input").value.trim();
      const variable = document.getElementById("sym-diff-var").value.trim() || "x";
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(variable)) { document.getElementById("sym-diff-result").textContent = "Use a simple variable name such as x or theta."; return; }
      const outEl = document.getElementById("sym-diff-result");
      const stepsEl = document.getElementById("sym-diff-steps");

      if (!input) {
        katexRender(outEl, "\\text{Enter an expression}", "Enter an expression");
        return;
      }
      try {
        const result = nerdamer(`diff(${input}, ${variable})`);
        const tex = toLatex(result);
        katexRender(outEl, `\\frac{d}{d${variable}}\\left(${input}\\right) = ${tex}`,
                    `d/d${variable}(${input}) = ${result.toString()}`);

        if (stepsEl) {
          stepsEl.innerHTML =
            `<strong>Input:</strong> f(${variable}) = ${input}\n` +
            `<strong>Derivative:</strong> f'(${variable}) = ${result.toString()}\n` +
            `<strong>Note:</strong> nerdamer applied standard differentiation rules (product, chain, quotient, trig identities).`;
        }
        addLogEntry(`🧠 d/d${variable}(${input}) = ${result.toString()}`);
      } catch (err) {
        katexRender(outEl, "\\text{Error differentiating}", "Error: " + err.message);
      }
    });
  }

  // ---- INTEGRATE ----
  const intBtn = document.getElementById("sym-int-btn");
  if (intBtn) {
    intBtn.addEventListener("click", () => {
      const input = document.getElementById("sym-int-input").value.trim();
      const variable = document.getElementById("sym-int-var").value.trim() || "x";
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(variable)) { document.getElementById("sym-int-result").textContent = "Use a simple variable name such as x or theta."; return; }
      const lower = document.getElementById("sym-int-lower").value.trim();
      const upper = document.getElementById("sym-int-upper").value.trim();
      const outEl = document.getElementById("sym-int-result");
      const stepsEl = document.getElementById("sym-int-steps");

      if (!input) {
        katexRender(outEl, "\\text{Enter an expression}", "Enter an expression");
        return;
      }
      try {
        let result, tex, desc;
        if (lower && upper) {
          result = nerdamer(`defint(${input}, ${lower}, ${upper}, ${variable})`);
          tex = toLatex(result);
          katexRender(outEl,
            `\\int_{${lower}}^{${upper}} ${input}\\, d${variable} = ${tex}`,
            `∫ from ${lower} to ${upper} of ${input} d${variable} = ${result.toString()}`);
          desc = `definite integral ${lower} → ${upper}`;
        } else {
          result = nerdamer(`integrate(${input}, ${variable})`);
          tex = toLatex(result);
          katexRender(outEl,
            `\\int ${input}\\, d${variable} = ${tex} + C`,
            `∫ ${input} d${variable} = ${result.toString()} + C`);
          desc = "indefinite integral";
        }

        if (stepsEl) {
          stepsEl.innerHTML =
            `<strong>Type:</strong> ${escapeMathHtml(desc)}\n` +
            `<strong>Input:</strong> ${escapeMathHtml(input)}\n` +
            `<strong>Result:</strong> ${escapeMathHtml(result.toString())}\n` +
            `<strong>Note:</strong> Add the constant of integration C for indefinite integrals.`;
        }
        addLogEntry(`🧠 ∫ ${input} d${variable} = ${result.toString()}`);
      } catch (err) {
        katexRender(outEl, "\\text{Error integrating}", "Error: " + err.message);
      }
    });
  }

  // ---- SIMPLIFY ----
  const simpBtn = document.getElementById("sym-simp-btn");
  if (simpBtn) {
    simpBtn.addEventListener("click", () => {
      const input = document.getElementById("sym-simp-input").value.trim();
      const outEl = document.getElementById("sym-simp-result");
      const stepsEl = document.getElementById("sym-simp-steps");

      if (!input) {
        katexRender(outEl, "\\text{Enter an expression}", "Enter an expression");
        return;
      }
      try {
        const simplified = nerdamer(`simplify(${input})`);
        const expanded   = nerdamer(`expand(${input})`);
        const factored   = nerdamer(`factor(${input})`);

        const tex = toLatex(simplified);
        katexRender(outEl, `${tex}`, simplified.toString());

        if (stepsEl) {
          stepsEl.innerHTML =
            `<strong>Simplified:</strong> ${escapeMathHtml(simplified.toString())}\n` +
            `<strong>Expanded:</strong>   ${escapeMathHtml(expanded.toString())}\n` +
            `<strong>Factored:</strong>   ${escapeMathHtml(factored.toString())}`;
        }
        addLogEntry(`🧠 simplify(${input}) = ${simplified.toString()}`);
      } catch (err) {
        katexRender(outEl, "\\text{Error simplifying}", "Error: " + err.message);
      }
    });
  }

  // ---- EVALUATE (mathjs with units) ----
  const evalBtn = document.getElementById("sym-eval-btn");
  if (evalBtn) {
    evalBtn.addEventListener("click", () => {
      const input = document.getElementById("sym-eval-input").value.trim();
      const outEl = document.getElementById("sym-eval-result");
      const stepsEl = document.getElementById("sym-eval-steps");

      if (!input) {
        katexRender(outEl, "\\text{Enter an expression}", "Enter an expression");
        return;
      }
      try {
        // mathjs handles: numbers, units, sqrt, sin, cos, ^, !, factorial, pi, e
        const result = math.evaluate(input);
        let plain = "";
        try { plain = math.format(result, { precision: 12 }); }
        catch (e) { plain = String(result); }

        // KaTeX-safe text: escape backslashes minimally
        const safeTex = plain.replace(/\\/g, "\\backslash ");
        katexRender(outEl, `\\text{${safeTex}}`, plain);

        if (stepsEl) {
          stepsEl.innerHTML =
            `<strong>Input:</strong> ${escapeMathHtml(input)}\n` +
            `<strong>Result:</strong> ${escapeMathHtml(plain)}\n` +
            `<strong>Note:</strong> mathjs evaluated with full unit support (km, m, kg, s, etc.).`;
        }
        addLogEntry(`🧠 eval(${input}) = ${plain}`);
      } catch (err) {
        katexRender(outEl, "\\text{Error evaluating}", "Error: " + err.message);
      }
    });
  }

  // ---- Init: toast when ready ----
  waitForLibs(() => {
    console.log("[Symbolic Engine] libs ready:", {
      nerdamer: !!window.nerdamer,
      math: !!window.math,
      katex: !!window.katex
    });
  });
})();

// ============================================================
// 22. FORMULA GALLERY — extend with Symbolic Engine formulas
// ============================================================
// If your existing FORMULAS object already exists, just add a "symbolic" key.
// Otherwise this block will create it safely.
if (typeof FORMULAS !== "undefined") {
  FORMULAS.symbolic = [
    { t: "Quadratic Formula",  e: "x = (−b ± √(b² − 4ac)) / 2a", d: "Roots of ax² + bx + c = 0" },
    { t: "Power Rule",         e: "d/dx xⁿ = n·xⁿ⁻¹",            d: "Differentiation" },
    { t: "Chain Rule",         e: "d/dx f(g(x)) = f'(g(x))·g'(x)", d: "Composite functions" },
    { t: "Product Rule",       e: "(uv)' = u'v + uv'",           d: "Product of functions" },
    { t: "Quotient Rule",      e: "(u/v)' = (u'v − uv') / v²",   d: "Ratio of functions" },
    { t: "Integration by Parts", e: "∫u dv = uv − ∫v du",        d: "Reverse product rule" },
    { t: "Fundamental Theorem", e: "∫ₐᵇ f(x)dx = F(b) − F(a)",   d: "Definite integrals" },
    { t: "Euler's Identity",   e: "e^(iπ) + 1 = 0",              d: "Bridge to complex numbers" },
    { t: "Taylor Series",      e: "f(x) = Σ f⁽ⁿ⁾(a)(x−a)ⁿ / n!", d: "Function approximation" },
    { t: "Binomial Theorem",   e: "(x + y)ⁿ = Σ C(n,k)·xⁿ⁻ᵏ·yᵏ", d: "Expansion of powers" }
  ];
  if (typeof MODULE_DISPLAY_NAMES !== "undefined") {
    MODULE_DISPLAY_NAMES.symbolic = "Symbolic Engine";
  }
  // Re-render rails if the module selector is already on symbolic
  if (typeof renderFormulas === "function") {
    const sel = document.getElementById("module-select");
    if (sel && sel.value === "symbolic") renderFormulas("symbolic");
  }
}
// ============================================================
// 23. SYMBOLIC ENGINE — ADVANCED
//     · Step-by-step derivations
//     · Systems of 3+ equations
//     · Matrix symbolic operations
//     · Complex-number solving
// ============================================================
(function initSymbolicAdvanced() {
  // Wait for CDN libs
  function waitFor(cb, tries = 0) {
    if (window.nerdamer && window.math && window.katex) return cb();
    if (tries > 80) return console.warn("[SymAdv] libs timeout");
    setTimeout(() => waitFor(cb, tries + 1), 100);
  }

  // ---------- Shared helpers ----------
  const $safe = (id) => document.getElementById(id);
  const texSafe = (s) => String(s).replace(/\\/g, "\\backslash ");

  function renderTex(el, tex, plain) {
    if (!el) return;
    if (window.katex && window.katex.render) {
      try {
        katex.render(tex, el, { throwOnError: false, displayMode: true });
        return;
      } catch (e) { /* fall through */ }
    }
    el.textContent = plain || tex;
  }

  function nerdToTex(node) {
    try {
      if (!node) return "";
      if (typeof node === "string") return node;
      if (typeof node.toTeX === "function") return node.toTeX();
      return String(node);
    } catch (e) { return String(node); }
  }

  // ---------- STEP-BY-STEP ENGINE ----------
  // Produces a numbered list of derivation steps for:
  //   · Polynomial differentiation (term by term)
  //   · Indefinite integration of polynomials
  //   · Quadratic equation solving (full derivation)
  //   · Linear equation solving (isolate variable)
  function buildSteps(input, variable, mode) {
    const steps = [];
    const v = variable || "x";

    try {
      if (mode === "diff") {
        steps.push(`Differentiate with respect to <strong>${v}</strong>.`);
        // Try to split into sum of terms
        const expanded = nerdamer(`expand(${input})`).toString();
        const terms = splitTerms(expanded);
        if (terms.length > 1) {
          steps.push(`Expand the expression into ${terms.length} terms:`);
          terms.forEach((t, i) => {
            const d = nerdamer(`diff(${t}, ${v})`).toString();
            steps.push(
              `&nbsp;&nbsp;${i + 1}. d/d${v}(${t}) = ${d}`
            );
          });
          steps.push(`Sum the derivatives term-by-term.`);
        } else {
          steps.push(`Apply the differentiation rules (power, product, chain as needed).`);
        }
        const final = nerdamer(`diff(${input}, ${v})`).toString();
        steps.push(`<strong>Result:</strong> f'(${v}) = ${final}`);
      }

      else if (mode === "int") {
        steps.push(`Integrate with respect to <strong>${v}</strong>.`);
        const expanded = nerdamer(`expand(${input})`).toString();
        const terms = splitTerms(expanded);
        if (terms.length > 1) {
          steps.push(`Integrate term-by-term:`);
          terms.forEach((t, i) => {
            const I = nerdamer(`integrate(${t}, ${v})`).toString();
            steps.push(`&nbsp;&nbsp;${i + 1}. ∫ ${t} d${v} = ${I}`);
          });
        } else {
          steps.push(`Apply the power rule and standard integrals.`);
        }
        const final = nerdamer(`integrate(${input}, ${v})`).toString();
        steps.push(`<strong>Result:</strong> ∫ ${input} d${v} = ${final} + C`);
      }

      else if (mode === "solve-quadratic") {
        // input parsed as a, b, c
        const { a, b, c } = input;
        steps.push(`Standard quadratic: <em>${a}${v}² + ${b}${v} + ${c} = 0</em>`);
        steps.push(`Identify coefficients: a = ${a}, b = ${b}, c = ${c}`);
        steps.push(`Discriminant: Δ = b² − 4ac = ${b * b} − ${4 * a * c} = ${b * b - 4 * a * c}`);
        const D = b * b - 4 * a * c;
        if (D > 0)      steps.push(`Δ &gt; 0 → two distinct real roots.`);
        else if (D === 0) steps.push(`Δ = 0 → one repeated real root.`);
        else              steps.push(`Δ &lt; 0 → two complex conjugate roots.`);
        steps.push(`Apply quadratic formula: ${v} = (−b ± √Δ) / (2a)`);
        steps.push(`Compute both roots explicitly.`);
      }

      else if (mode === "solve-linear") {
        // input = { lhs, rhs, variable }
        const { lhs, rhs } = input;
        steps.push(`Equation: ${lhs} = ${rhs}`);
        steps.push(`Move all ${v} terms to one side, constants to the other.`);
        steps.push(`Factor out ${v}, then divide by its coefficient.`);
        const sol = nerdamer.solveEquations(`(${lhs}) - (${rhs})`, v)[0];
        steps.push(`<strong>Result:</strong> ${v} = ${sol}`);
      }

      else if (mode === "system") {
        steps.push(`System of ${input.length} equations in ${input[0].vars.length} unknowns.`);
        steps.push(`Use substitution or elimination to reduce to a single equation per variable.`);
        steps.push(`Solve, then back-substitute into earlier equations.`);
      }
    } catch (e) {
      steps.push(`Step generation error: ${e.message}`);
    }

    return steps;
  }

  // Split an expanded expression into additive terms (top-level)
  function splitTerms(expr) {
    // Simple additive split that respects parentheses
    const terms = [];
    let depth = 0, cur = "";
    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      if ((ch === "+" || ch === "-") && depth === 0 && i > 0) {
        terms.push(cur);
        cur = ch;
      } else {
        cur += ch;
      }
    }
    if (cur) terms.push(cur);
    return terms.map(t => t.trim()).filter(Boolean);
  }

  function renderSteps(container, steps) {
    if (!container) return;
    if (!steps || !steps.length) { container.innerHTML = ""; return; }
    container.innerHTML =
      "<strong>Step-by-step derivation</strong>\n" +
      steps.map((s, i) => `${i + 1}. ${s}`).join("\n");
  }

  // ---------- Hook steps into existing Solve/Diff/Int buttons ----------
  // We WRAP the existing buttons so the original handlers still run first.
  function wrapHandler(btn, afterFn) {
    if (!btn) return;
    btn.addEventListener("click", () => {
      // Run after the original handler has had a chance to update the UI
      setTimeout(afterFn, 0);
    });
  }

  waitFor(() => {
    // ---- Solve: add steps ----
    const solveBtn = $safe("sym-solve-btn");
    if (solveBtn) {
      wrapHandler(solveBtn, () => {
        const raw = $safe("sym-solve-input").value.trim();
        const variable = $safe("sym-solve-var").value.trim() || "x";
        const stepsEl = $safe("sym-solve-steps");

        // Detect quadratic: contains x^2 and no other variable
        const quad = raw.match(/^\s*([+-]?\d*\.?\d*)\s*\*?\s*([a-zA-Z])\s*\^\s*2\s*([+-]\s*\d*\.?\d*)\s*\*?\s*\2\s*([+-]\s*\d*\.?\d*)\s*=\s*0\s*$/);
        if (quad) {
          const a = quad[1] === "" || quad[1] === "+" ? 1 : quad[1] === "-" ? -1 : parseFloat(quad[1]);
          const b = quad[3] ? parseFloat(quad[3].replace(/\s+/g, "")) : 0;
          const c = quad[4] ? parseFloat(quad[4].replace(/\s+/g, "")) : 0;
          renderSteps(stepsEl, buildSteps({ a, b, c }, variable, "solve-quadratic"));
          return;
        }

        // Linear: contains = and single variable, no ^2
        if (raw.includes("=") && !raw.includes("^2") && !raw.includes("^3")) {
          const [lhs, rhs] = raw.split("=");
          renderSteps(stepsEl, buildSteps({ lhs, rhs }, variable, "solve-linear"));
          return;
        }

        // Fallback: generic
        renderSteps(stepsEl, [
          "Parse input as a general equation.",
          "Isolate the target variable symbolically.",
          "Verify each solution by substitution."
        ]);
      });
    }

    // ---- Differentiate: add steps ----
    const diffBtn = $safe("sym-diff-btn");
    if (diffBtn) {
      wrapHandler(diffBtn, () => {
        const input = $safe("sym-diff-input").value.trim();
        const variable = $safe("sym-diff-var").value.trim() || "x";
        const stepsEl = $safe("sym-diff-steps");
        if (!input) return;
        renderSteps(stepsEl, buildSteps(input, variable, "diff"));
      });
    }

    // ---- Integrate: add steps ----
    const intBtn = $safe("sym-int-btn");
    if (intBtn) {
      wrapHandler(intBtn, () => {
        const input = $safe("sym-int-input").value.trim();
        const variable = $safe("sym-int-var").value.trim() || "x";
        const stepsEl = $safe("sym-int-steps");
        if (!input) return;
        renderSteps(stepsEl, buildSteps(input, variable, "int"));
      });
    }
  });

  // ---------- UI INJECTION: new panels inside symbolic engine ----------
  waitFor(() => {
    const symPanel = document.querySelector('[data-sym-section="solve"]');
    if (!symPanel) return;
    // Extend the solve tab with sub-tabs for Systems and Complex
    injectAdvancedTabs();
    injectSystemsPanel();
    injectMatrixPanel();
    injectComplexPanel();
  });

  function injectAdvancedTabs() {
    const tabsBar = document.querySelector(".sym-tabs");
    if (!tabsBar || tabsBar.dataset.extended) return;
    tabsBar.dataset.extended = "1";

    const extra = [
      { key: "systems", label: "Systems" },
      { key: "matrices", label: "Matrices" },
      { key: "complex", label: "Complex" }
    ];

    extra.forEach(({ key, label }) => {
      const btn = document.createElement("button");
      btn.className = "sym-tab";
      btn.dataset.sym = key;
      btn.textContent = label;
      btn.addEventListener("click", () => {
        document.querySelectorAll(".sym-tab").forEach(t =>
          t.classList.toggle("active", t === btn));
        document.querySelectorAll(".sym-section").forEach(s =>
          s.classList.toggle("active", s.dataset.symSection === key));
      });
      tabsBar.appendChild(btn);
    });
  }

  function addSection(key, title, html) {
    if (document.querySelector(`[data-sym-section="${key}"]`)) return;
    const container = document.querySelector("#panel-symbolic");
    if (!container) return;
    const section = document.createElement("div");
    section.className = "sym-section";
    section.dataset.symSection = key;
    section.innerHTML = `<div class="panel-title">${title}</div>${html}`;
    container.appendChild(section);
  }

  // ---------- SYSTEMS OF 3+ EQUATIONS ----------
  function injectSystemsPanel() {
    addSection("systems", "🔗 Systems of Equations", `
      <label>Enter one equation per line (use <code>=</code>)</label>
      <textarea id="sys-input" rows="5" placeholder="x + y + z = 6
2x - y + z = 3
x + 2y - 3z = -4"></textarea>
      <label>Variables (comma-separated)</label>
      <input type="text" id="sys-vars" placeholder="x, y, z" value="x, y, z">
      <div class="sym-examples">
        <button data-fill-sys="3x3linear">3×3 Linear</button>
        <button data-fill-sys="4x4linear">4×4 Linear</button>
        <button data-fill-sys="nonlinear">Non-linear</button>
        <button data-fill-sys="underdet">Underdetermined</button>
      </div>
      <button id="sys-btn">Solve System</button>
      <div class="katex-output" id="sys-result">—</div>
      <div class="sym-solutions" id="sys-solutions"></div>
      <div class="sym-steps" id="sys-steps"></div>
    `);

    // Example fillers
    const presets = {
      "3x3linear": {
        eq: "x + y + z = 6\n2x - y + z = 3\nx + 2y - 3z = -4",
        vars: "x, y, z"
      },
      "4x4linear": {
        eq: "w + x + y + z = 10\n2w - x + 3y + 0z = 5\nw + 2x - y + z = 8\n3w + x + y - 2z = 3",
        vars: "w, x, y, z"
      },
      "nonlinear": {
        eq: "x^2 + y^2 = 25\nx - y = 1",
        vars: "x, y"
      },
      "underdet": {
        eq: "x + y + z = 6\nx - y = 0",
        vars: "x, y, z"
      }
    };
    document.querySelectorAll("[data-fill-sys]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = presets[btn.dataset.fillSys];
        if (!p) return;
        document.getElementById("sys-input").value = p.eq;
        document.getElementById("sys-vars").value = p.vars;
      });
    });

    // Wire the solve button
    document.getElementById("sys-btn").addEventListener("click", () => {
      const raw = document.getElementById("sys-input").value.trim();
      const varsRaw = document.getElementById("sys-vars").value.trim();
      const outEl = document.getElementById("sys-result");
      const solsEl = document.getElementById("sys-solutions");
      const stepsEl = document.getElementById("sys-steps");
      solsEl.innerHTML = "";

      if (!raw) {
        renderTex(outEl, "\\text{Enter at least one equation}", "Enter equations");
        return;
      }

      const equations = raw.split(/\n+/).map(l => l.trim()).filter(Boolean);
      const vars = varsRaw.split(/[,\s]+/).filter(Boolean);

      if (!vars.length) {
        renderTex(outEl, "\\text{Specify variables}", "Specify variables");
        return;
      }

      try {
        // Normalise each equation into A - B = 0
        const normalised = equations.map(eq => {
          if (eq.includes("=")) {
            const [l, r] = eq.split("=");
            return `(${l}) - (${r})`;
          }
          return eq;
        });

        // nerdamer.solveEquations accepts an array for systems
        const solutions = nerdamer.solveEquations(normalised, vars);

        // Render the system as KaTeX
        const tex = normalised.map(e => e.replace(/\*/g, "\\cdot")).join(" \\\\ ");
        renderTex(outEl,
          `\\begin{cases} ${tex} \\end{cases}`,
          normalised.join("; "));

        if (!solutions || !solutions.length) {
          renderTex(outEl, "\\text{No solution or solver could not resolve}", "No solution");
          renderSteps(stepsEl, ["Solver returned no result. Check that the system is consistent."]);
          return;
        }

        // Render each solution
        solutions.forEach((sol, i) => {
          const card = document.createElement("div");
          card.className = "sym-solution";
          const label = `Equation ${i + 1}`;
          const texSol = sol.replace(/\*/g, " \\cdot ");
          card.innerHTML =
            `<span class="sol-label">${label}</span>` +
            `<span class="sol-body" data-tex="${texSol.replace(/"/g, '&quot;')}"></span>`;
          solsEl.appendChild(card);
          renderTex(card.querySelector(".sol-body"), texSol, sol);
        });

        // Steps
        const steps = [
          `Parsed ${equations.length} equations in ${vars.length} unknowns (${vars.join(", ")}).`,
          `Normalised each equation to the form <em>f(...) = 0</em>.`,
          `Applied substitution / elimination via nerdamer's linear & non-linear solver.`,
          `<strong>Solutions found:</strong> ${solutions.length} expression(s).`
        ];
        renderSteps(stepsEl, steps);

        addLogEntry(`🧠 System (${vars.length} vars) solved: ${solutions.join(" | ")}`);
      } catch (err) {
        renderTex(outEl, "\\text{Error solving system}", "Error: " + err.message);
        renderSteps(stepsEl, ["Error: " + err.message]);
      }
    });
  }

  // ---------- MATRIX SYMBOLIC OPERATIONS ----------
  function injectMatrixPanel() {
    addSection("matrices", "🔢 Symbolic Matrix Operations", `
      <p class="field-note">Matrices can contain symbols (x, y, a, b). Use commas between entries, semicolons between rows.</p>
      <label>Matrix A (rows separated by ;)</label>
      <input type="text" id="mat-a" placeholder="a, b; c, d" value="a, b; c, d">
      <label>Matrix B (optional, for A·B / A+B)</label>
      <input type="text" id="mat-b" placeholder="e, f; g, h" value="e, f; g, h">
      <label>Operation</label>
      <select id="mat-op">
        <option value="det">det(A)</option>
        <option value="inv">A⁻¹</option>
        <option value="transpose">Aᵀ</option>
        <option value="trace">tr(A)</option>
        <option value="mul">A · B</option>
        <option value="add">A + B</option>
        <option value="eigen">Eigenvalues (char. poly)</option>
      </select>
      <div class="sym-examples">
        <button data-fill-mat="2x2">2×2 general</button>
        <button data-fill-mat="3x3">3×3 general</button>
        <button data-fill-mat="numeric">Numeric</button>
        <button data-fill-mat="rotation">Rotation</button>
      </div>
      <button id="mat-btn">Compute</button>
      <div class="katex-output" id="mat-result">—</div>
      <div class="sym-steps" id="mat-steps"></div>
    `);

    const presets = {
      "2x2":    { a: "a, b; c, d", b: "e, f; g, h" },
      "3x3":    { a: "a, b, c; d, e, f; g, h, i", b: "1, 0, 0; 0, 1, 0; 0, 0, 1" },
      "numeric":{ a: "1, 2; 3, 4", b: "5, 6; 7, 8" },
      "rotation":{ a: "cos(t), -sin(t); sin(t), cos(t)", b: "1, 0; 0, 1" }
    };
    document.querySelectorAll("[data-fill-mat]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = presets[btn.dataset.fillMat];
        if (!p) return;
        document.getElementById("mat-a").value = p.a;
        document.getElementById("mat-b").value = p.b;
      });
    });

    document.getElementById("mat-btn").addEventListener("click", () => {
      const aRaw = document.getElementById("mat-a").value.trim();
      const bRaw = document.getElementById("mat-b").value.trim();
      const op = document.getElementById("mat-op").value;
      const outEl = document.getElementById("mat-result");
      const stepsEl = document.getElementById("mat-steps");

      if (!aRaw) {
        renderTex(outEl, "\\text{Enter matrix A}", "Enter matrix A");
        return;
      }

      const parseMat = (raw) => raw.split(";").map(row =>
        row.split(",").map(cell => cell.trim()).filter(Boolean)
      );

      try {
        const A = parseMat(aRaw);
        const rows = A.length, cols = A[0].length;
        const toNerdMatrix = (M) =>
          "[" + M.map(r => "[" + r.join(",") + "]").join(",") + "]";
        const AM = toNerdMatrix(A);

        let resultTex = "";
        let resultPlain = "";
        let steps = [];

        if (op === "det") {
          if (rows !== cols) throw new Error("Determinant requires a square matrix");
          const d = nerdamer(`determinant(${AM})`);
          resultTex = `\\det(A) = ${nerdToTex(d)}`;
          resultPlain = `det(A) = ${d.toString()}`;
          steps = [
            `Matrix A is ${rows}×${cols}.`,
            `Compute determinant via cofactor expansion (nerdamer handles symbolics).`,
            `<strong>Result:</strong> ${d.toString()}`
          ];
        }
        else if (op === "inv") {
          if (rows !== cols) throw new Error("Inverse requires a square matrix");
          const inv = nerdamer(`invert(${AM})`);
          resultTex = `A^{-1} = ${nerdToTex(inv)}`;
          resultPlain = `A⁻¹ = ${inv.toString()}`;
          steps = [
            `Check that det(A) ≠ 0 (required for invertibility).`,
            `Compute the adjugate matrix and divide by det(A).`,
            `<strong>Result:</strong> ${inv.toString()}`
          ];
        }
        else if (op === "transpose") {
          const t = nerdamer(`transpose(${AM})`);
          resultTex = `A^{T} = ${nerdToTex(t)}`;
          resultPlain = `Aᵀ = ${t.toString()}`;
          steps = [`Swap rows and columns of A.`, `<strong>Result:</strong> ${t.toString()}`];
        }
        else if (op === "trace") {
          if (rows !== cols) throw new Error("Trace requires a square matrix");
          const tr = nerdamer(`trace(${AM})`);
          resultTex = `\\mathrm{tr}(A) = ${nerdToTex(tr)}`;
          resultPlain = `trace(A) = ${tr.toString()}`;
          steps = [`Sum the diagonal entries.`, `<strong>Result:</strong> ${tr.toString()}`];
        }
        else if (op === "mul") {
          if (!bRaw) throw new Error("Matrix B required");
          const B = parseMat(bRaw);
          if (A[0].length !== B.length) throw new Error("Inner dimensions must match for A·B");
          const BM = toNerdMatrix(B);
          const prod = nerdamer(`matrixmultiply(${AM}, ${BM})`);
          resultTex = `A \\cdot B = ${nerdToTex(prod)}`;
          resultPlain = `A·B = ${prod.toString()}`;
          steps = [
            `Each entry (A·B)ᵢⱼ = Σ Aᵢₖ · Bₖⱼ`,
            `<strong>Result:</strong> ${prod.toString()}`
          ];
        }
        else if (op === "add") {
          if (!bRaw) throw new Error("Matrix B required");
          const B = parseMat(bRaw);
          if (B.length !== rows || B[0].length !== cols)
            throw new Error("A and B must have the same dimensions");
          const BM = toNerdMatrix(B);
          const sum = nerdamer(`matadd(${AM}, ${BM})`);
          resultTex = `A + B = ${nerdToTex(sum)}`;
          resultPlain = `A+B = ${sum.toString()}`;
          steps = [`Add corresponding entries.`, `<strong>Result:</strong> ${sum.toString()}`];
        }
        else if (op === "eigen") {
          if (rows !== cols) throw new Error("Eigenvalues require a square matrix");
          // Build A − λI symbolically and compute its determinant
          const lambda = "L"; // use L as placeholder for λ
          const AI = A.map((row, i) =>
            row.map((cell, j) => i === j ? `(${cell}) - ${lambda}` : `(${cell})`)
          );
          const AIM = toNerdMatrix(AI);
          const charPoly = nerdamer(`expand(determinant(${AIM}))`);
          resultTex = `\\det(A - \\lambda I) = ${nerdToTex(charPoly)}`;
          resultPlain = `char poly = ${charPoly.toString()}`;
          steps = [
            `Form A − λI.`,
            `Compute det(A − λI) to get the characteristic polynomial.`,
            `<strong>Characteristic polynomial:</strong> ${charPoly.toString()}`,
            `Solve for λ to get eigenvalues.`
          ];
        }

        renderTex(outEl, resultTex, resultPlain);
        renderSteps(stepsEl, steps);
        addLogEntry(`🧠 Matrix ${op}: ${resultPlain.slice(0, 80)}`);
      } catch (err) {
        renderTex(outEl, "\\text{Error}", "Error: " + err.message);
        renderSteps(stepsEl, ["Error: " + err.message]);
      }
    });
  }

  // ---------- COMPLEX NUMBER SOLVING ----------
  function injectComplexPanel() {
    addSection("complex", "🧮 Complex-Number Solver", `
      <p class="field-note">Use <code>i</code> for the imaginary unit. Operations: +, -, *, /, ^, abs, arg, conj, re, im.</p>
      <label>Expression</label>
      <input type="text" id="cx-input" placeholder="e.g. (3 + 4i) * (1 - 2i)">
      <label>Operation mode</label>
      <select id="cx-mode">
        <option value="eval">Evaluate (symbolic + numeric)</option>
        <option value="polar">Polar form (r, θ)</option>
        <option value="roots">n-th roots of a complex number</option>
        <option value="solve">Solve polynomial with complex roots</option>
      </select>
      <div class="grid-2">
        <input type="number" id="cx-n" placeholder="n (for roots)" value="3" step="1">
        <input type="text" id="cx-poly" placeholder="Polynomial in z (for solve)" value="z^2 + 1">
      </div>
      <div class="sym-examples">
        <button data-fill-cx="mul">Multiply</button>
        <button data-fill-cx="div">Divide</button>
        <button data-fill-cx="pow">Power</button>
        <button data-fill-cx="euler">Euler's formula</button>
      </div>
      <button id="cx-btn">Compute</button>
      <div class="katex-output" id="cx-result">—</div>
      <div class="sym-steps" id="cx-steps"></div>
    `);

    const presets = {
      mul:  "(3 + 4i) * (1 - 2i)",
      div:  "(3 + 4i) / (1 - 2i)",
      pow:  "(1 + i)^8",
      euler:"e^(i*pi)"
    };
    document.querySelectorAll("[data-fill-cx]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = presets[btn.dataset.fillCx];
        if (p) document.getElementById("cx-input").value = p;
      });
    });

    document.getElementById("cx-btn").addEventListener("click", () => {
      const input = document.getElementById("cx-input").value.trim();
      const mode = document.getElementById("cx-mode").value;
      const n = parseInt(document.getElementById("cx-n").value, 10) || 3;
      const poly = document.getElementById("cx-poly").value.trim();
      const outEl = document.getElementById("cx-result");
      const stepsEl = document.getElementById("cx-steps");

      try {
        if (mode === "eval") {
          if (!input) {
            renderTex(outEl, "\\text{Enter a complex expression}", "Enter expression");
            return;
          }
          const symbolic = nerdamer(input, { i: "i" });
          const texResult = nerdToTex(symbolic);
          const plain = symbolic.toString();

          // Numeric value using mathjs
          let numeric = "";
          try {
            const numVal = math.evaluate(input.replace(/i/g, "i"));
            numeric = math.format(numVal, { precision: 10 });
          } catch (e) { numeric = "(numeric eval unavailable)"; }

          renderTex(outEl,
            `${texResult} \\;\\approx\\; ${texSafe(numeric)}`,
            `${plain} ≈ ${numeric}`);

          renderSteps(stepsEl, [
            `Interpret <em>i</em> as the imaginary unit (i² = −1).`,
            `Evaluate using complex arithmetic rules.`,
            `<strong>Symbolic:</strong> ${plain}`,
            `<strong>Numeric:</strong> ${numeric}`
          ]);
          addLogEntry(`🧮 Complex eval: ${plain}`);
        }

        else if (mode === "polar") {
          if (!input) return;
          // Numeric conversion via mathjs
          const v = math.evaluate(input);
          const re = math.re(v), im = math.im(v);
          const r = Math.hypot(re, im);
          const theta = Math.atan2(im, re);
          renderTex(outEl,
            `z = ${re.toFixed(4)} + ${im.toFixed(4)}i \\;=\\; ${r.toFixed(4)}\\, e^{i \\cdot ${theta.toFixed(4)}}`,
            `r = ${r.toFixed(4)}, θ = ${theta.toFixed(4)} rad (${(theta * 180 / Math.PI).toFixed(2)}°)`);
          renderSteps(stepsEl, [
            `Compute modulus: r = √(Re² + Im²) = ${r.toFixed(4)}`,
            `Compute argument: θ = atan2(Im, Re) = ${theta.toFixed(4)} rad`,
            `<strong>Polar form:</strong> z = r·e^(iθ)`
          ]);
          addLogEntry(`🧮 Polar: r=${r.toFixed(4)}, θ=${theta.toFixed(4)}`);
        }

        else if (mode === "roots") {
          if (!input) return;
          const v = math.evaluate(input);
          const re = math.re(v), im = math.im(v);
          const r = Math.hypot(re, im);
          const theta = Math.atan2(im, re);
          const rootR = Math.pow(r, 1 / n);
          const list = [];
          for (let k = 0; k < n; k++) {
            const angle = (theta + 2 * Math.PI * k) / n;
            const kr = rootR * Math.cos(angle);
            const ki = rootR * Math.sin(angle);
            list.push(`${kr.toFixed(4)} ${ki >= 0 ? "+" : "-"} ${Math.abs(ki).toFixed(4)}i`);
          }
          renderTex(outEl,
            `z_k = r^{1/n} e^{i(\\theta + 2\\pi k)/n}, \\; k = 0..${n - 1}`,
            list.join(" ; "));
          renderSteps(stepsEl, list.map((l, i) => `Root ${i + 1}: ${l}`));
          addLogEntry(`🧮 ${n} complex roots computed`);
        }

        else if (mode === "solve") {
          if (!poly) return;
          const solutions = nerdamer.solveEquations(poly, "z");
          renderTex(outEl,
            solutions.map((s, i) => `z_{${i + 1}} = ${nerdToTex(s)}`).join("\\\\"),
            solutions.map(s => s.toString()).join(", "));
          renderSteps(stepsEl, [
            `Solve polynomial ${poly} = 0 over the complex plane.`,
            `Roots: ${solutions.map(s => s.toString()).join(", ")}`
          ]);
          addLogEntry(`🧮 Complex roots of ${poly}: ${solutions.join(", ")}`);
        }
      } catch (err) {
        renderTex(outEl, "\\text{Error}", "Error: " + err.message);
        renderSteps(stepsEl, ["Error: " + err.message]);
      }
    });
  }

  console.log("[Symbolic Advanced] loaded: steps, systems, matrices, complex");
})();

// ============================================================
// 24. ADD NEW FORMULAS TO THE RAILS
// ============================================================
// Extend the FORMULAS.symbolic array with the new categories' formulas
if (typeof FORMULAS !== "undefined" && FORMULAS.symbolic) {
  FORMULAS.symbolic.push(
    { t: "System Cramer's Rule", e: "xᵢ = det(Aᵢ) / det(A)",       d: "Linear systems" },
    { t: "Matrix Inverse (2×2)", e: "A⁻¹ = (1/det)·adj(A)",         d: "Symbolic inversion" },
    { t: "Characteristic Poly", e: "det(A − λI) = 0",               d: "Eigenvalues" },
    { t: "Complex Modulus",     e: "|z| = √(Re² + Im²)",            d: "Distance from origin" },
    { t: "Complex Argument",    e: "arg(z) = atan2(Im, Re)",        d: "Angle in polar form" },
    { t: "De Moivre",           e: "(r·e^(iθ))ⁿ = rⁿ·e^(inθ)",       d: "Complex powers" },
    { t: "Euler's Formula",     e: "e^(iθ) = cos θ + i·sin θ",      d: "Bridge to complex" },
    { t: "Integration by Parts", e: "∫u dv = uv − ∫v du",           d: "Product rule reverse" },
    { t: "Chain Rule (composite)", e: "d/dx f(g(x)) = f'g'",        d: "Composite diff" },
    { t: "Gaussian Integral",   e: "∫₋∞^∞ e^(−x²) dx = √π",         d: "Famous definite int" }
  );
}
// ============================================================
// 25. SYMBOLIC NOTEBOOK + LATEX EXPORT + PLOTTING
//     · LaTeX export of any symbolic result (copy / download .tex)
//     · Canvas graph plotting with variable substitution
//     · Notebook mode: chain operations, save/load sessions
// ============================================================
(function initNotebookAndPlot() {
  // ---------- Utilities ----------
  function waitFor(cb, tries = 0) {
    if (window.nerdamer && window.math && window.katex) return cb();
    if (tries > 80) return console.warn("[Notebook] libs timeout");
    setTimeout(() => waitFor(cb, tries + 1), 100);
  }

  const $n = (id) => document.getElementById(id);
  const texSafe = (s) => String(s).replace(/\\/g, "\\backslash ");

  function toastMsg(msg, ms = 2200) {
    if (typeof toast === "function") toast(msg, ms);
    else console.log(msg);
  }

  // ============================================================
  // A. LATEX EXPORT — attach to every KaTeX output panel
  // ============================================================
  function attachLatexButtons() {
    // Every element with class "katex-output" gets an export bar
    document.querySelectorAll(".katex-output").forEach((el, idx) => {
      if (el.dataset.latexReady) return;
      el.dataset.latexReady = "1";

      const bar = document.createElement("div");
      bar.className = "latex-export-bar";
      bar.style.cssText = "display:flex; gap:6px; margin-top:6px; justify-content:flex-end;";

      const copyBtn = document.createElement("button");
      copyBtn.className = "small ghost";
      copyBtn.textContent = "📋 Copy LaTeX";
      copyBtn.title = "Copy the LaTeX source of this result";
      copyBtn.style.cssText = "width:auto; padding:4px 8px; font-size:.75rem; margin:0;";

      const dlBtn = document.createElement("button");
      dlBtn.className = "small ghost";
      dlBtn.textContent = "⬇ .tex";
      dlBtn.title = "Download as LaTeX file";
      dlBtn.style.cssText = "width:auto; padding:4px 8px; font-size:.75rem; margin:0;";

      copyBtn.addEventListener("click", () => {
        const tex = extractLatexFrom(el);
        if (!tex) return toastMsg("No LaTeX found");
        navigator.clipboard.writeText(tex)
          .then(() => toastMsg("LaTeX copied"))
          .catch(() => toastMsg("Copy failed"));
      });

      dlBtn.addEventListener("click", () => {
        const tex = extractLatexFrom(el);
        if (!tex) return toastMsg("No LaTeX found");
        const body =
          "% Generated by Earl's Workstation\n" +
          "\\documentclass{article}\n" +
          "\\usepackage{amsmath,amssymb}\n" +
          "\\begin{document}\n" +
          "\\[" + tex + "\\]\n" +
          "\\end{document}\n";
        const blob = new Blob([body], { type: "application/x-tex" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `earl-result-${Date.now()}.tex`;
        a.click();
        URL.revokeObjectURL(url);
        toastMsg("Downloaded .tex");
      });

      bar.appendChild(copyBtn);
      bar.appendChild(dlBtn);
      el.parentNode.insertBefore(bar, el.nextSibling);
    });
  }

  // Extract LaTeX from a KaTeX-rendered element
  function extractLatexFrom(el) {
    // KaTeX stores the original TeX in an annotation element
    const ann = el.querySelector('annotation[encoding="application/x-tex"]');
    if (ann) return ann.textContent;
    // Fallback: use the plain text
    return el.textContent.trim();
  }

  // ============================================================
  // B. PLOTTER — 2D canvas function plotter with variable slider
  // ============================================================
  function buildPlotterUI(container) {
    if (!container) return;
    if (container.dataset.plotReady) return;
    container.dataset.plotReady = "1";

    container.innerHTML = `
      <div class="panel-title">📈 Function Plotter</div>
      <label>f(x) = </label>
      <input type="text" id="plot-fx" placeholder="e.g. sin(x) * x^2" value="sin(x)">
      <div class="grid-3">
        <input type="number" id="plot-xmin" placeholder="x min" value="-10" step="any">
        <input type="number" id="plot-xmax" placeholder="x max" value="10"  step="any">
        <input type="number" id="plot-samples" placeholder="Samples" value="400" step="1">
      </div>
      <label>Optional parameter (slider)</label>
      <div class="grid-3">
        <input type="text" id="plot-param" placeholder="param name" value="a">
        <input type="number" id="plot-pmin"  placeholder="min" value="-5" step="any">
        <input type="number" id="plot-pmax"  placeholder="max" value="5"  step="any">
      </div>
      <input type="range" id="plot-param-slider" min="-5" max="5" step="0.05" value="1" style="width:100%;">
      <div class="field-note">Parameter <span id="plot-param-label">a = 1.00</span></div>
      <div class="sym-examples">
        <button data-plot="sin(x) * x^2">sin(x)·x²</button>
        <button data-plot="e^(-x^2)">Gaussian</button>
        <button data-plot="a * sin(x)">a·sin(x)</button>
        <button data-plot="x^3 - 3*x">Cubic</button>
        <button data-plot="tan(x)">tan(x)</button>
        <button data-plot="1/x">1/x</button>
      </div>
      <button id="plot-btn">Plot</button>
      <canvas id="plot-canvas" height="260" style="background:#fff; border-radius:8px;"></canvas>
      <div class="field-note" id="plot-status">Ready.</div>
    `;

    // Examples
    document.querySelectorAll("[data-plot]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.getElementById("plot-fx").value = btn.dataset.plot;
        drawPlot();
      });
    });

    // Param slider live
    const slider = document.getElementById("plot-param-slider");
    slider.addEventListener("input", () => {
      const v = parseFloat(slider.value);
      document.getElementById("plot-param-label").textContent =
        `${document.getElementById("plot-param").value} = ${v.toFixed(2)}`;
      drawPlot();
    });

    document.getElementById("plot-btn").addEventListener("click", drawPlot);

    // First draw
    setTimeout(drawPlot, 100);
  }

  function drawPlot() {
    const canvas = $n("plot-canvas");
    if (!canvas) return;
    const status = $n("plot-status");
    let plotConfig;
    try {
      plotConfig = window.ZerashSpecialInputValidation.validatePlot({
        expression: $n("plot-fx").value,
        xmin: $n("plot-xmin").value,
        xmax: $n("plot-xmax").value,
        samples: $n("plot-samples").value,
        parameter: $n("plot-param").value,
        parameterValue: $n("plot-param-slider").value
      });
    } catch (error) { status.textContent = error.message; return; }
    const { expression: fx, xmin, xmax, samples, parameter: paramName, parameterValue: paramVal } = plotConfig;

    // Compile with mathjs for speed
    let compiled;
    try {
      compiled = math.compile(fx);
    } catch (e) {
      status.textContent = "Parse error: " + e.message;
      return;
    }

    const scope = {};
    scope[paramName] = paramVal;

    const dpr = window.devicePixelRatio || 1;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    // Sample values
    const pts = [];
    let ymin = Infinity, ymax = -Infinity;
    for (let i = 0; i <= samples; i++) {
      const x = xmin + (xmax - xmin) * (i / samples);
      scope.x = x;
      let y;
      try { y = compiled.evaluate(scope); } catch (e) { y = NaN; }
      if (typeof y !== "number" || !Number.isFinite(y) || Math.abs(y) > 1e12) y = NaN;
      pts.push({ x, y });
      if (!isNaN(y)) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    }
    if (!isFinite(ymin) || !isFinite(ymax)) {
      status.textContent = "No valid samples in range.";
      return;
    }
    // Pad y range a bit
    const padY = (ymax - ymin) * 0.1 || 1;
    ymin -= padY; ymax += padY;

    // Grid
    const padL = 40, padR = 10, padT = 10, padB = 24;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const xToPx = (x) => padL + ((x - xmin) / (xmax - xmin)) * innerW;
    const yToPx = (y) => padT + innerH - ((y - ymin) / (ymax - ymin)) * innerH;

    // Axes
    ctx.strokeStyle = "#bbb";
    ctx.lineWidth = 1;
    // y = 0 line
    if (0 >= ymin && 0 <= ymax) {
      ctx.beginPath();
      ctx.moveTo(padL, yToPx(0));
      ctx.lineTo(padL + innerW, yToPx(0));
      ctx.stroke();
    }
    // x = 0 line
    if (0 >= xmin && 0 <= xmax) {
      ctx.beginPath();
      ctx.moveTo(xToPx(0), padT);
      ctx.lineTo(xToPx(0), padT + innerH);
      ctx.stroke();
    }

    // Axis labels
    ctx.fillStyle = "#666";
    ctx.font = "11px Segoe UI";
    ctx.textAlign = "right";
    ctx.fillText(ymax.toFixed(2), padL - 4, padT + 10);
    ctx.fillText(ymin.toFixed(2), padL - 4, padT + innerH);
    ctx.textAlign = "center";
    ctx.fillText(xmin.toFixed(2), padL, H - 6);
    ctx.fillText(xmax.toFixed(2), padL + innerW, H - 6);

    // Curve
    ctx.strokeStyle = getComputedStyle(document.documentElement)
      .getPropertyValue("--accent") || "#007bff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    let started = false;
    pts.forEach(p => {
      if (isNaN(p.y)) { started = false; return; }
      const px = xToPx(p.x), py = yToPx(p.y);
      if (!started) { ctx.moveTo(px, py); started = true; }
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    status.textContent = `Plotted ${fx} on [${xmin}, ${xmax}], ${paramName} = ${paramVal.toFixed(2)}`;
  }

  // ============================================================
  // C. NOTEBOOK MODE — chain symbolic operations
  // ============================================================
  function buildNotebookUI(container) {
    if (!container) return;
    if (container.dataset.nbReady) return;
    container.dataset.nbReady = "1";

    container.innerHTML = `
      <div class="panel-title">📓 Symbolic Notebook</div>
      <p class="field-note">Chain operations. Each cell's result becomes available as <code>#n</code> (e.g. #0, #1) in later cells.</p>

      <div id="nb-cells" class="nb-cells"></div>

      <button id="nb-add" class="small">➕ Add Cell</button>
      <button id="nb-clear" class="small ghost">🗑 Clear All</button>
      <button id="nb-save" class="small ghost">💾 Save</button>
      <button id="nb-load" class="small ghost">📂 Load</button>
      <button id="nb-export" class="small ghost">⬇ Export LaTeX</button>

      <div class="field-note">Tip: use <code>#0</code>, <code>#1</code> etc. in expressions to reference prior results.</div>
    `;

    document.getElementById("nb-add").addEventListener("click", () => addNotebookCell());
    document.getElementById("nb-clear").addEventListener("click", () => {
      document.getElementById("nb-cells").innerHTML = "";
      nbState.cells = [];
      nbState.counter = 0;
      toastMsg("Notebook cleared");
    });
    document.getElementById("nb-save").addEventListener("click", saveNotebook);
    document.getElementById("nb-load").addEventListener("click", loadNotebook);
    document.getElementById("nb-export").addEventListener("click", exportNotebookLatex);

    // Load from localStorage on first build
    const saved = localStorage.getItem("earl_notebook");
    if (saved) {
      try {
        const data = JSON.parse(saved);
        data.cells.forEach(cell => addNotebookCell(cell));
        nbState.counter = data.counter || data.cells.length;
      } catch (e) { /* ignore */ }
    } else {
      // Start with two example cells
      addNotebookCell({ op: "diff", expr: "x^3 + 5x^2 - 2x + 1", variable: "x" });
      addNotebookCell({ op: "int",  expr: "#0", variable: "x" });
    }
  }

  const nbState = { cells: [], counter: 0 };

  function addNotebookCell(preset) {
    const cellsEl = document.getElementById("nb-cells");
    const idx = nbState.counter++;
    const wrapper = document.createElement("div");
    wrapper.className = "nb-cell";
    wrapper.dataset.idx = idx;
    wrapper.innerHTML = `
      <div class="nb-cell-header">
        <span class="nb-cell-num">#${idx}</span>
        <select class="nb-op">
          <option value="diff">Differentiate</option>
          <option value="int">Integrate</option>
          <option value="simplify">Simplify</option>
          <option value="solve">Solve (expr = 0)</option>
          <option value="eval">Evaluate (numeric)</option>
          <option value="expand">Expand</option>
          <option value="factor">Factor</option>
        </select>
        <button class="small ghost nb-run">▶ Run</button>
        <button class="small ghost nb-del">✕</button>
      </div>
      <input type="text" class="nb-expr" placeholder="expression">
      <input type="text" class="nb-var" placeholder="variable" value="x" style="width:90px; display:inline-block;">
      <div class="katex-output nb-out">—</div>
      <div class="sym-steps nb-steps"></div>
    `;
    cellsEl.appendChild(wrapper);

    // Populate preset
    if (preset) {
      wrapper.querySelector(".nb-op").value = preset.op || "diff";
      wrapper.querySelector(".nb-expr").value = preset.expr || "";
      wrapper.querySelector(".nb-var").value = preset.variable || "x";
    }

    // Wire buttons
    wrapper.querySelector(".nb-run").addEventListener("click", () => runNotebookCell(idx));
    wrapper.querySelector(".nb-del").addEventListener("click", () => {
      wrapper.remove();
      nbState.cells = nbState.cells.filter(c => c.idx !== idx);
      toastMsg(`Cell #${idx} removed`);
    });

    // Track state
    nbState.cells.push({
      idx,
      op: preset?.op || "diff",
      expr: preset?.expr || "",
      variable: preset?.variable || "x"
    });

    // Auto-run the preset
    if (preset) setTimeout(() => runNotebookCell(idx), 50);
  }

  function resolveRefs(expr) {
    // Replace #n with the string result of cell n
    return expr.replace(/#(\d+)/g, (_, n) => {
      const cell = nbState.cells.find(c => c.idx === parseInt(n, 10));
      if (!cell || !cell.result) return "0";
      return `(${cell.result})`;
    });
  }

  function runNotebookCell(idx) {
    const wrapper = document.querySelector(`.nb-cell[data-idx="${idx}"]`);
    if (!wrapper) return;
    const op = wrapper.querySelector(".nb-op").value;
    const rawExpr = wrapper.querySelector(".nb-expr").value.trim();
    const variable = wrapper.querySelector(".nb-var").value.trim() || "x";
    const outEl = wrapper.querySelector(".nb-out");
    const stepsEl = wrapper.querySelector(".nb-steps");

    if (!rawExpr) {
      outEl.textContent = "Enter an expression";
      return;
    }

    const expr = resolveRefs(rawExpr);

    // Update state
    const cell = nbState.cells.find(c => c.idx === idx);
    if (cell) { cell.op = op; cell.expr = rawExpr; cell.variable = variable; }

    try {
      let resultStr = "";
      let tex = "";
      let steps = [];

      if (op === "diff") {
        const r = nerdamer(`diff(${expr}, ${variable})`);
        resultStr = r.toString();
        tex = `\\frac{d}{d${variable}}\\left(${expr}\\right) = ${r.toTeX()}`;
        steps = [
          `Input: f(${variable}) = ${expr}`,
          `Derivative: ${resultStr}`
        ];
      }
      else if (op === "int") {
        const r = nerdamer(`integrate(${expr}, ${variable})`);
        resultStr = r.toString();
        tex = `\\int ${expr}\\, d${variable} = ${r.toTeX()} + C`;
        steps = [
          `Input: ${expr}`,
          `Antiderivative: ${resultStr} + C`
        ];
      }
      else if (op === "simplify") {
        const r = nerdamer(`simplify(${expr})`);
        resultStr = r.toString();
        tex = r.toTeX();
        steps = [`Simplified: ${resultStr}`];
      }
      else if (op === "expand") {
        const r = nerdamer(`expand(${expr})`);
        resultStr = r.toString();
        tex = r.toTeX();
        steps = [`Expanded: ${resultStr}`];
      }
      else if (op === "factor") {
        const r = nerdamer(`factor(${expr})`);
        resultStr = r.toString();
        tex = r.toTeX();
        steps = [`Factored: ${resultStr}`];
      }
      else if (op === "solve") {
        const sols = nerdamer.solveEquations(expr, variable);
        resultStr = sols.map(s => s.toString()).join(", ");
        tex = sols.map((s, i) => `${variable}_{${i + 1}} = ${s.toTeX()}`).join("\\\\");
        steps = sols.map((s, i) => `Solution ${i + 1}: ${s.toString()}`);
      }
      else if (op === "eval") {
        const v = math.evaluate(expr);
        resultStr = math.format(v, { precision: 12 });
        tex = `\\text{${texSafe(resultStr)}}`;
        steps = [`Numeric: ${resultStr}`];
      }

      if (cell) cell.result = resultStr;

      // Render
      if (window.katex && katex.render) {
        try { katex.render(tex, outEl, { throwOnError: false, displayMode: true }); }
        catch { outEl.textContent = resultStr; }
      } else {
        outEl.textContent = resultStr;
      }

      stepsEl.innerHTML = "<strong>Steps</strong>\n" +
        steps.map((s, i) => `${i + 1}. ${escapeMathHtml(s)}`).join("\n");

      // Add LaTeX button to this cell's output if not present
      attachLatexButtons();

      addLogEntry(`📓 #${idx} ${op}: ${resultStr.slice(0, 60)}`);
    } catch (err) {
      outEl.textContent = "Error: " + err.message;
      if (cell) cell.result = "";
    }
  }

  function saveNotebook() {
    const data = {
      counter: nbState.counter,
      cells: nbState.cells.map(c => ({
        idx: c.idx, op: c.op, expr: c.expr, variable: c.variable
      }))
    };
    localStorage.setItem("earl_notebook", JSON.stringify(data));
    toastMsg("Notebook saved locally");
  }

  function loadNotebook() {
    const saved = localStorage.getItem("earl_notebook");
    if (!saved) return toastMsg("No saved notebook");
    try {
      const data = JSON.parse(saved);
      document.getElementById("nb-cells").innerHTML = "";
      nbState.cells = [];
      nbState.counter = data.counter || data.cells.length;
      data.cells.forEach(cell => addNotebookCell(cell));
      toastMsg("Notebook loaded");
    } catch (e) {
      toastMsg("Load failed: " + e.message);
    }
  }

  function exportNotebookLatex() {
    if (!nbState.cells.length) return toastMsg("Notebook empty");
    const lines = [
      "% Earl's Workstation — Symbolic Notebook",
      "\\documentclass{article}",
      "\\usepackage{amsmath,amssymb}",
      "\\begin{document}",
      "\\section*{Symbolic Notebook}"
    ];
    nbState.cells.forEach(c => {
      lines.push(`\\subsection*{Cell \\#${c.idx} (${c.op})}`);
      lines.push(`\\textbf{Input:} \\texttt{${escapeLatex(c.expr)}}`);
      if (c.result) {
        lines.push(`\\[ ${escapeLatex(c.result)} \\]`);
      }
      lines.push("");
    });
    lines.push("\\end{document}");

    const blob = new Blob([lines.join("\n")], { type: "application/x-tex" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `earl-notebook-${Date.now()}.tex`;
    a.click();
    URL.revokeObjectURL(url);
    toastMsg("Notebook exported");
  }

  function escapeLatex(s) {
    return String(s)
      .replace(/\\/g, "\\textbackslash ")
      .replace(/[{}]/g, m => "\\" + m)
      .replace(/[_^]/g, m => "\\" + m)
      .replace(/[#$%&]/g, m => "\\" + m);
  }

  // ============================================================
  // D. UI INJECTION — add three new tabs to the Symbolic Engine
  // ============================================================
  waitFor(() => {
    // Add new tabs
    const tabsBar = document.querySelector(".sym-tabs");
    if (tabsBar && !tabsBar.dataset.plotExt) {
      tabsBar.dataset.plotExt = "1";
      const extraTabs = [
        { key: "notebook", label: "Notebook" },
        { key: "plot",     label: "Plot" }
      ];
      extraTabs.forEach(({ key, label }) => {
        const btn = document.createElement("button");
        btn.className = "sym-tab";
        btn.dataset.sym = key;
        btn.textContent = label;
        btn.addEventListener("click", () => {
          document.querySelectorAll(".sym-tab").forEach(t =>
            t.classList.toggle("active", t === btn));
          document.querySelectorAll(".sym-section").forEach(s =>
            s.classList.toggle("active", s.dataset.symSection === key));
          if (key === "plot") setTimeout(drawPlot, 50);
        });
        tabsBar.appendChild(btn);
      });
    }

    // Add notebook section
    const panel = document.getElementById("panel-symbolic");
    if (panel && !document.querySelector('[data-sym-section="notebook"]')) {
      const nb = document.createElement("div");
      nb.className = "sym-section";
      nb.dataset.symSection = "notebook";
      panel.appendChild(nb);
      buildNotebookUI(nb);
    }

    // Add plot section
    if (panel && !document.querySelector('[data-sym-section="plot"]')) {
      const pl = document.createElement("div");
      pl.className = "sym-section";
      pl.dataset.symSection = "plot";
      panel.appendChild(pl);
      buildPlotterUI(pl);
    }

    // Attach LaTeX buttons to all existing katex outputs
    attachLatexButtons();

    // Observe for new katex-output elements
    const observer = new MutationObserver(() => attachLatexButtons());
    observer.observe(document.body, { childList: true, subtree: true });

    console.log("[Notebook+Plot] ready");
  });
})();

// ============================================================
// 26. ADD NOTEBOOK / PLOT STYLES DYNAMICALLY
// ============================================================
(function addNotebookStyles() {
  const style = document.createElement("style");
  style.textContent = `
    .nb-cells { display: flex; flex-direction: column; gap: 10px; margin: 10px 0; }
    .nb-cell {
      background: var(--input-bg);
      border: 1px solid var(--border-color);
      border-left: 4px solid var(--accent);
      border-radius: 10px;
      padding: 10px;
    }
    .nb-cell-header {
      display: flex; gap: 6px; align-items: center; flex-wrap: wrap;
      margin-bottom: 6px;
    }
    .nb-cell-num {
      font-weight: 700; font-size: .85rem;
      color: var(--accent);
      padding: 2px 8px;
      background: var(--accent-soft);
      border-radius: 6px;
      min-width: 34px;
      text-align: center;
    }
    .nb-op, .nb-expr, .nb-var {
      padding: 6px 8px; margin: 0;
      font-size: .85rem;
      width: auto;
    }
    .nb-op { min-width: 130px; }
    .nb-expr { flex: 1; min-width: 160px; }
    .nb-var { width: 70px; }
    .nb-cell .katex-output { margin-top: 6px; padding: 10px; font-size: .95rem; }
    .nb-cell .sym-steps { font-size: .75rem; margin-top: 6px; }
    .latex-export-bar { opacity: .7; transition: opacity .2s; }
    .latex-export-bar:hover { opacity: 1; }
    input[type="range"] {
      -webkit-appearance: none;
      appearance: none;
      height: 6px;
      border-radius: 3px;
      background: var(--border-color);
      outline: none;
      margin: 8px 0;
    }
    input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 18px; height: 18px;
      border-radius: 50%;
      background: var(--accent);
      cursor: pointer;
      box-shadow: 0 2px 6px var(--accent-soft);
    }
    input[type="range"]::-moz-range-thumb {
      width: 18px; height: 18px;
      border-radius: 50%;
      background: var(--accent);
      cursor: pointer;
      border: none;
    }
    #plot-canvas {
      border: 1px solid var(--border-color);
      background: #fff;
    }
    [data-theme="dark"] #plot-canvas { background: #1e272e; }
  `;
  document.head.appendChild(style);
})();
// ============================================================
// 27. ADVANCED NOTEBOOK FEATURES
//     · 3D plotting (surface + parametric)
//     · PDF export of the notebook (via jsPDF + html2canvas)
//     · Shareable notebook links (URL hash encoding)
//     · Real-time collaborative notebooks (WebRTC via PeerJS)
// ============================================================
(function initAdvancedNotebookFeatures() {
  // ---------- Utilities ----------
  function waitFor(cb, tries = 0) {
    if (window.nerdamer && window.math && window.katex) return cb();
    if (tries > 80) return console.warn("[AdvNB] libs timeout");
    setTimeout(() => waitFor(cb, tries + 1), 100);
  }
  const $a = (id) => document.getElementById(id);
  function toastMsg(msg, ms = 2200) {
    if (typeof toast === "function") toast(msg, ms);
    else console.log(msg);
  }

  // ============================================================
  // A. LOAD EXTERNAL LIBRARIES ON DEMAND
  // ============================================================
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load: " + src));
      document.head.appendChild(s);
    });
  }

  async function load3D() {
    // Three.js (CDN) — for 3D surface plotting
    if (window.THREE) return;
    await loadScript("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js");
  }
  async function loadPDF() {
    if (window.jspdf && window.html2canvas) return;
    await loadScript("https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js");
    await loadScript("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js");
  }
  async function loadPeer() {
    if (window.Peer) return;
    await loadScript("https://cdn.jsdelivr.net/npm/peerjs@1.5.2/dist/peerjs.min.js");
  }

  // ============================================================
  // B. 3D PLOTTER — Three.js surface plotting
  // ============================================================
  function build3DPlotterUI(container) {
    if (!container || container.dataset.p3dReady) return;
    container.dataset.p3dReady = "1";
    container.innerHTML = `
      <div class="panel-title">🧊 3D Surface Plotter</div>
      <label>z = f(x, y)</label>
      <input type="text" id="p3d-f" placeholder="e.g. sin(x) * cos(y)" value="sin(x) * cos(y)">
      <div class="grid-3">
        <input type="number" id="p3d-xmin" placeholder="x min" value="-5" step="any">
        <input type="number" id="p3d-xmax" placeholder="x max" value="5"  step="any">
        <input type="number" id="p3d-steps" placeholder="Grid N" value="40" step="1">
      </div>
      <div class="grid-3">
        <input type="number" id="p3d-ymin" placeholder="y min" value="-5" step="any">
        <input type="number" id="p3d-ymax" placeholder="y max" value="5"  step="any">
        <input type="text"   id="p3d-color" placeholder="color" value="blue">
      </div>
      <div class="sym-examples">
        <button data-p3d="sin(x)*cos(y)">sin·cos</button>
        <button data-p3d="x^2 + y^2">paraboloid</button>
        <button data-p3d="x^2 - y^2">saddle</button>
        <button data-p3d="e^(-(x^2+y^2)/2)">Gaussian</button>
        <button data-p3d="sin(sqrt(x^2+y^2))">ripple</button>
      </div>
      <button id="p3d-btn">Render 3D</button>
      <div id="p3d-container" style="position:relative; width:100%; height:340px; margin-top:8px; border-radius:8px; overflow:hidden; background:#111;">
        <div id="p3d-hint" style="position:absolute; inset:0; display:flex; align-items:center; justify-content:center; color:#bbb; font-size:.85rem; z-index:1;">Press "Render 3D"</div>
      </div>
      <div class="field-note" id="p3d-status">Ready.</div>
    `;
    document.querySelectorAll("[data-p3d]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.getElementById("p3d-f").value = btn.dataset.p3d;
        render3D();
      });
    });
    document.getElementById("p3d-btn").addEventListener("click", render3D);
  }

  let _3dRenderer = null, _3dScene = null, _3dCamera = null, _3dMesh = null, _3dAnimId = null;

  async function render3D() {
    const status = $a("p3d-status");
    const container = $a("p3d-container");
    if (!container) return;
    let surfaceConfig;
    try {
      surfaceConfig = window.ZerashSpecialInputValidation.validateSurface({
        expression: $a("p3d-f").value,
        xmin: $a("p3d-xmin").value,
        xmax: $a("p3d-xmax").value,
        ymin: $a("p3d-ymin").value,
        ymax: $a("p3d-ymax").value,
        steps: $a("p3d-steps").value
      });
    } catch (error) { status.textContent = error.message; return; }
    const { expression: fExpr, xmin, xmax, ymin, ymax, steps: N } = surfaceConfig;
    const colorInput = $a("p3d-color").value || "blue";
    try {
      status.textContent = "Loading Three.js...";
      await load3D();
    } catch (e) {
      status.textContent = "Failed to load 3D library (offline?).";
      return;
    }
    let compiled;
    try { compiled = math.compile(fExpr); }
    catch (e) { status.textContent = "Parse error: " + e.message; return; }

    // Sample grid
    const grid = [];
    let zmin = Infinity, zmax = -Infinity;
    for (let i = 0; i <= N; i++) {
      const row = [];
      for (let j = 0; j <= N; j++) {
        const x = xmin + (xmax - xmin) * (i / N);
        const y = ymin + (ymax - ymin) * (j / N);
        let z;
        try { z = compiled.evaluate({ x, y }); }
        catch { z = NaN; }
        if (typeof z !== "number" || !Number.isFinite(z) || Math.abs(z) > 1e12) z = NaN;
        row.push({ x, y, z });
        if (Number.isFinite(z)) {
          if (z < zmin) zmin = z;
          if (z > zmax) zmax = z;
        }
      }
      grid.push(row);
    }

    if (!Number.isFinite(zmin) || !Number.isFinite(zmax)) {
      status.textContent = "No valid surface samples in the selected range.";
      return;
    }

    // Build geometry
    const geometry = new THREE.BufferGeometry();
    const positions = [], colors = [];
    const color = new THREE.Color(colorInput);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const p00 = grid[i][j], p10 = grid[i+1][j], p11 = grid[i+1][j+1], p01 = grid[i][j+1];
        if (![p00, p10, p11, p01].every(p => Number.isFinite(p.z))) continue;
        const t = (z) => (z - zmin) / (zmax - zmin || 1);
        // Two triangles per quad
        const quad = [p00, p10, p11, p00, p11, p01];
        quad.forEach(p => {
          positions.push(p.x, p.z, p.y); // y↔z swap for standard orientation
          const shade = 0.4 + 0.6 * t(p.z);
          colors.push(color.r * shade, color.g * shade, color.b * shade);
        });
      }
    }
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshPhongMaterial({
      vertexColors: true, side: THREE.DoubleSide, shininess: 30, flatShading: false
    });
    const mesh = new THREE.Mesh(geometry, material);

    // Scene setup
    if (!_3dRenderer) {
      _3dRenderer = new THREE.WebGLRenderer({ antialias: true });
      _3dRenderer.setSize(container.clientWidth, container.clientHeight);
      _3dRenderer.setPixelRatio(window.devicePixelRatio || 1);
      _3dRenderer.setClearColor(0x111418);
      container.appendChild(_3dRenderer.domElement);
      _3dScene = new THREE.Scene();
      _3dCamera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 1000);
      _3dCamera.position.set(10, 10, 12);
      _3dCamera.lookAt(0, 0, 0);

      const light1 = new THREE.DirectionalLight(0xffffff, 1.0);
      light1.position.set(5, 10, 7);
      _3dScene.add(light1);
      const light2 = new THREE.DirectionalLight(0x8899ff, 0.4);
      light2.position.set(-5, -3, -7);
      _3dScene.add(light2);
      _3dScene.add(new THREE.AmbientLight(0x404060));

      // Simple mouse rotate
      let isDown = false, lastX = 0, lastY = 0;
      let rot = { x: 0, y: 0 };
      _3dRenderer.domElement.addEventListener("mousedown", e => {
        isDown = true; lastX = e.clientX; lastY = e.clientY;
      });
      window.addEventListener("mouseup", () => isDown = false);
      window.addEventListener("mousemove", e => {
        if (!isDown) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        rot.y += dx * 0.01;
        rot.x += dy * 0.01;
        rot.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, rot.x));
      });
      // Wheel zoom
      _3dRenderer.domElement.addEventListener("wheel", e => {
        e.preventDefault();
        _3dCamera.position.multiplyScalar(e.deltaY > 0 ? 1.1 : 0.9);
      }, { passive: false });

      function animate() {
        _3dAnimId = requestAnimationFrame(animate);
        if (_3dMesh) {
          // Update camera from rot
          const radius = _3dCamera.position.length();
          _3dCamera.position.x = radius * Math.cos(rot.x) * Math.sin(rot.y);
          _3dCamera.position.y = radius * Math.sin(rot.x);
          _3dCamera.position.z = radius * Math.cos(rot.x) * Math.cos(rot.y);
          _3dCamera.lookAt(0, 0, 0);
        }
        _3dRenderer.render(_3dScene, _3dCamera);
      }
      animate();
    } else {
      // Resize renderer to container
      _3dRenderer.setSize(container.clientWidth, container.clientHeight);
      _3dCamera.aspect = container.clientWidth / container.clientHeight;
      _3dCamera.updateProjectionMatrix();
    }

    if (_3dMesh) _3dScene.remove(_3dMesh);
    _3dMesh = mesh;
    _3dScene.add(_3dMesh);

    // Center & scale mesh
    const center = new THREE.Vector3();
    mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getCenter(center);
    mesh.position.sub(center);
    const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3()).length();
    const scale = 12 / size;
    mesh.scale.set(scale, scale, scale);

    _3dCamera.position.set(14, 14, 16);
    _3dCamera.lookAt(0, 0, 0);

    status.textContent = `Rendered z = ${fExpr} on [${xmin},${xmax}] × [${ymin},${ymax}]`;

    // Hide hint overlay
    const hint = $a("p3d-hint");
    if (hint) hint.style.display = "none";

    if (typeof addLogEntry === "function") {
      addLogEntry(`🧊 3D plot: z = ${fExpr}`);
    }
  }

  // ============================================================
  // C. PDF EXPORT — jsPDF + html2canvas
  // ============================================================
  async function exportNotebookPDF() {
    try {
      await loadPDF();
    } catch (e) {
      toastMsg("Failed to load PDF libs (offline?)");
      return;
    }
    const cellsEl = document.getElementById("nb-cells");
    if (!cellsEl || !cellsEl.children.length) return toastMsg("Notebook empty");

    toastMsg("Generating PDF...");

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 30;
    let cursorY = margin;

    pdf.setFontSize(18);
    pdf.text("Earl's Workstation — Symbolic Notebook", margin, cursorY);
    cursorY += 24;
    pdf.setFontSize(10);
    pdf.text("Generated: " + new Date().toLocaleString(), margin, cursorY);
    cursorY += 20;

    const cells = Array.from(cellsEl.children);
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      try {
        const canvas = await html2canvas(cell, { scale: 2, backgroundColor: "#ffffff" });
        const imgData = canvas.toDataURL("image/png");
        const imgW = pageW - margin * 2;
        const imgH = (canvas.height / canvas.width) * imgW;

        if (cursorY + imgH > pageH - margin) {
          pdf.addPage();
          cursorY = margin;
        }
        pdf.addImage(imgData, "PNG", margin, cursorY, imgW, imgH);
        cursorY += imgH + 12;
      } catch (e) {
        console.warn("Cell render failed", e);
      }
    }

    pdf.save(`earl-notebook-${Date.now()}.pdf`);
    toastMsg("PDF downloaded");
  }

  // ============================================================
  // D. SHAREABLE NOTEBOOK LINKS — URL hash
  // ============================================================
  function encodeNotebook() {
    try {
      const data = {
        c: (window.nbState?.cells || []).map(cell => ({
          i: cell.idx,
          o: cell.op,
          e: cell.expr,
          v: cell.variable
        }))
      };
      const json = JSON.stringify(data);
      return btoa(unescape(encodeURIComponent(json)));
    } catch (e) {
      console.warn("Encode failed", e);
      return "";
    }
  }

  function decodeNotebook(encoded) {
    try {
      const json = decodeURIComponent(escape(atob(encoded)));
      return JSON.parse(json);
    } catch (e) {
      console.warn("Decode failed", e);
      return null;
    }
  }

  function shareNotebook() {
    if (!window.nbState || !window.nbState.cells || !window.nbState.cells.length) {
      return toastMsg("Notebook empty");
    }
    const encoded = encodeNotebook();
    if (!encoded) return toastMsg("Encode failed");

    const url = `${location.origin}${location.pathname}#nb=${encoded}`;
    navigator.clipboard.writeText(url)
      .then(() => {
        toastMsg("Shareable link copied to clipboard");
        addLogEntry(`📤 Share link copied (${encoded.length} chars)`);
      })
      .catch(() => {
        prompt("Copy this shareable link:", url);
      });
  }

  function tryLoadFromHash() {
    const m = location.hash.match(/#nb=(.+)/);
    if (!m) return;
    const data = decodeNotebook(m[1]);
    if (!data || !data.c) return;

    // Wait for notebook UI to exist
    const tryApply = (attempts = 0) => {
      const cellsEl = document.getElementById("nb-cells");
      if (!cellsEl) {
        if (attempts < 50) return setTimeout(() => tryApply(attempts + 1), 100);
        return;
      }
      cellsEl.innerHTML = "";
      window.nbState = window.nbState || { cells: [], counter: 0 };
      window.nbState.cells = [];
      window.nbState.counter = 0;

      data.c.forEach(cell => {
        // Try to call the notebook's addNotebookCell; if not exposed, we
        // simulate by clicking the "Add Cell" button then filling fields.
        const addBtn = document.getElementById("nb-add");
        if (addBtn) addBtn.click();
      });

      setTimeout(() => {
        const wrappers = cellsEl.querySelectorAll(".nb-cell");
        wrappers.forEach((w, i) => {
          const c = data.c[i];
          if (!c) return;
          w.querySelector(".nb-op").value = c.o || "diff";
          w.querySelector(".nb-expr").value = c.e || "";
          w.querySelector(".nb-var").value = c.v || "x";
          const runBtn = w.querySelector(".nb-run");
          if (runBtn) runBtn.click();
        });
        toastMsg("Notebook loaded from shared link");
        addLogEntry("📥 Loaded shared notebook from URL");
      }, 300);
    };
    tryApply();
  }

  // ============================================================
  // E. REAL-TIME COLLABORATION — WebRTC via PeerJS
  // ============================================================
  const collab = {
    peer: null,
    conn: null,
    isHost: false,
    roomId: "",
    enabled: false
  };

  function buildCollabUI() {
    const panel = document.getElementById("panel-symbolic");
    if (!panel || document.getElementById("collab-section")) return;

    const section = document.createElement("div");
    section.className = "sym-section";
    section.dataset.symSection = "collab";
    section.id = "collab-section";
    section.innerHTML = `
      <div class="panel-title">🤝 Live Project Collaboration</div>
      <p class="field-note">Work together in one Symbolic Engine session. Notebook cells sync live, and completed symbolic calculations are shared with both users.</p>

      <div class="grid-2">
        <input type="text" id="collab-room" placeholder="Project name (e.g. Algebra project)" value="My shared project">
        <select id="collab-role">
          <option value="host">Create project room</option>
          <option value="guest">Join existing room</option>
        </select>
      </div>
      <label id="collab-peer-label">Room code (generated when you create the room)</label>
      <div class="grid-2">
        <input type="text" id="collab-peerid" placeholder="Room code appears here — guests paste it here" autocomplete="off">
        <button id="collab-copy" class="small ghost">📋 Copy code</button>
      </div>
      <div class="grid-2">
        <button id="collab-start" class="small">🔌 Start collaboration</button>
        <button id="collab-stop" class="small ghost" disabled>🛑 Leave room</button>
      </div>
      <div class="result-box" id="collab-status" style="font-size:.85rem;">Not connected</div>
      <div class="field-note">The host creates a unique room code and shares it with the other user. The guest selects “Join existing room”, pastes that code, and connects. Use HTTPS and allow the browser to connect to PeerJS.</div>
      <h4>Shared calculation activity</h4>
      <div class="field-note">Completed Solve, Differentiate, Integrate, Simplify and Evaluate results appear here for everyone in the room.</div>
      <div class="sym-steps" id="collab-activity" aria-live="polite">No shared calculations yet.</div>
      <h4>Connection activity</h4>
      <div class="sym-steps" id="collab-log"></div>
    `;
    panel.appendChild(section);

    // Add tab button
    const tabsBar = document.querySelector(".sym-tabs");
    if (tabsBar && !tabsBar.dataset.collabTab) {
      tabsBar.dataset.collabTab = "1";
      const btn = document.createElement("button");
      btn.className = "sym-tab";
      btn.dataset.sym = "collab";
      btn.textContent = "Collaborate";
      btn.addEventListener("click", () => {
        document.querySelectorAll(".sym-tab").forEach(t =>
          t.classList.toggle("active", t === btn));
        document.querySelectorAll(".sym-section").forEach(s =>
          s.classList.toggle("active", s.dataset.symSection === "collab"));
      });
      tabsBar.appendChild(btn);
    }

    document.getElementById("collab-start").addEventListener("click", startCollab);
    document.getElementById("collab-stop").addEventListener("click", stopCollab);
    document.getElementById("collab-copy").addEventListener("click", () => {
      const v = document.getElementById("collab-peerid").value.trim();
      if (!v) return toastMsg("No room code yet");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(v).then(() => toastMsg("Room code copied"));
      } else {
        document.getElementById("collab-peerid").select();
        toastMsg("Select and copy the room code");
      }
    });
    document.getElementById("collab-role").addEventListener("change", e => {
      const label = document.getElementById("collab-peer-label");
      const field = document.getElementById("collab-peerid");
      if (e.target.value === "host") {
        label.textContent = "Room code (generated when you create the room)";
        field.placeholder = "Room code appears here";
      } else {
        label.textContent = "Paste the room code from the host";
        field.placeholder = "Paste the host's room code";
      }
    });
    hookSymbolicCalculationSharing();
  }

  function collabLog(msg) {
    const el = document.getElementById("collab-log");
    if (!el) return;
    el.textContent = (el.textContent ? el.textContent + "\n" : "") + `• ${msg}`;
    el.scrollTop = el.scrollHeight;
  }

  // Share completed calculations from the five core symbolic tools.
  const symbolicCalculationTools = {
    "sym-solve-btn": { mode: "Solve", input: "sym-solve-input", variable: "sym-solve-var", result: "sym-solve-result" },
    "sym-diff-btn": { mode: "Differentiate", input: "sym-diff-input", variable: "sym-diff-var", result: "sym-diff-result" },
    "sym-int-btn": { mode: "Integrate", input: "sym-int-input", variable: "sym-int-var", result: "sym-int-result" },
    "sym-simp-btn": { mode: "Simplify", input: "sym-simp-input", result: "sym-simp-result" },
    "sym-eval-btn": { mode: "Evaluate", input: "sym-eval-input", result: "sym-eval-result" }
  };

  function showSharedCalculation(item) {
    const feed = document.getElementById("collab-activity");
    if (!feed || !item) return;
    if (feed.textContent.trim() === "No shared calculations yet.") feed.textContent = "";
    const card = document.createElement("div");
    card.style.cssText = "padding:8px 0;border-bottom:1px solid var(--border-color);";
    const heading = document.createElement("strong");
    heading.textContent = item.mode + " · " + (item.by || "Collaborator");
    const expression = document.createElement("div");
    expression.textContent = "Expression: " + (item.expression || "—");
    const result = document.createElement("div");
    result.textContent = "Result: " + (item.result || "Calculation submitted");
    const stamp = document.createElement("div");
    stamp.className = "field-note";
    stamp.textContent = new Date(item.at || Date.now()).toLocaleTimeString();
    card.append(heading, expression, result, stamp);
    feed.prepend(card);
    while (feed.children.length > 30) feed.lastElementChild.remove();
  }

  function shareSymbolicCalculation(buttonId) {
    const config = symbolicCalculationTools[buttonId];
    if (!config) return;
    const input = document.getElementById(config.input);
    const result = document.getElementById(config.result);
    const expression = input ? input.value.trim() : "";
    if (!expression) return;
    const item = {
      mode: config.mode,
      expression,
      variable: config.variable ? (document.getElementById(config.variable)?.value || "x") : "",
      result: result ? result.innerText.trim() : "",
      by: collab.isHost ? "Host" : "Guest",
      at: Date.now()
    };
    showSharedCalculation(item);
    if (collab.enabled && collab.conn && collab.conn.open) {
      try { collab.conn.send({ type: "shared-calculation", calculation: item }); }
      catch (e) { collabLog("Could not share calculation: " + e.message); }
    }
  }

  function hookSymbolicCalculationSharing() {
    Object.keys(symbolicCalculationTools).forEach(buttonId => {
      const button = document.getElementById(buttonId);
      if (!button || button.dataset.collabHooked) return;
      button.dataset.collabHooked = "1";
      button.addEventListener("click", () => {
        // Wait for the existing symbolic engine handler to finish computing.
        setTimeout(() => shareSymbolicCalculation(buttonId), 450);
      });
    });
  }

  async function startCollab() {
    try {
      await loadPeer();
    } catch (e) {
      return toastMsg("Failed to load PeerJS (offline?)");
    }
    const room = document.getElementById("collab-room").value.trim() || "earl-demo";
    const role = document.getElementById("collab-role").value;
    collab.isHost = (role === "host");
    collab.roomId = room;

    document.getElementById("collab-status").textContent = "Initializing...";
    document.getElementById("collab-start").disabled = true;

    try {
      if (collab.isHost) {
        // Host: create a unique PeerJS ID; this is the shareable room code.
        const slug = room.replace(/[^a-z0-9-]/gi, "").toLowerCase().slice(0, 20) || "project";
        const peerId = "earl-" + slug + "-" + Math.random().toString(36).slice(2, 8);
        collab.peer = new Peer(peerId, { debug: 1 });
        collab.peer.on("open", id => {
          document.getElementById("collab-peerid").value = id;
          document.getElementById("collab-status").textContent = `Waiting for guest... Hosted as ${id}`;
          collabLog("Host ready. Share Peer ID with guest.");
          document.getElementById("collab-stop").disabled = false;
          toastMsg("Hosting. Share Peer ID.");
        });
        collab.peer.on("connection", conn => {
          collab.conn = conn;
          setupConn();
          document.getElementById("collab-status").textContent = "Guest connected!";
          collabLog("Guest connected: " + conn.peer);
          // Push our current notebook state
          setTimeout(() => sendNotebookState(), 200);
        });
        collab.peer.on("error", err => {
          document.getElementById("collab-status").textContent = "Error: " + err.message;
          collabLog("Error: " + err.message);
          document.getElementById("collab-start").disabled = false;
        });
      } else {
        // Guest: join using the room code supplied by the host.
        const targetId = document.getElementById("collab-peerid").value.trim();
        if (!targetId) {
          document.getElementById("collab-start").disabled = false;
          return toastMsg("Paste the room code shared by the host");
        }
        collab.peer = new Peer({ debug: 1 });
        collab.peer.on("open", () => {
          collab.conn = collab.peer.connect(targetId, { reliable: true });
          setupConn();
          collabLog("Connecting to " + targetId);
        });
        collab.peer.on("error", err => {
          document.getElementById("collab-status").textContent = "Error: " + err.message;
          collabLog("Error: " + err.message);
          document.getElementById("collab-start").disabled = false;
        });
      }
    } catch (err) {
      document.getElementById("collab-status").textContent = "Setup failed: " + err.message;
      document.getElementById("collab-start").disabled = false;
    }
  }

  function setupConn() {
    collab.conn.on("open", () => {
      collab.enabled = true;
      document.getElementById("collab-status").textContent =
        (collab.isHost ? "Hosting" : "Connected") + " — live sync active";
      document.getElementById("collab-stop").disabled = false;
      collabLog("Connection open");
      // Hook notebook cell changes
      hookNotebookSync();
    });
    collab.conn.on("data", data => {
      handleRemoteMessage(data);
    });
    collab.conn.on("close", () => {
      collab.enabled = false;
      document.getElementById("collab-status").textContent = "Disconnected";
      collabLog("Connection closed");
      document.getElementById("collab-start").disabled = false;
      document.getElementById("collab-stop").disabled = true;
    });
    collab.conn.on("error", err => {
      collabLog("Conn error: " + err.message);
    });
  }

  function stopCollab() {
    if (collab.conn) { try { collab.conn.close(); } catch (e) {} }
    if (collab.peer) { try { collab.peer.destroy(); } catch (e) {} }
    collab.conn = null;
    collab.peer = null;
    collab.enabled = false;
    document.getElementById("collab-status").textContent = "Not connected";
    document.getElementById("collab-start").disabled = false;
    document.getElementById("collab-stop").disabled = true;
    collabLog("Stopped");
  }

  function sendNotebookState() {
    if (!collab.enabled || !collab.conn) return;
    try {
      const state = (window.nbState?.cells || []).map(c => ({
        idx: c.idx, op: c.op, expr: c.expr, variable: c.variable, result: c.result || ""
      }));
      collab.conn.send({ type: "notebook-full", state });
      collabLog("Sent full notebook state (" + state.length + " cells)");
    } catch (e) { collabLog("Send error: " + e.message); }
  }

  function broadcastCellUpdate(cell) {
    if (!collab.enabled || !collab.conn) return;
    try {
      collab.conn.send({
        type: "cell-update",
        cell: { idx: cell.idx, op: cell.op, expr: cell.expr, variable: cell.variable, result: cell.result || "" }
      });
    } catch (e) { /* ignore */ }
  }

  function handleRemoteMessage(data) {
    if (!data || !data.type) return;
    if (data.type === "notebook-full") {
      applyRemoteNotebook(data.state);
      collabLog("Received full notebook (" + data.state.length + " cells)");
    } else if (data.type === "cell-update") {
      applyRemoteCellUpdate(data.cell);
      collabLog("Cell #" + data.cell.idx + " updated");
    } else if (data.type === "shared-calculation") {
      showSharedCalculation(data.calculation);
      collabLog("Shared " + (data.calculation?.mode || "calculation") + " received");
    } else if (data.type === "request-state" && collab.isHost) {
      sendNotebookState();
    }
  }

  function applyRemoteNotebook(state) {
    const cellsEl = document.getElementById("nb-cells");
    if (!cellsEl) return;
    cellsEl.innerHTML = "";
    window.nbState = window.nbState || { cells: [], counter: 0 };
    window.nbState.cells = [];
    window.nbState.counter = 0;

    const addBtn = document.getElementById("nb-add");
    state.forEach(() => addBtn && addBtn.click());

    setTimeout(() => {
      const wrappers = cellsEl.querySelectorAll(".nb-cell");
      wrappers.forEach((w, i) => {
        const c = state[i];
        if (!c) return;
        w.querySelector(".nb-op").value = c.op;
        w.querySelector(".nb-expr").value = c.expr;
        w.querySelector(".nb-var").value = c.variable;
        const runBtn = w.querySelector(".nb-run");
        if (runBtn) runBtn.click();
      });
    }, 200);
  }

  function applyRemoteCellUpdate(cell) {
    const cellsEl = document.getElementById("nb-cells");
    if (!cellsEl) return;
    const wrapper = cellsEl.querySelector(`.nb-cell[data-idx="${cell.idx}"]`);
    if (!wrapper) return;
    // Update inputs without re-triggering broadcast
    wrapper.dataset.remote = "1";
    wrapper.querySelector(".nb-op").value = cell.op;
    wrapper.querySelector(".nb-expr").value = cell.expr;
    wrapper.querySelector(".nb-var").value = cell.variable;
    const runBtn = wrapper.querySelector(".nb-run");
    if (runBtn) runBtn.click();
    setTimeout(() => wrapper.dataset.remote = "", 100);
  }

  function hookNotebookSync() {
    if (!collab.enabled) return;
    const cellsEl = document.getElementById("nb-cells");
    if (!cellsEl) return;
    // MutationObserver on the notebook container to broadcast cell runs
    const obs = new MutationObserver(() => {
      // Debounced broadcast
      clearTimeout(hookNotebookSync._t);
      hookNotebookSync._t = setTimeout(() => {
        if (!collab.enabled) return;
        // Broadcast the current state of every cell
        const wrappers = document.querySelectorAll(".nb-cell");
        wrappers.forEach(w => {
          if (w.dataset.remote) return;
          const idx = parseInt(w.dataset.idx, 10);
          const cell = window.nbState?.cells?.find(c => c.idx === idx);
          if (cell) broadcastCellUpdate(cell);
        });
      }, 400);
    });
    obs.observe(cellsEl, { subtree: true, childList: true, characterData: true });
    collabLog("Notebook sync hooked");
  }

  // ============================================================
  // F. INJECT UI — new tabs
  // ============================================================
  waitFor(() => {
    // Add "3D", "Export", "Share", "Collaborate" buttons to the notebook UI
    const nbUI = document.querySelector('[data-sym-section="notebook"]');
    if (nbUI && !nbUI.dataset.advReady) {
      nbUI.dataset.advReady = "1";

      const bar = document.createElement("div");
      bar.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin:8px 0;";
      bar.innerHTML = `
        <button class="small ghost" id="nb-pdf">📄 Export PDF</button>
        <button class="small ghost" id="nb-share">🔗 Share Link</button>
      `;
      nbUI.insertBefore(bar, nbUI.querySelector("#nb-cells"));

      document.getElementById("nb-pdf").addEventListener("click", exportNotebookPDF);
      document.getElementById("nb-share").addEventListener("click", shareNotebook);
    }

    // Add 3D tab
    const panel = document.getElementById("panel-symbolic");
    if (panel && !document.querySelector('[data-sym-section="plot3d"]')) {
      const section = document.createElement("div");
      section.className = "sym-section";
      section.dataset.symSection = "plot3d";
      panel.appendChild(section);
      build3DPlotterUI(section);

      const tabsBar = document.querySelector(".sym-tabs");
      if (tabsBar) {
        const btn = document.createElement("button");
        btn.className = "sym-tab";
        btn.dataset.sym = "plot3d";
        btn.textContent = "3D Plot";
        btn.addEventListener("click", () => {
          document.querySelectorAll(".sym-tab").forEach(t =>
            t.classList.toggle("active", t === btn));
          document.querySelectorAll(".sym-section").forEach(s =>
            s.classList.toggle("active", s.dataset.symSection === "plot3d"));
          setTimeout(() => {
            if (_3dRenderer) {
              const c = document.getElementById("p3d-container");
              _3dRenderer.setSize(c.clientWidth, c.clientHeight);
              _3dCamera.aspect = c.clientWidth / c.clientHeight;
              _3dCamera.updateProjectionMatrix();
            }
          }, 60);
        });
        tabsBar.appendChild(btn);
      }
    }

    // Add Collaboration UI
    buildCollabUI();

    // Try to load notebook from URL hash
    tryLoadFromHash();

    console.log("[Advanced Notebook] ready: 3D · PDF · Share · Collab");
  });
})();

// ============================================================
// 28. EXTRA STYLES FOR NEW FEATURES
// ============================================================
(function addAdvancedStyles() {
  const style = document.createElement("style");
  style.textContent = `
    #p3d-container canvas {
      width: 100% !important;
      height: 100% !important;
      display: block;
      cursor: grab;
    }
    #p3d-container canvas:active { cursor: grabbing; }
    #collab-log { max-height: 140px; }
    .nb-cell[data-remote="1"] { opacity: 0.85; }
    @media (max-width: 700px) {
      #p3d-container { height: 240px !important; }
    }
  `;
  document.head.appendChild(style);
})();
// ============================================================
// 29. EQUATION OCR (Tesseract.js) + AI STEP EXPLANATIONS
// ============================================================
(function initOCRAndAI() {
  // ---------- Utilities ----------
  function waitFor(cb, tries = 0) {
    if (window.nerdamer && window.math && window.katex) return cb();
    if (tries > 80) return console.warn("[OCR/AI] libs timeout");
    setTimeout(() => waitFor(cb, tries + 1), 100);
  }
  const $o = (id) => document.getElementById(id);
  function toastMsg(msg, ms = 2200) {
    if (typeof toast === "function") toast(msg, ms);
    else console.log(msg);
  }
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed: " + src));
      document.head.appendChild(s);
    });
  }

  // ============================================================
  // A. MATH SYMBOL POST-PROCESSOR
  //     Tesseract reads symbols poorly. This cleans them up and
  //     converts common math-notation to a form nerdamer/mathjs understand.
  // ============================================================
  function normalizeMathText(raw) {
    if (!raw) return "";
    let s = String(raw);

    // Unicode → ASCII
    const map = {
      "×": "*", "·": "*", "∙": "*", "✕": "*",
      "÷": "/", "∕": "/", "⁄": "/",
      "−": "-", "–": "-", "—": "-", "‐": "-",
      "＋": "+", "＝": "=",
      "（": "(", "）": ")",
      "［": "[", "］": "]",
      "｛": "{", "｝": "}",
      "∫": "integral(", "∑": "sum(", "√": "sqrt",
      "²": "^2", "³": "^3", "⁴": "^4", "⁵": "^5",
      "¹": "^1", "⁰": "^0",
      "π": "pi", "θ": "theta", "α": "alpha",
      "β": "beta", "γ": "gamma", "λ": "lambda",
      "μ": "mu", "σ": "sigma", "ω": "omega",
      "∞": "Infinity",
      "≤": "<=", "≥": ">=", "≠": "!=",
      "±": "+/-",
      "≈": "~",
      "∂": "d",
      "Δ": "Delta",
      "→": "->",
      "…": "...",
      "’": "'", "‘": "'", "“": "\"", "”": "\"",
      "°": "deg"
    };
    for (const [k, v] of Object.entries(map)) {
      s = s.split(k).join(v);
    }

    // Common OCR confusions (contextual)
    s = s.replace(/(\d)\s*[oO]\s*(\d)/g, "$10$2");     // 1o2 → 102
    s = s.replace(/(\d)\s*[lI]\s*(\d)/g, "$11$2");     // 1l2 → 112
    s = s.replace(/\brn\b/g, "m");                      // rn → m
    s = s.replace(/\bvv\b/g, "w");                      // vv → w
    s = s.replace(/(^|[^\w])x(?=\^?\d)/g, "$1x");       // normalize x
    s = s.replace(/\bln\s*\(/gi, "ln(");
    s = s.replace(/\blog\s*_?\s*(\d+)\s*\(/gi, "log$1(");
    s = s.replace(/\bl0g\b/gi, "log");
    s = s.replace(/\bs1n\b/gi, "sin");
    s = s.replace(/\bc0s\b/gi, "cos");
    s = s.replace(/\bt4n\b/gi, "tan");
    s = s.replace(/\bcos\s*-\s*1\b/gi, "acos");
    s = s.replace(/\bsin\s*-\s*1\b/gi, "asin");
    s = s.replace(/\btan\s*-\s*1\b/gi, "atan");

    // Remove spaces between implicit multiplication like "2 x" → "2*x"
    s = s.replace(/(\d)\s+([a-zA-Z(])/g, "$1*$2");
    s = s.replace(/([a-zA-Z)])\s+(\d)/g, "$1*$2");
    s = s.replace(/\)\s*\(/g, ")*(");
    s = s.replace(/([a-zA-Z])\s*\(/g, (m, ch) => {
      // Don't insert * before function names
      const funcs = ["sin","cos","tan","asin","acos","atan","ln","log","sqrt","abs","exp"];
      for (const f of funcs) if (ch.toLowerCase() === f[0]) return m;
      return ch + "*(";
    });

    // Handle "x2" (meaning x²) when no ^ follows
    s = s.replace(/([a-zA-Z])(\d)(?![\d])/g, "$1^$2");

    // Collapse multiple spaces
    s = s.replace(/\s+/g, " ").trim();

    return s;
  }

  // ============================================================
  // B. OCR PANEL — camera + upload + recognition
  // ============================================================
  function buildOCRUI(container) {
    if (!container || container.dataset.ocrReady) return;
    container.dataset.ocrReady = "1";

    container.innerHTML = `
      <div class="panel-title">📷 Equation OCR — Camera → Equation</div>
      <p class="field-note">Snap or upload a photo of a typed/handwritten equation. Tesseract reads it, then we clean up math symbols and pipe it into the symbolic engine.</p>

      <div class="ocr-toolbar">
        <button class="small" id="ocr-cam">📸 Open Camera</button>
        <button class="small" id="ocr-upload-btn">📁 Upload Image</button>
        <button class="small ghost" id="ocr-clear">✕ Clear</button>
      </div>
      <input type="file" id="ocr-file" accept="image/*" capture="environment" style="display:none;">
      <input type="file" id="ocr-file-plain" accept="image/*" style="display:none;">

      <div id="ocr-video-wrap" style="display:none; position:relative; margin-top:8px;">
        <video id="ocr-video" autoplay playsinline muted style="width:100%; border-radius:8px; background:#000;"></video>
        <button class="small" id="ocr-snap" style="position:absolute; bottom:10px; left:50%; transform:translateX(-50%);">📸 Snap</button>
      </div>

      <div id="ocr-preview-wrap" style="display:none; margin-top:8px;">
        <img id="ocr-preview" style="width:100%; border-radius:8px; border:1px solid var(--border-color);">
      </div>

      <button id="ocr-run" style="margin-top:8px;">🔍 Recognize Equation</button>
      <div class="field-note" id="ocr-status">Ready. No image loaded.</div>

      <label style="margin-top:10px;">Raw OCR text</label>
      <textarea id="ocr-raw" rows="3" placeholder="Recognized text appears here..." style="font-family:monospace; font-size:.85rem;"></textarea>

      <label>Cleaned math (editable — feeds symbolic engine)</label>
      <textarea id="ocr-cleaned" rows="2" placeholder="Cleaned expression..." style="font-family:monospace; font-size:.95rem; font-weight:600;"></textarea>

      <div class="ocr-toolbar">
        <button class="small" id="ocr-to-solve">→ Solve</button>
        <button class="small" id="ocr-to-diff">→ Differentiate</button>
        <button class="small" id="ocr-to-int">→ Integrate</button>
        <button class="small ghost" id="ocr-to-nb">→ New Notebook Cell</button>
      </div>

      <div class="field-note" id="ocr-progress">Idle.</div>
    `;

    // -- Element refs --
    const video = $o("ocr-video");
    const videoWrap = $o("ocr-video-wrap");
    const previewWrap = $o("ocr-preview-wrap");
    const preview = $o("ocr-preview");
    const fileInput = $o("ocr-file");
    const filePlain = $o("ocr-file-plain");
    const status = $o("ocr-status");
    const progress = $o("ocr-progress");
    const rawTa = $o("ocr-raw");
    const cleanedTa = $o("ocr-cleaned");

    let currentFile = null;
    let stream = null;
    let previewUrl = null;

    async function setCurrentFile(file) {
      try {
        window.ZerashSpecialInputValidation.validateImageFile(file);
        if (typeof createImageBitmap === "function") {
          const bitmap = await createImageBitmap(file);
          try { window.ZerashSpecialInputValidation.validateImageDimensions(bitmap.width, bitmap.height); }
          finally { bitmap.close(); }
        }
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        currentFile = file;
        previewUrl = URL.createObjectURL(file);
        preview.src = previewUrl;
        previewWrap.style.display = "block";
        videoWrap.style.display = "none";
        status.textContent = "Image loaded: " + file.name;
      } catch (error) {
        currentFile = null;
        status.textContent = error.message;
      }
    }

    // -- Camera --
    $o("ocr-cam").addEventListener("click", async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 } }
        });
        video.srcObject = stream;
        videoWrap.style.display = "block";
        previewWrap.style.display = "none";
        status.textContent = "Camera live. Aim at equation and tap Snap.";
      } catch (e) {
        status.textContent = "Camera error: " + e.message;
      }
    });

    $o("ocr-snap").addEventListener("click", () => {
      if (!video.videoWidth) return;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext("2d").drawImage(video, 0, 0);
      canvas.toBlob(blob => {
        if (!blob) { status.textContent = "Could not capture the camera image."; return; }
        setCurrentFile(new File([blob], "snap.png", { type: "image/png" }));
        if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      }, "image/png");
    });

    // -- Upload --
    $o("ocr-upload-btn").addEventListener("click", () => filePlain.click());
    filePlain.addEventListener("change", e => {
      const f = e.target.files[0];
      if (!f) return;
      setCurrentFile(f);
      e.target.value = "";
    });

    // -- Clear --
    $o("ocr-clear").addEventListener("click", () => {
      currentFile = null;
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
      preview.removeAttribute("src");
      previewWrap.style.display = "none";
      videoWrap.style.display = "none";
      rawTa.value = "";
      cleanedTa.value = "";
      status.textContent = "Cleared.";
      progress.textContent = "Idle.";
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    });

    // -- Run OCR --
    $o("ocr-run").addEventListener("click", async () => {
      if (!currentFile) return toastMsg("Load or snap an image first");
      try {
        window.ZerashSpecialInputValidation.validateImageFile(currentFile);
        status.textContent = "Loading Tesseract...";
        if (!window.Tesseract) {
          await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js");
        }
        status.textContent = "Recognizing...";
        progress.textContent = "0%";

        const result = await Tesseract.recognize(currentFile, "eng+equ", {
          logger: m => {
            if (m.status === "recognizing text" && typeof m.progress === "number") {
              progress.textContent = Math.round(m.progress * 100) + "%";
            } else {
              progress.textContent = m.status || "";
            }
          }
        });

        const text = (result?.data?.text || "").trim();
        if (!text) throw new Error("No readable text was found. Try a clearer, well-lit image.");
        rawTa.value = text;
        const cleaned = normalizeMathText(text);
        cleanedTa.value = cleaned;

        progress.textContent = "Done";
        status.textContent = `Recognized ${text.length} characters. Review the cleaned math, then send to the engine.`;

        if (typeof addLogEntry === "function") {
          addLogEntry(`📷 OCR: ${cleaned.slice(0, 80)}`);
        }
      } catch (e) {
        status.textContent = "OCR failed: " + e.message;
        progress.textContent = "Error";
      }
    });

    // Re-clean when the user edits the raw text
    rawTa.addEventListener("input", () => {
      cleanedTa.value = normalizeMathText(rawTa.value);
    });

    // -- Send to engine --
    $o("ocr-to-solve").addEventListener("click", () => {
      const v = cleanedTa.value.trim();
      if (!v) return toastMsg("Nothing to send");
      const input = $o("sym-solve-input");
      const varInput = $o("sym-solve-var");
      // Detect variable: pick first letter that isn't a function name
      const reserved = ["e", "i", "pi"];
      const letters = Array.from(new Set(v.match(/[a-zA-Z]/g) || []))
        .filter(ch => !reserved.includes(ch))
        .filter(ch => !/^(s|i|n|c|o|t|a|g|l|q|r|p|x|d|m)$/.test(ch) || true);
      const variable = letters.find(ch => !"log sin cos tan".includes(ch)) || "x";

      if (input) input.value = v;
      if (varInput && variable) varInput.value = variable;

      // Switch to symbolic panel + solve tab
      const symSel = document.querySelector("#module-select");
      if (symSel) {
        symSel.value = "symbolic";
        symSel.dispatchEvent(new Event("change"));
      }
      document.querySelectorAll(".sym-tab").forEach(t =>
        t.classList.toggle("active", t.dataset.sym === "solve"));
      document.querySelectorAll(".sym-section").forEach(s =>
        s.classList.toggle("active", s.dataset.symSection === "solve"));

      setTimeout(() => {
        const btn = $o("sym-solve-btn");
        if (btn) btn.click();
      }, 150);
    });

    $o("ocr-to-diff").addEventListener("click", () => {
      const v = cleanedTa.value.trim();
      if (!v) return toastMsg("Nothing to send");
      const input = $o("sym-diff-input");
      const varInput = $o("sym-diff-var");
      if (input) input.value = v;
      if (varInput && !varInput.value) varInput.value = "x";

      const symSel = document.querySelector("#module-select");
      if (symSel) { symSel.value = "symbolic"; symSel.dispatchEvent(new Event("change")); }
      document.querySelectorAll(".sym-tab").forEach(t =>
        t.classList.toggle("active", t.dataset.sym === "diff"));
      document.querySelectorAll(".sym-section").forEach(s =>
        s.classList.toggle("active", s.dataset.symSection === "diff"));

      setTimeout(() => {
        const btn = $o("sym-diff-btn");
        if (btn) btn.click();
      }, 150);
    });

    $o("ocr-to-int").addEventListener("click", () => {
      const v = cleanedTa.value.trim();
      if (!v) return toastMsg("Nothing to send");
      const input = $o("sym-int-input");
      const varInput = $o("sym-int-var");
      if (input) input.value = v;
      if (varInput && !varInput.value) varInput.value = "x";

      const symSel = document.querySelector("#module-select");
      if (symSel) { symSel.value = "symbolic"; symSel.dispatchEvent(new Event("change")); }
      document.querySelectorAll(".sym-tab").forEach(t =>
        t.classList.toggle("active", t.dataset.sym === "int"));
      document.querySelectorAll(".sym-section").forEach(s =>
        s.classList.toggle("active", s.dataset.symSection === "int"));

      setTimeout(() => {
        const btn = $o("sym-int-btn");
        if (btn) btn.click();
      }, 150);
    });

    $o("ocr-to-nb").addEventListener("click", () => {
      const v = cleanedTa.value.trim();
      if (!v) return toastMsg("Nothing to send");
      const symSel = document.querySelector("#module-select");
      if (symSel) { symSel.value = "symbolic"; symSel.dispatchEvent(new Event("change")); }
      document.querySelectorAll(".sym-tab").forEach(t =>
        t.classList.toggle("active", t.dataset.sym === "notebook"));
      document.querySelectorAll(".sym-section").forEach(s =>
        s.classList.toggle("active", s.dataset.symSection === "notebook"));

      setTimeout(() => {
        const addBtn = $o("nb-add");
        if (addBtn) addBtn.click();
        setTimeout(() => {
          const cells = document.querySelectorAll(".nb-cell");
          const last = cells[cells.length - 1];
          if (!last) return;
          last.querySelector(".nb-op").value = "simplify";
          last.querySelector(".nb-expr").value = v;
          last.querySelector(".nb-run").click();
        }, 120);
      }, 120);
    });
  }

  // ============================================================
  // C. AI STEP-BY-STEP EXPLANATIONS
  //     Local, template-based "why" engine + optional LLM hook
  // ============================================================
  const AI_STATE = {
    provider: "local",        // "local" | "openai" | "gemini"
    apiKey: "",
    enabled: true
  };

  // ---------- Rule-based explainer ----------
  // Walks through the expression tree of common operations and
  // produces natural-language explanation of each step.
  function explainDiff(expr, variable) {
    const out = [];
    out.push(`<strong>Goal:</strong> Differentiate f(${variable}) = ${expr} with respect to ${variable}.`);

    // Simple sum-of-terms split
    const expanded = nerdamer(`expand(${expr})`).toString();
    const terms = splitAdditive(expanded);

    if (terms.length > 1) {
      out.push(`<strong>Step 1 — Expand:</strong> The expression expands to ${terms.length} additive terms.`);
      terms.forEach((t, i) => {
        out.push(`&nbsp;&nbsp;Term ${i+1}: ${t}`);
      });
      out.push(`<strong>Step 2 — Apply sum rule:</strong> d/d${variable}[A + B + ...] = d/d${variable}[A] + d/d${variable}[B] + ...`);
      terms.forEach((t, i) => {
        const d = nerdamer(`diff(${t}, ${variable})`).toString();
        out.push(`&nbsp;&nbsp;d/d${variable}(${t}) = ${d}`);
      });
    } else {
      out.push(`<strong>Step 1 — Identify structure:</strong> Single term / composite expression.`);
      out.push(explainSingleTermDiff(expr, variable));
    }
    const final = nerdamer(`diff(${expr}, ${variable})`).toString();
    out.push(`<strong>Final:</strong> f'(${variable}) = ${final}`);
    return out.join("\n");
  }

  function explainSingleTermDiff(expr, variable) {
    const s = expr.toLowerCase();
    if (/^[\d.]+$/.test(s))         return `&nbsp;&nbsp;<em>Constant rule:</em> d/dx(c) = 0.`;
    if (s === variable)             return `&nbsp;&nbsp;<em>Identity rule:</em> d/dx(x) = 1.`;
    if (s.includes("sin("))         return `&nbsp;&nbsp;<em>Sine rule:</em> d/dx[sin(u)] = cos(u) · u'.`;
    if (s.includes("cos("))         return `&nbsp;&nbsp;<em>Cosine rule:</em> d/dx[cos(u)] = −sin(u) · u'.`;
    if (s.includes("tan("))         return `&nbsp;&nbsp;<em>Tangent rule:</em> d/dx[tan(u)] = sec²(u) · u'.`;
    if (s.includes("ln("))          return `&nbsp;&nbsp;<em>Log rule:</em> d/dx[ln(u)] = u'/u.`;
    if (s.includes("e^"))           return `&nbsp;&nbsp;<em>Exponential rule:</em> d/dx[eᵘ] = eᵘ · u'.`;
    if (s.includes("sqrt("))        return `&nbsp;&nbsp;<em>Power rule (½):</em> d/dx[√u] = u' / (2√u).`;
    if (s.includes("*"))            return `&nbsp;&nbsp;<em>Product rule:</em> (uv)' = u'v + uv'.`;
    if (s.includes("/"))            return `&nbsp;&nbsp;<em>Quotient rule:</em> (u/v)' = (u'v − uv') / v².`;
    if (/\^/.test(s))               return `&nbsp;&nbsp;<em>Power rule:</em> d/dx[xⁿ] = n·xⁿ⁻¹.`;
    return `&nbsp;&nbsp;<em>Chain rule / combined rules applied.</em>`;
  }

  function explainInt(expr, variable) {
    const out = [];
    out.push(`<strong>Goal:</strong> Find ∫ ${expr} d${variable} (antiderivative).`);
    const expanded = nerdamer(`expand(${expr})`).toString();
    const terms = splitAdditive(expanded);
    if (terms.length > 1) {
      out.push(`<strong>Step 1 — Split:</strong> Integrate term-by-term:`);
      terms.forEach((t, i) => {
        const I = nerdamer(`integrate(${t}, ${variable})`).toString();
        out.push(`&nbsp;&nbsp;∫ ${t} d${variable} = ${I}`);
      });
    } else {
      out.push(`<strong>Step 1 — Apply standard integral:</strong>`);
      out.push(explainSingleTermInt(expr, variable));
    }
    const final = nerdamer(`integrate(${expr}, ${variable})`).toString();
    out.push(`<strong>Final:</strong> F(${variable}) = ${final} + C`);
    return out.join("\n");
  }

  function explainSingleTermInt(expr, variable) {
    const s = expr.toLowerCase();
    if (/^[\d.]+$/.test(s))   return `&nbsp;&nbsp;<em>Constant:</em> ∫ c dx = c·x.`;
    if (s === variable)       return `&nbsp;&nbsp;<em>Power rule:</em> ∫ x dx = x²/2.`;
    if (s.includes("sin("))   return `&nbsp;&nbsp;<em>Sine integral:</em> ∫ sin(u) du = −cos(u).`;
    if (s.includes("cos("))   return `&nbsp;&nbsp;<em>Cosine integral:</em> ∫ cos(u) du = sin(u).`;
    if (s.includes("e^"))     return `&nbsp;&nbsp;<em>Exponential:</em> ∫ eᵘ du = eᵘ.`;
    if (s.includes("1/"))     return `&nbsp;&nbsp;<em>Log rule:</em> ∫ (1/u) du = ln|u|.`;
    if (/\^/.test(s))         return `&nbsp;&nbsp;<em>Power rule:</em> ∫ xⁿ dx = xⁿ⁺¹/(n+1) for n ≠ −1.`;
    return `&nbsp;&nbsp;<em>Applied standard integral table.</em>`;
  }

  function explainSolve(input, variable) {
    const out = [];
    out.push(`<strong>Goal:</strong> Solve for ${variable} in: ${input}`);
    if (input.includes("=")) {
      out.push(`<strong>Step 1 — Rearrange:</strong> Move everything to one side to get f(${variable}) = 0.`);
    }
    const s = input.toLowerCase();
    if (/\^2/.test(s)) {
      out.push(`<strong>Step 2 — Identify quadratic:</strong> a${variable}² + b${variable} + c = 0 form.`);
      out.push(`&nbsp;&nbsp;Use the quadratic formula: ${variable} = (−b ± √(b² − 4ac)) / 2a.`);
      out.push(`&nbsp;&nbsp;Discriminant Δ = b² − 4ac determines the number of real roots.`);
    } else if (/\^3/.test(s)) {
      out.push(`<strong>Step 2 — Cubic:</strong> Try factoring or rational root theorem first.`);
      out.push(`&nbsp;&nbsp;Depress to remove the ${variable}² term (Cardano).`);
    } else if (s.includes("sin") || s.includes("cos") || s.includes("tan")) {
      out.push(`<strong>Step 2 — Trigonometric:</strong> Use inverse functions or unit-circle identities.`);
      out.push(`&nbsp;&nbsp;Consider the periodic nature — solutions repeat every 2π (or π for tan).`);
    } else {
      out.push(`<strong>Step 2 — Linear:</strong> Isolate ${variable} by inverse operations.`);
    }
    const solutions = nerdamer.solveEquations(input.includes("=")
      ? `(${input.split("=")[0]}) - (${input.split("=")[1]})`
      : input, variable);
    out.push(`<strong>Solutions:</strong> ${solutions.map(x => x.toString()).join(", ") || "none"}`);
    return out.join("\n");
  }

  function splitAdditive(expr) {
    const terms = [];
    let depth = 0, cur = "";
    for (let i = 0; i < expr.length; i++) {
      const ch = expr[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      if ((ch === "+" || ch === "-") && depth === 0 && i > 0) {
        terms.push(cur);
        cur = ch;
      } else cur += ch;
    }
    if (cur) terms.push(cur);
    return terms.map(t => t.trim()).filter(Boolean);
  }

  // ---------- Optional: OpenAI / Gemini ----------
  async function askLLM(prompt) {
    if (AI_STATE.provider === "local" || !AI_STATE.apiKey) {
      return null; // fall back to local explainer
    }
    try {
      if (AI_STATE.provider === "openai") {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + AI_STATE.apiKey
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [
              { role: "system", content: "You are a concise math tutor. Explain each algebraic step briefly. Use plain text, no markdown." },
              { role: "user", content: prompt }
            ],
            temperature: 0.2
          })
        });
        const j = await res.json();
        return j?.choices?.[0]?.message?.content || null;
      }
      if (AI_STATE.provider === "gemini") {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${AI_STATE.apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }]
            })
          }
        );
        const j = await res.json();
        return j?.candidates?.[0]?.content?.parts?.[0]?.text || null;
      }
    } catch (e) {
      console.warn("[LLM]", e);
      return "[LLM error: " + e.message + "]";
    }
    return null;
  }

  // ---------- Build AI UI panel ----------
  function buildAIUI(container) {
    if (!container || container.dataset.aiReady) return;
    container.dataset.aiReady = "1";

    container.innerHTML = `
      <div class="panel-title">🤖 AI Step-by-Step Explanations</div>
      <p class="field-note">Get plain-language <em>why</em> for each step. Works offline with the built-in explainer. Optionally connect OpenAI or Gemini for deeper explanations.</p>

      <label>Explain something specific</label>
      <input type="text" id="ai-expr" placeholder="e.g. x^3 + 5x^2 - 2x + 1">
      <div class="grid-2">
        <input type="text" id="ai-var" placeholder="variable" value="x">
        <select id="ai-op">
          <option value="diff">Differentiate</option>
          <option value="int">Integrate</option>
          <option value="solve">Solve = 0</option>
        </select>
      </div>
      <div class="sym-examples">
        <button data-ai="diff|x^3 + 5x^2 - 2x + 1">Diff polynomial</button>
        <button data-ai="diff|sin(x) * ln(x)">Product rule</button>
        <button data-ai="int|x^2 + 3x">Integrate</button>
        <button data-ai="solve|x^2 - 5x + 6 = 0">Quadratic</button>
      </div>
      <button id="ai-explain">💡 Explain Step by Step</button>

      <div class="ai-output" id="ai-output">—</div>
      <div class="ocr-toolbar">
        <button class="small ghost" id="ai-copy">📋 Copy</button>
        <button class="small ghost" id="ai-save-nb">→ Notebook</button>
      </div>

      <details style="margin-top:10px;">
        <summary style="cursor:pointer; font-weight:600; font-size:.9rem;">⚙ Optional: Connect an LLM</summary>
        <p class="field-note">Your API key is kept in memory only for this page session and sent directly to the selected provider. It is not saved in browser storage. Re-enter it after reloading the page.</p>
        <div class="grid-2">
          <select id="ai-provider">
            <option value="local">Local (offline)</option>
            <option value="openai">OpenAI (GPT-4o-mini)</option>
            <option value="gemini">Google Gemini 1.5 Flash</option>
          </select>
          <input type="password" id="ai-key" placeholder="API key (optional)">
        </div>
        <button class="small" id="ai-save-key">💾 Save Settings</button>
        <div class="field-note" id="ai-key-status">Not connected — using local explainer.</div>
      </details>
    `;

    // Persist provider preference only. Never store provider API keys in browser storage.
    try {
      const saved = JSON.parse(localStorage.getItem("earl_ai") || "{}");
      if (saved.provider && ["local", "openai", "gemini"].includes(saved.provider)) {
        $o("ai-provider").value = saved.provider;
        AI_STATE.provider = saved.provider;
      }
      if (saved.apiKey) localStorage.setItem("earl_ai", JSON.stringify({ provider: saved.provider || "local" }));
      updateAIStatus();
    } catch {}

    $o("ai-save-key").addEventListener("click", () => {
      AI_STATE.provider = $o("ai-provider").value;
      AI_STATE.apiKey = $o("ai-key").value.trim();
      localStorage.setItem("earl_ai", JSON.stringify({ provider: AI_STATE.provider }));
      updateAIStatus();
      toastMsg(AI_STATE.apiKey ? "Provider selected for this page session. API key was not saved." : "Provider preference saved. No API key stored.");
    });

    function updateAIStatus() {
      const el = $o("ai-key-status");
      if (!el) return;
      if (AI_STATE.provider === "local" || !AI_STATE.apiKey) {
        el.textContent = "Using local explainer (offline, no API key required).";
      } else {
        el.textContent = `Connected to ${AI_STATE.provider.toUpperCase()}. Deeper explanations enabled.`;
      }
    }

    document.querySelectorAll("[data-ai]").forEach(btn => {
      btn.addEventListener("click", () => {
        const [op, expr] = btn.dataset.ai.split("|");
        $o("ai-op").value = op;
        $o("ai-expr").value = expr;
        $o("ai-explain").click();
      });
    });

    $o("ai-explain").addEventListener("click", async () => {
      const expr = $o("ai-expr").value.trim();
      const variable = $o("ai-var").value.trim() || "x";
      const op = $o("ai-op").value;
      const outEl = $o("ai-output");
      if (!expr) { outEl.textContent = "Enter an expression."; return; }

      outEl.textContent = "Thinking...";

      // 1) Local explanation
      let local = "";
      try {
        if (op === "diff")       local = explainDiff(expr, variable);
        else if (op === "int")   local = explainInt(expr, variable);
        else                     local = explainSolve(expr, variable);
      } catch (e) {
        local = "Local explainer error: " + e.message;
      }

      // 2) Optional LLM augmentation
      if (AI_STATE.provider !== "local" && AI_STATE.apiKey) {
        const prompt = `Explain step by step how to ${op === "diff" ? "differentiate" : op === "int" ? "integrate" : "solve"}: ${expr} (variable ${variable}). Be concise.`;
        const llm = await askLLM(prompt);
        if (llm) {
          outEl.innerHTML =
            `<div style="margin-bottom:8px;"><strong>🤖 ${AI_STATE.provider.toUpperCase()}</strong>\n${escapeHtml(llm)}</div>` +
            `<hr style="margin:8px 0; opacity:.3;">` +
            `<div><strong>📐 Local derivation</strong>\n${local}</div>`;
          if (typeof addLogEntry === "function") addLogEntry(`🤖 AI explain (${AI_STATE.provider}): ${expr}`);
          return;
        }
      }

      outEl.innerHTML = local;
      if (typeof addLogEntry === "function") addLogEntry(`💡 Explain ${op}: ${expr}`);
    });

    $o("ai-copy").addEventListener("click", () => {
      const txt = $o("ai-output").innerText;
      if (!txt || txt === "—") return toastMsg("Nothing to copy");
      navigator.clipboard.writeText(txt).then(() => toastMsg("Copied"));
    });

    $o("ai-save-nb").addEventListener("click", () => {
      const txt = $o("ai-expr").value.trim();
      if (!txt) return toastMsg("Nothing to send");
      const symSel = document.querySelector("#module-select");
      if (symSel) { symSel.value = "symbolic"; symSel.dispatchEvent(new Event("change")); }
      document.querySelectorAll(".sym-tab").forEach(t =>
        t.classList.toggle("active", t.dataset.sym === "notebook"));
      document.querySelectorAll(".sym-section").forEach(s =>
        s.classList.toggle("active", s.dataset.symSection === "notebook"));
      setTimeout(() => {
        const addBtn = $o("nb-add");
        if (addBtn) addBtn.click();
        setTimeout(() => {
          const cells = document.querySelectorAll(".nb-cell");
          const last = cells[cells.length - 1];
          if (!last) return;
          last.querySelector(".nb-op").value = $o("ai-op").value;
          last.querySelector(".nb-expr").value = txt;
          last.querySelector(".nb-var").value = $o("ai-var").value || "x";
          last.querySelector(".nb-run").click();
        }, 120);
      }, 120);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, m => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  // ============================================================
  // D. INJECT PANELS + TABS
  // ============================================================
  waitFor(() => {
    const panel = document.getElementById("panel-symbolic");
    if (!panel) return;

    // --- OCR section ---
    if (!document.querySelector('[data-sym-section="ocr"]')) {
      const s = document.createElement("div");
      s.className = "sym-section";
      s.dataset.symSection = "ocr";
      panel.appendChild(s);
      buildOCRUI(s);

      const tabsBar = document.querySelector(".sym-tabs");
      if (tabsBar) {
        const btn = document.createElement("button");
        btn.className = "sym-tab";
        btn.dataset.sym = "ocr";
        btn.textContent = "OCR";
        btn.addEventListener("click", () => {
          document.querySelectorAll(".sym-tab").forEach(t =>
            t.classList.toggle("active", t === btn));
          document.querySelectorAll(".sym-section").forEach(sec =>
            sec.classList.toggle("active", sec.dataset.symSection === "ocr"));
        });
        tabsBar.appendChild(btn);
      }
    }

    // --- AI section ---
    if (!document.querySelector('[data-sym-section="ai"]')) {
      const s = document.createElement("div");
      s.className = "sym-section";
      s.dataset.symSection = "ai";
      panel.appendChild(s);
      buildAIUI(s);

      const tabsBar = document.querySelector(".sym-tabs");
      if (tabsBar) {
        const btn = document.createElement("button");
        btn.className = "sym-tab";
        btn.dataset.sym = "ai";
        btn.textContent = "Explain";
        btn.addEventListener("click", () => {
          document.querySelectorAll(".sym-tab").forEach(t =>
            t.classList.toggle("active", t === btn));
          document.querySelectorAll(".sym-section").forEach(sec =>
            sec.classList.toggle("active", sec.dataset.symSection === "ai"));
        });
        tabsBar.appendChild(btn);
      }
    }

    console.log("[OCR + AI] ready");
  });
})();

// ============================================================
// 30. STYLES FOR OCR + AI PANELS
// ============================================================
(function addOCRAIStyles() {
  const style = document.createElement("style");
  style.textContent = `
    .ocr-toolbar {
      display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0;
    }
    .ocr-toolbar button { margin: 0; }
    .ai-output {
      background: var(--result-bg);
      color: var(--result-text);
      padding: 12px 14px;
      border-radius: 8px;
      border-left: 4px solid var(--accent);
      font-size: .85rem;
      line-height: 1.55;
      margin-top: 10px;
      white-space: pre-wrap;
      max-height: 420px;
      overflow-y: auto;
    }
    .ai-output strong { color: var(--accent); }
    .ai-output em { color: var(--text-main); font-style: italic; opacity: .85; }
    #ocr-video, #ocr-preview {
      border: 1px solid var(--border-color);
      background: #000;
    }
    #ocr-video-wrap button {
      background: rgba(0,0,0,.6);
      border: 1px solid rgba(255,255,255,.3);
      color: #fff;
      padding: 8px 16px;
      font-size: .9rem;
    }
    #ocr-video-wrap button:hover { background: rgba(0,0,0,.8); filter: none; }
    details summary:hover { color: var(--accent); }
  `;
  document.head.appendChild(style);
})();
// ============================================================
// INIT
// ============================================================
renderHistory();
drawHistoryChart();
toast("Workstation ready ⚡");















































