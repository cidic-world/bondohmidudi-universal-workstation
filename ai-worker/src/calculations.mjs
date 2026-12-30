const NUMBER = String.raw`(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?`;

function formatNumber(value) {
  if (!Number.isFinite(value)) throw new Error("The result is outside the supported numeric range.");
  if (Object.is(value, -0)) value = 0;
  if (Number.isInteger(value) && Math.abs(value) < 1e15) return String(value);
  return Number(value.toPrecision(12)).toString();
}

function tokenize(expression) {
  const tokens = [];
  let i = 0;
  while (i < expression.length) {
    if (/\s/.test(expression[i])) { i++; continue; }
    const rest = expression.slice(i);
    const number = rest.match(new RegExp("^" + NUMBER, "i"));
    if (number) {
      const value = Number(number[0]);
      if (!Number.isFinite(value)) throw new Error("Please use finite numeric values.");
      tokens.push({ type: "number", value });
      i += number[0].length;
      continue;
    }
    const constant = rest.match(/^(pi|π|e)/i);
    if (constant) {
      tokens.push({ type: "number", value: /^e$/i.test(constant[0]) ? Math.E : Math.PI });
      i += constant[0].length;
      continue;
    }
    const char = expression[i];
    if ("+-*/^()%".includes(char)) { tokens.push({ type: char }); i++; continue; }
    throw new Error("This expression contains unsupported text or symbols.");
  }
  return tokens;
}

