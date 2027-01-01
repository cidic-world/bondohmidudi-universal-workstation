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
  const UNIT_SCALE = Object.freeze({ km:1000, cm:0.01, mm:0.001, kg:1, g:0.001, m:1 });
  const UNIT_DIMENSIONS = Object.freeze({ km:[1,0], cm:[1,0], mm:[1,0], m:[1,0], kg:[0,1], g:[0,1] });

  function tokenize(source) {
    const input = source
      .replace(/[×·]/g, "*")
      .replace(/[÷]/g, "/")
      .replace(/[−–]/g, "-")
      .replace(/π/gi, "pi");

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
        const amount = Number(numberMatch[0]);
        if (!Number.isFinite(amount)) throw new Error("Invalid number");
        const unitMatch=input.slice(index+numberMatch[0].length).match(/^\\s*(km|cm|mm|kg|g|m)\\b/i);
        if(unitMatch){
          const unit=unitMatch[1].toLowerCase(),value=amount*UNIT_SCALE[unit];
          if(!Number.isFinite(value))throw new Error("Unit conversion exceeds the supported numeric range");
          tokens.push({type:"quantity",value,dimensions:UNIT_DIMENSIONS[unit]});
          index+=numberMatch[0].length+unitMatch[0].length;
        }else{
          tokens.push({type:"number",value});index+=numberMatch[0].length;
        }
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
          previous.type === "number" || previous.type === "quantity" ||
          previous.value === ")" ||
          (previous.type === "identifier" && !Object.prototype.hasOwnProperty.call(FUNCTIONS, previous.value));
        const currentStartsValue =
          current.type === "number" || current.type === "quantity" ||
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
    if (typeof input !== "string" || !input.trim()) throw new Error("Enter an expression");
    if (input.length > 512) throw new Error("Expression is too long");
    const tokens = tokenize(input.trim());
    if (!tokens.length) throw new Error("Enter an expression");
    let position = 0, nesting = 0;
    const zero=[0,0];
    const q=(value,dimensions=zero)=>({value,dimensions});
    const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
    const dimensionless=x=>same(x.dimensions,zero);
    const peek=()=>tokens[position];
    const take=value=>{const token=tokens[position];if(!token||(value!==undefined&&token.value!==value))return null;position++;return token;};
    const expect=value=>{if(!take(value))throw new Error("Expected '"+value+"'");};
    function parseExpression(){
      let value=parseTerm();
      while(peek()&&["+","-"].includes(peek().value)){
        const op=take().value,right=parseTerm();
        if(!same(value.dimensions,right.dimensions))throw new Error("Cannot add or subtract quantities with incompatible units.");
        value=q(op==="+"?value.value+right.value:value.value-right.value,value.dimensions);
        if(!Number.isFinite(value.value))throw new Error("Intermediate result is outside the supported numeric range");
      }
      return value;
    }
    function parseTerm(){
      let value=parseUnary();
      while(peek()&&["*","/","%"].includes(peek().value)){
        const op=take().value,right=parseUnary();
        if((op==="/"||op==="%")&&right.value===0)throw new Error("Cannot divide by zero");
        if(op==="%"){
          if(!same(value.dimensions,right.dimensions))throw new Error("Remainder requires quantities with compatible units.");
          value=q(value.value%right.value,value.dimensions);
        }else if(op==="*"){
          value=q(value.value*right.value,[value.dimensions[0]+right.dimensions[0],value.dimensions[1]+right.dimensions[1]]);
        }else{
          value=q(value.value/right.value,[value.dimensions[0]-right.dimensions[0],value.dimensions[1]-right.dimensions[1]]);
        }
        if(!Number.isFinite(value.value))throw new Error("Intermediate result is outside the supported numeric range");
      }
      return value;
    }
    function parseUnary(){
      if(take("+"))return parseUnary();
      if(take("-")){const value=parseUnary();return q(-value.value,value.dimensions);}
      return parsePower();
    }
    function parsePower(){
      const base=parsePrimary();
      if(take("^")){
        const exponent=parseUnary();
        if(!dimensionless(exponent))throw new Error("An exponent must be dimensionless.");
        if(!dimensionless(base)&&!Number.isInteger(exponent.value))throw new Error("A unit-bearing quantity requires a whole-number exponent.");
        const result=Math.pow(base.value,exponent.value);
        if(!Number.isFinite(result))throw new Error("Power result is outside the supported numeric range");
        return q(result,[base.dimensions[0]*exponent.value,base.dimensions[1]*exponent.value]);
      }
      return base;
    }
    function parsePrimary(){
      const token=peek();
      if(!token)throw new Error("Incomplete expression");
      if(take("(")){
        nesting++;if(nesting>32)throw new Error("Expression nesting is too deep");
        const value=parseExpression();expect(")");nesting--;return value;
      }
      if(token.type==="number"||token.type==="quantity"){
        position++;return q(token.value,token.dimensions||zero);
      }
      if(token.type==="identifier"){
        position++;const name=token.value;
        if(Object.prototype.hasOwnProperty.call(FUNCTIONS,name)){
          expect("(");nesting++;if(nesting>32)throw new Error("Expression nesting is too deep");
          const argument=parseExpression();expect(")");nesting--;
          if(!dimensionless(argument))throw new Error("Function '"+name+"' requires a dimensionless input.");
          const result=FUNCTIONS[name](argument.value);
          if(!Number.isFinite(result))throw new Error("Function result is outside the supported numeric range");
          return q(result);
        }
        if(Object.prototype.hasOwnProperty.call(CONSTANTS,name))return q(CONSTANTS[name]);
        throw new Error("Unknown name: "+name);
      }
      throw new Error("Expected a number or '('");
    }
    const result=parseExpression();
    if(position<tokens.length){
      const token=tokens[position];
      if(token.value===")")throw new Error("Unmatched closing parenthesis");
      throw new Error("Unexpected token: "+token.value);
    }
    if(typeof result.value!=="number"||!Number.isFinite(result.value))throw new Error("Result is outside the supported numeric range");
    return result.value;
  }

  root.ZerashExpressionParser = Object.freeze({ evaluate });
})(typeof window !== "undefined" ? window : globalThis);
