/* Zerash safe expression parser
 * No eval(), Function(), or generated JavaScript.
 * Supports arithmetic, powers, %, constants, unit shortcuts, and degree trig.
 */
(function (root) {
  "use strict";

  const FUNCTIONS = Object.freeze({
    sin: value => Math.sin(value * Math.PI / 180),
    cos: value => Math.cos(value * Math.PI / 180),
    tan: value => {
      const radians = value * Math.PI / 180;
      if (Math.abs(Math.cos(radians)) < 1e-12) throw new Error("Tangent is undefined at this angle");
      return Math.tan(radians);
    },
    ln: value => Math.log(value),
    log: value => Math.log10(value),
    sqrt: value => Math.sqrt(value),
    abs: value => Math.abs(value),
    exp: value => Math.exp(value)
  });

  const CONSTANTS = Object.freeze({
    pi: Math.PI,
    e: Math.E,
    phi: (1 + Math.sqrt(5)) / 2,
    g: 9.80665,
    c: 299792458
  });

  const UNIT_PATTERN = /((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(km|cm|mm|kg|g|m)\b/gi;
  const UNIT_SCALE = Object.freeze({
    km: 1000,
    cm: 0.01,
    mm: 0.001,
    kg: 1,
    g: 0.001,
    m: 1
  });

  function tokenize(source) {
    const input = source
      .replace(/[×·]/g, "*")
      .replace(/[÷]/g, "/")
      .replace(/[−–]/g, "-")
      .replace(/π/gi, "pi")
      .replace(UNIT_PATTERN, (_, amount, unit) => {
        const converted = Number(amount) * UNIT_SCALE[unit.toLowerCase()];
        if (!Number.isFinite(converted)) throw new Error("Unit conversion exceeds the supported numeric range");
        return "(" + converted + ")";
      });

    const tokens = [];
    let index = 0;

    while (index < input.length) {
      const char = input[index];

      if (/\s/.test(char)) {
        index++;
        continue;
      }

      const numberMatch = input.slice(index).match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
      if (numberMatch) {
        const value = Number(numberMatch[0]);
        if (!Number.isFinite(value)) throw new Error("Invalid number");
        tokens.push({ type: "number", value });
        index += numberMatch[0].length;
        continue;
      }

      const identifierMatch = input.slice(index).match(/^[a-z]+/i);
      if (identifierMatch) {
        tokens.push({ type: "identifier", value: identifierMatch[0].toLowerCase() });
        index += identifierMatch[0].length;
        continue;
      }

      if ("+-*/%^()".includes(char)) {
        tokens.push({ type: "operator", value: char });
        index++;
        continue;
      }

      throw new Error("Unsupported character: " + char);
    }

    if (tokens.length > 128) throw new Error("Expression is too complex");

    // Permit conventional implicit multiplication such as 2pi, 2(3+4), and (2+3)(4).
    const expanded = [];
    for (let i = 0; i < tokens.length; i++) {
      const current = tokens[i];
      const previous = expanded[expanded.length - 1];
      if (previous) {
        const previousEndsValue =
          previous.type === "number" ||
          previous.value === ")" ||
          (previous.type === "identifier" && !Object.prototype.hasOwnProperty.call(FUNCTIONS, previous.value));
        const currentStartsValue =
          current.type === "number" ||
          current.value === "(" ||
          current.type === "identifier";

        const isFunctionCall = previous.type === "identifier" &&
          Object.prototype.hasOwnProperty.call(FUNCTIONS, previous.value) &&
          current.value === "(";

        if (previousEndsValue && currentStartsValue && !isFunctionCall) {
          expanded.push({ type: "operator", value: "*" });
        }
      }
      expanded.push(current);
    }

    return expanded;
  }

  function evaluate(input) {
    if (typeof input !== "string") throw new Error("Enter an expression");
    if (input.length > 256) throw new Error("Expression is too long");
    const tokens = tokenize(input.trim());
    if (!tokens.length) throw new Error("Empty expression");

    let position = 0;
    let nesting = 0;

    const peek = () => tokens[position];
    const take = value => {
      const token = tokens[position];
      if (!token || (value !== undefined && token.value !== value)) return null;
      position++;
      return token;
    };
    const expect = value => {
      if (!take(value)) throw new Error("Expected '" + value + "'");
    };

    function parseExpression() {
      let value = parseTerm();
      while (peek() && (peek().value === "+" || peek().value === "-")) {
        const operator = take().value;
        const right = parseTerm();
        value = operator === "+" ? value + right : value - right;
        if (!Number.isFinite(value)) throw new Error("Intermediate result is outside the supported numeric range");
      }
      return value;
    }

    function parseTerm() {
      let value = parseUnary();
      while (peek() && ["*", "/", "%"].includes(peek().value)) {
        const operator = take().value;
        const right = parseUnary();
        if ((operator === "/" || operator === "%") && right === 0) {
          throw new Error("Cannot divide by zero");
        }
        if (operator === "*") value *= right;
        else if (operator === "/") value /= right;
        else value %= right;
        if (!Number.isFinite(value)) throw new Error("Intermediate result is outside the supported numeric range");
      }
      return value;
    }

    function parseUnary() {
      if (take("+")) return parseUnary();
      if (take("-")) return -parseUnary();
      return parsePower();
    }

    function parsePower() {
      const base = parsePrimary();
      if (take("^")) {
        const result = Math.pow(base, parseUnary());
        if (!Number.isFinite(result)) throw new Error("Power result is outside the supported numeric range");
        return result;
      }
      return base;
    }

    function parsePrimary() {
      const token = peek();
      if (!token) throw new Error("Incomplete expression");

      if (take("(")) {
        nesting++;
        if (nesting > 32) throw new Error("Expression nesting is too deep");
        const value = parseExpression();
        expect(")");
        nesting--;
        return value;
      }

      if (token.type === "number") {
        position++;
        return token.value;
      }

      if (token.type === "identifier") {
        position++;
        const name = token.value;

        if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
          expect("(");
          nesting++;
          if (nesting > 32) throw new Error("Expression nesting is too deep");
          const argument = parseExpression();
          expect(")");
          nesting--;
          const result = FUNCTIONS[name](argument);
          if (!Number.isFinite(result)) throw new Error("Function result is outside the supported numeric range");
          return result;
        }

        if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
          return CONSTANTS[name];
        }

        throw new Error("Unknown name: " + name);
      }

      throw new Error("Expected a number or '('");
    }

    const result = parseExpression();
    if (position < tokens.length) {
      const token = tokens[position];
      if (token.value === ")") throw new Error("Unmatched closing parenthesis");
      throw new Error("Unexpected token: " + token.value);
    }
    if (typeof result !== "number" || !Number.isFinite(result)) {
      throw new Error("Result is outside the supported numeric range");
    }
    return result;
  }

  root.ZerashExpressionParser = Object.freeze({ evaluate });
})(typeof window !== "undefined" ? window : globalThis);