function evaluateExpression(source) {
  const tokens = tokenize(source);
  let index = 0;
  const peek = () => tokens[index]?.type;
  const take = type => {
    if (peek() !== type) throw new Error("The expression is incomplete or has mismatched parentheses.");
    return tokens[index++];
  };
  function primary() {
    if (peek() === "+") { index++; return unary(); }
    if (peek() === "-") { index++; return -unary(); }
    if (peek() === "number") return take("number").value;
    if (peek() === "(") {
      index++;
      const value = addSub();
      take(")");
      return value;
    }
    throw new Error("Expected a number or parenthesised expression.");
  }
  function power() {
    let value = primary();
    if (peek() === "^") { index++; value = value ** unary(); }
    return value;
  }
  function unary() { return power(); }
  function multiply() {
    let value = unary();
    while (peek() === "*" || peek() === "/" || peek() === "%") {
      const op = tokens[index++].type;
      const right = unary();
      if ((op === "/" || op === "%") && right === 0) throw new Error("Division by zero is undefined.");
      value = op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  }
  function addSub() {
    let value = multiply();
    while (peek() === "+" || peek() === "-") {
      const op = tokens[index++].type;
      const right = multiply();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }
  if (!tokens.length) throw new Error("Enter an expression to calculate.");
  const result = addSub();
  if (index !== tokens.length) throw new Error("The expression contains an unexpected operator or value.");
  if (!Number.isFinite(result)) throw new Error("The result is outside the supported numeric range.");
  return result;
}

const UNIT_GROUPS = {
  length: {
    m: 1, meter: 1, meters: 1, metre: 1, metres: 1,
    km: 1000, kilometer: 1000, kilometers: 1000, kilometre: 1000, kilometres: 1000,
    cm: 0.01, centimeter: 0.01, centimeters: 0.01, centimetre: 0.01, centimetres: 0.01,
    mm: 0.001, millimeter: 0.001, millimeters: 0.001, millimetre: 0.001, millimetres: 0.001,
    mi: 1609.344, mile: 1609.344, miles: 1609.344,
    ft: 0.3048, foot: 0.3048, feet: 0.3048,
    in: 0.0254, inch: 0.0254, inches: 0.0254
  },
  mass: {
    kg: 1, kilogram: 1, kilograms: 1, g: 0.001, gram: 0.001, grams: 0.001,
    mg: 0.000001, milligram: 0.000001, milligrams: 0.000001,
    lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237, pounds: 0.45359237,
    oz: 0.028349523125, ounce: 0.028349523125, ounces: 0.028349523125
  },
  volume: {
    l: 1, liter: 1, liters: 1, litre: 1, litres: 1,
    ml: 0.001, milliliter: 0.001, milliliters: 0.001, millilitre: 0.001, millilitres: 0.001,
    m3: 1000, "cubic meter": 1000, "cubic meters": 1000,
    gal: 3.785411784, gallon: 3.785411784, gallons: 3.785411784
  },
  time: {
    s: 1, sec: 1, second: 1, seconds: 1,
    min: 60, minute: 60, minutes: 60,
    h: 3600, hr: 3600, hour: 3600, hours: 3600,
    day: 86400, days: 86400
  }
};

function unitConversion(prompt) {
  const match = prompt.match(new RegExp("^\\s*(?:please\\s+)?(?:convert\\s+)?(" + NUMBER + ")\\s*([a-z0-9 ]+?)\\s+(?:to|into|in)\\s+([a-z0-9 ]+?)\\s*[?.!]*\\s*$", "i"));
  if (!match) return null;
  const value = Number(match[1]);
  const from = match[2].trim().toLowerCase();
  const to = match[3].trim().toLowerCase();
  if (!Number.isFinite(value)) return null;
  for (const [group, units] of Object.entries(UNIT_GROUPS)) {
    if (Object.hasOwn(units, from) && Object.hasOwn(units, to)) {
      const result = value * units[from] / units[to];
      return {
        type: "unit_conversion",
        answer: `${formatNumber(value)} ${from} = ${formatNumber(result)} ${to} (using standard conversion factors).`
      };
    }
  }
  const temp = new Set(["c", "°c", "celsius", "f", "°f", "fahrenheit", "k", "kelvin"]);
  if (temp.has(from) && temp.has(to)) {
    const c = ["f", "°f", "fahrenheit"].includes(from) ? (value - 32) * 5 / 9
      : from === "k" || from === "kelvin" ? value - 273.15 : value;
    const result = ["f", "°f", "fahrenheit"].includes(to) ? c * 9 / 5 + 32
      : to === "k" || to === "kelvin" ? c + 273.15 : c;
    return { type: "unit_conversion", answer: `${formatNumber(value)} ${from} = ${formatNumber(result)} ${to}.` };
  }
  return null;
}

function parseLinearSide(source) {
  const input = source.replace(/\\s+/g, "");
  if (!input) return null;
  let coefficient = 0, constant = 0, index = 0;
  while (index < input.length) {
    let sign = 1;
    if (input[index] === "+" || input[index] === "-") {
      sign = input[index] === "-" ? -1 : 1;
      index++;
    } else if (index > 0) return null;
    const start = index;
    while (index < input.length && input[index] !== "+" && input[index] !== "-") index++;
    const term = input.slice(start, index);
    if (!term) return null;
    if (/^x$/i.test(term)) coefficient += sign;
    else if (/^(?:\\d+(?:\\.\\d*)?|\\.\\d+)x$/i.test(term)) coefficient += sign * Number(term.slice(0, -1));
    else if (/^(?:\\d+(?:\\.\\d*)?|\\.\\d+)$/i.test(term)) constant += sign * Number(term);
    else return null;
  }
  return Number.isFinite(coefficient) && Number.isFinite(constant) ? { coefficient, constant } : null;
}

function solveLinearEquation(prompt) {
  const equation = prompt.replace(/^(?:please\\s+)?solve(?:\\s+for\\s+x)?\\s*[:,-]?\\s*/i, "");
  const parts = equation.split("=");
  if (parts.length !== 2 || !/x/i.test(equation)) return null;
  const left = parseLinearSide(parts[0]);
  const right = parseLinearSide(parts[1]);
  if (!left || !right) return null;
  const coefficient = left.coefficient - right.coefficient;
  const constant = right.constant - left.constant;
  if (coefficient === 0) {
    return {
      type: "linear_equation",
      answer: constant === 0
        ? "Every real value of x satisfies this equation (infinitely many solutions)."
        : "This equation has no solution because the variable terms cancel but the constants do not."
    };
  }
  const value = constant / coefficient;
  if (!Number.isFinite(value)) return { type: "calculation_error", error: "The solution is outside the supported numeric range." };
  return {
    type: "linear_equation",
    answer: `Solution: x = ${formatNumber(value)}\\nCollect variable terms: ${formatNumber(coefficient)}x = ${formatNumber(constant)}.\\nDivide both sides by ${formatNumber(coefficient)}.`
  };
}

export function solveDeterministic(prompt) {
  if (typeof prompt !== "string" || !prompt.trim()) return null;
  const q = prompt.trim().replace(/,/g, "").replace(/[?.!]+$/, "");
  const equation = solveLinearEquation(q);
  if (equation) return equation;
  const converted = unitConversion(q);
  if (converted) return converted;

  const percent = q.match(new RegExp("^(?:what\\s+is\\s+|calculate\\s+|compute\\s+)?(" + NUMBER + ")\\s*(?:%|percent|per\\s*cent)\\s+of\\s+(" + NUMBER + ")\\s*[?.!]*$", "i"));
  if (percent) {
    const rate = Number(percent[1]), base = Number(percent[2]);
    const result = rate / 100 * base;
    if (!Number.isFinite(result)) return null;
    return {
      type: "percentage",
      answer: `${formatNumber(rate)}% of ${formatNumber(base)} = ${formatNumber(result)}.\nFormula: (percentage ÷ 100) × amount.\nSubstitution: (${formatNumber(rate)} ÷ 100) × ${formatNumber(base)} = ${formatNumber(result)}.`
    };
  }

  const expression = q.replace(/^(?:(?:please\s+)?(?:calculate|compute|evaluate|what\s+is)\s+)/i, "").replace(/\bplus\b/gi, "+").replace(/\bminus\b/gi, "-").replace(/\b(times|multiplied\s+by)\b/gi, "*").replace(/\b(divided\s+by)\b/gi, "/").replace(/\b(of)\b/gi, "*").trim();
  if (expression.length <= 160 && /^[0-9.epiπ+*/^()%\s-]+$/i.test(expression)) {
    try {
      const result = evaluateExpression(expression);
      return { type: "arithmetic", answer: `Result: ${formatNumber(result)}\nExpression: ${expression}\nThe expression was evaluated using standard operator precedence and parentheses.` };
    } catch (error) {
      return { type: "calculation_error", error: error.message || "The expression could not be evaluated." };
    }
  }
  return null;
}
