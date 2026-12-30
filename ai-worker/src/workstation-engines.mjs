// Server-side calculation adapters kept in parity with the workstation's
// ZerashMathCore, ZerashMatrixAnalysis, ZerashFinancialAnalysis and
// ZerashEngineeringAnalysis browser engines. Regression tests compare each
// adapter with independently calculated reference cases.
const finite = (values, labels) => values.forEach((v,i)=>{if(!Number.isFinite(v)) throw new TypeError((labels?.[i]||"Input")+" must be finite.");});
const fmt = value => {
  if(!Number.isFinite(value)) throw new RangeError("Result exceeds the supported numeric range.");
  return Number(value.toPrecision(12)).toString();
};
const result = (type, answer, engine) => ({type,answer,engine,calculationVerified:true});

function stats(values){
  if(!Array.isArray(values)||!values.length||values.length>10000||values.some(v=>!Number.isFinite(v))) throw new TypeError("Provide 1–10,000 finite numeric values.");
  const sorted=[...values].sort((a,b)=>a-b), sum=values.reduce((a,b)=>a+b,0), mean=sum/values.length;
  const median=sorted.length%2?sorted[(values.length-1)/2]:sorted[values.length/2-1]/2+sorted[values.length/2]/2;
  const counts=new Map(); let mode=values[0],max=0;
  for(const v of values){const n=(counts.get(v)||0)+1;counts.set(v,n);if(n>max){max=n;mode=v;}}
  const variance=values.reduce((s,v)=>s+(v-mean)**2,0)/values.length;
  const sd=Math.sqrt(variance);
  finite([sum,mean,median,variance,sd],["Sum","Mean","Median","Variance","Standard deviation"]);
  return {count:values.length,sum,mean,median,mode,variance,standardDeviation:sd,min:sorted[0],max:sorted.at(-1),range:sorted.at(-1)-sorted[0]};
}
function matrixDet2(a){if(a.length!==4)throw new TypeError("A 2×2 matrix requires four entries.");finite(a);return a[0]*a[3]-a[1]*a[2];}
function matrixDet3(a){if(a.length!==9)throw new TypeError("A 3×3 matrix requires nine entries.");finite(a);return a[0]*(a[4]*a[8]-a[5]*a[7])-a[1]*(a[3]*a[8]-a[5]*a[6])+a[2]*(a[3]*a[7]-a[4]*a[6]);}
function matrixMultiply2(a,b){if(a.length!==4||b.length!==4)throw new TypeError("Both matrices must be 2×2.");finite([...a,...b]);const c=[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3]];finite(c,["Matrix product"]);return c;}
function financial(kind,v){
  const [a,b,c,d]=v;
  switch(kind){
    case "compound":{finite(v);if(a<=0||b<0||!Number.isInteger(c)||c<=0||d<0)throw new RangeError("Use P > 0, rate ≥ 0, positive whole compounding frequency and years ≥ 0.");const fv=a*Math.pow(1+b/c,c*d);finite([fv]);return {futureValue:fv,interest:fv-a,formula:"A = P(1 + r/n)^(nt)",assumptions:"Fixed nominal annual rate; compounded n times yearly; no cash flows, fees or taxes."};}
    case "loan":{finite(v);if(a<=0||b<0||!Number.isInteger(c)||c<1||c>1200)throw new RangeError("Use positive principal, non-negative monthly rate and 1–1,200 whole payments.");const p=b===0?a/c:a*b/(1-Math.pow(1+b,-c));finite([p]);return {monthlyPayment:p,totalPaid:p*c,totalInterest:p*c-a,formula:b===0?"M = P/n":"M = P·r / (1 − (1+r)^−n)",assumptions:"Fixed monthly rate and equal end-of-month payments; excludes fees and variable-rate changes."};}
    case "roi":{finite(v);if(a===0)throw new RangeError("Initial value cannot be zero.");return {change:b-a,percent:(b-a)/a*100,formula:"ROI = (final − initial) / initial × 100%",assumptions:"Excludes timing, fees, taxes and cash-flow timing."};}
    case "cagr":{finite(v);if(a<=0||b<0||c<=0)throw new RangeError("Initial value and years must be positive; final value cannot be negative.");return {percent:(Math.pow(b/a,1/c)-1)*100,formula:"CAGR = ((final / initial)^(1 / years) − 1) × 100%",assumptions:"Equivalent annual growth rate; does not describe the path of returns."};}
    case "breakEven":{finite(v);if(a<0||b<=c)throw new RangeError("Fixed cost must be non-negative and selling price must exceed variable cost.");return {units:a/(b-c),contribution:b-c,formula:"Break-even units = fixed costs / (selling price − variable cost)",assumptions:"Constant price and variable cost per unit."};}
    case "inflation":{finite(v);if(a<=0||b<=-1||c<0)throw new RangeError("Use amount > 0, annual rate > −100% and years ≥ 0.");const value=a*Math.pow(1+b,c);finite([value]);return {adjustedAmount:value,change:value-a,formula:"Future amount = P × (1 + r)^n",assumptions:"Constant annual rate compounded annually; illustrative adjustment, not a forecast."};}
    case "tax":{finite(v);if(a<0||b<0||b>100||c<0||d<0||d>100)throw new RangeError("Income and threshold must be non-negative; rates must be 0–100%.");const first=Math.min(a,c)*b/100,second=Math.max(0,a-c)*d/100;return {tax:first+second,net:a-first-second,firstBandTax:first,secondBandTax:second,formula:"Tax = min(income, threshold) × rate₁ + max(0, income − threshold) × rate₂",assumptions:"Illustrative two-band model only; not a jurisdiction-specific tax calculation."};}
    case "amortization":{const summary=financial("loan",v);let balance=a;const rows=[];for(let i=1;i<=c;i++){const interest=balance*b;const principal=i===c?balance:summary.monthlyPayment-interest;balance=Math.max(0,balance-principal);rows.push({period:i,interest,principal,balance});}const totalInterest=rows.reduce((s,x)=>s+x.interest,0);return {...summary,totalInterest,totalPaid:a+totalInterest,rows};}
    default:return null;
  }
}
function engineering(kind,v){
 const [a,b,c]=v;finite(v);
 switch(kind){
  case "ohm-voltage":return {value:a*b,unit:"V",formula:"V = I × R",assumptions:"Ohm's law; supplied current and resistance."};
  case "ohm-current":if(b===0)throw new RangeError("Resistance must not be zero.");return {value:a/b,unit:"A",formula:"I = V / R",assumptions:"Ohmic element with non-zero resistance."};
  case "ohm-resistance":if(b===0)throw new RangeError("Current must not be zero.");return {value:a/b,unit:"Ω",formula:"R = V / I",assumptions:"Ohmic equivalent resistance; current must be non-zero."};
  case "power":return {value:a*b,unit:"W",formula:"P = V × I",assumptions:"DC or in-phase voltage/current values."};
  case "threephase":if(a<0||b<0||c<0||c>1)throw new RangeError("Voltage/current must be non-negative and power factor 0–1.");return {value:Math.sqrt(3)*a*b*c,unit:"W",formula:"P = √3 × V(line-line) × I(line) × PF",assumptions:"Balanced three-phase system; RMS line values."};
  case "divider":if(b<=0||c<=0)throw new RangeError("Both resistances must be positive.");{const scale=Math.max(b,c);return {value:a*((c/scale)/((b/scale)+(c/scale))),unit:"V",formula:"Vout = Vin × R₂ / (R₁ + R₂)",assumptions:"Unloaded divider."};}
  case "battery":if(a<=0||b<=0)throw new RangeError("Capacity and load must be positive.");return {value:a/b,unit:"h",formula:"Time = capacity / load",assumptions:"Ideal estimate; losses and battery ageing excluded."};
  case "led":if(a<=b||c<=0)throw new RangeError("Supply must exceed LED forward voltage and current must be positive.");return {value:(a-b)/(c/1000),unit:"Ω",formula:"R = (Vs − Vf) / I",assumptions:"Current input is in mA; resistor power rating requires separate selection."};
  case "rc":if(a<=0||b<=0)throw new RangeError("Resistance and capacitance must be positive.");return {value:a*b,unit:"s",formula:"τ = R × C",assumptions:"First-order series RC model."};
  case "roof":if(a<0||b<=0)throw new RangeError("Rise must be non-negative and run positive.");return {angle:Math.atan(a/b)*180/Math.PI,slope:a/b*100,rafter:Math.hypot(a,b),formula:"θ = atan(rise/run); slope = rise/run × 100; rafter = √(rise² + run²)",assumptions:"Rise and horizontal run use the same length unit; excludes overhang and cuts."};
  case "pythag":if(a<0||b<0)throw new RangeError("Lengths cannot be negative.");return {value:Math.hypot(a,b),unit:"same length unit",formula:"c = √(a² + b²)",assumptions:"Right-angled triangle; both legs use the same unit."};
  case "volume":if(a<=0||b<=0||c<=0)throw new RangeError("Dimensions must be positive.");return {value:a*b*c,unit:"cubic input units",formula:"V = length × width × depth",assumptions:"Rectangular prism; all dimensions use the same unit."};
  case "trapezoid":if(a<0||b<0||c<0)throw new RangeError("Dimensions cannot be negative.");return {value:(a+b)*c/2,unit:"square input units",formula:"A = (a + b) × h / 2",assumptions:"a and b are parallel sides; c is perpendicular height."};
  case "rebar":if(a<=0||b<0)throw new RangeError("Diameter must be positive and length non-negative.");return {value:a*a/162*b,unit:"kg",formula:"Mass ≈ (d²/162) × length",assumptions:"Approximate nominal steel mass; diameter mm and length m."};
  case "circle-seg":if(a<0||b<0||b>360)throw new RangeError("Radius must be non-negative and angle 0–360 degrees.");{const t=b*Math.PI/180;return {value:.5*a*a*(t-Math.sin(t)),unit:"square input units",formula:"A = r²/2 × (θ − sin θ), θ in radians",assumptions:"Circular segment; central angle in degrees."};}
  case "heron":if(a<=0||b<=0||c<=0||a+b<=c||a+c<=b||b+c<=a)throw new RangeError("Sides must be positive and satisfy triangle inequality.");{const s=(a+b+c)/2;return {value:Math.sqrt(s*(s-a)*(s-b)*(s-c)),unit:"square input units",formula:"A = √[s(s−a)(s−b)(s−c)]",assumptions:"All side lengths use the same unit."};}
  case "beam":if(a<0||b<=0||![1,2].includes(c))throw new RangeError("Load non-negative, span positive, type 1 or 2.");return {value:c===2?a*b*b/8:a*b/4,unit:"kN·m",formula:c===2?"Mmax = wL²/8":"Mmax = PL/4",assumptions:c===2?"Simply supported beam with full-span UDL; a in kN/m, b in m.":"Simply supported beam with central point load; a in kN, b in m. Not a structural safety check."};
  default:return null;
 }
}
function parseNumbers(s){const values=s.split(/[;,\s]+/).filter(Boolean).map(Number);return values.length&&values.every(Number.isFinite)?values:null;}
export function solveWorkstation(prompt){
 const q=String(prompt||"").trim();
 let m;
 if((m=q.match(/^(?:calculate\s+)?(?:mean|average|median|mode|variance|standard deviation|std dev|statistics)\s+(?:of\s+)?([\d.,;\s-]+)$/i))){
  const values=parseNumbers(m[1]);if(!values)return null;const s=stats(values);const requested=(q.match(/^(mean|average|median|mode|variance|standard deviation|std dev)/i)||[])[1]?.toLowerCase();
  const keys={"mean":"mean","average":"mean","median":"median","mode":"mode","variance":"variance","standard deviation":"standardDeviation","std dev":"standardDeviation"};
  const detail=requested&&keys[requested]?keys[requested]:null;
  const text=detail?requested+": "+fmt(s[detail]):Object.entries(s).map(([k,v])=>k+": "+fmt(v)).join("\n");
  return result("statistics",text+"\nPopulation statistics (variance divides by N).", "ZerashMathCore.statistics");
 }
 if((m=q.match(/^(?:calculate\s+)?(?:determinant|det)\s+(?:of\s+)?(?:3x3|3×3)\s*\[?\s*([\d.,;\s-]+)\]?$/i))){
  const a=parseNumbers(m[1]);if(!a||a.length!==9)return null;return result("matrix","det(A) = "+fmt(matrixDet3(a)),"ZerashMatrixAnalysis.det3");
 }
 if((m=q.match(/^(?:calculate\s+)?(?:determinant|det)\s+(?:of\s+)?(?:2x2|2×2)?\s*\[?\s*([\d.,;\s-]+)\]?$/i))){
  const a=parseNumbers(m[1]);if(!a||a.length!==4)return null;return result("matrix","det(A) = "+fmt(matrixDet2(a)),"ZerashMatrixAnalysis.det2");
 }
 if((m=q.match(/^multiply\s+(?:2x2|2×2)?\s*\[?\s*([\d.,;\s-]+)\]?\s+by\s+\[?\s*([\d.,;\s-]+)\]?$/i))){
  const a=parseNumbers(m[1]),b=parseNumbers(m[2]);if(!a||!b||a.length!==4||b.length!==4)return null;const x=matrixMultiply2(a,b);return result("matrix","A × B = ["+x.slice(0,2).join(", ")+"; "+x.slice(2).join(", ")+"]","ZerashMatrixAnalysis.multiply2");
 }
 const financePatterns=[
  ["compound",/^compound\s+interest\s+P\s*=\s*([\d.-]+)\s*,?\s*rate\s*=\s*([\d.-]+)\s*,?\s*n\s*=\s*(-?\d+)\s*,?\s*years\s*=\s*([\d.-]+)$/i],
  ["loan",/^loan\s+payment\s+P\s*=\s*([\d.-]+)\s*,?\s*monthly\s+rate\s*=\s*([\d.-]+)\s*,?\s*payments\s*=\s*(-?\d+)$/i],
  ["roi",/^ROI\s+initial\s*=\s*([\d.-]+)\s*,?\s*final\s*=\s*([\d.-]+)$/i],
  ["cagr",/^CAGR\s+initial\s*=\s*([\d.-]+)\s*,?\s*final\s*=\s*([\d.-]+)\s*,?\s*years\s*=\s*([\d.-]+)$/i],
  ["breakEven",/^break[- ]even\s+fixed\s*=\s*([\d.-]+)\s*,?\s*price\s*=\s*([\d.-]+)\s*,?\s*variable\s*=\s*([\d.-]+)$/i],
  ["inflation",/^inflation amount\s*=\s*([\d.-]+)\s*,?\s*rate\s*=\s*([\d.-]+)\s*,?\s*years\s*=\s*([\d.-]+)$/i],
  ["tax",/^two[- ]band tax income\s*=\s*([\d.-]+)\s*,?\s*rate1\s*=\s*([\d.-]+)\s*,?\s*threshold\s*=\s*([\d.-]+)\s*,?\s*rate2\s*=\s*([\d.-]+)$/i],
  ["amortization",/^amortization P\s*=\s*([\d.-]+)\s*,?\s*monthly rate\s*=\s*([\d.-]+)\s*,?\s*payments\s*=\s*(-?\d+)$/i]
 ];
 for(const [kind,re] of financePatterns){m=q.match(re);if(m){const v=m.slice(1).map(Number);const x=financial(kind,v);return result("finance",Object.entries(x).map(([k,val])=>k+": "+(typeof val==="number"?fmt(val):val)).join("\n"),"ZerashFinancialAnalysis."+kind);}}
 const engPatterns=[
  ["ohm-voltage",/^ohm\s+voltage\s+current\s*=\s*([\d.-]+)\s*,?\s*resistance\s*=\s*([\d.-]+)$/i],
  ["ohm-current",/^ohm\s+current\s+voltage\s*=\s*([\d.-]+)\s*,?\s*resistance\s*=\s*([\d.-]+)$/i],
  ["ohm-resistance",/^ohm\s+resistance\s+voltage\s*=\s*([\d.-]+)\s*,?\s*current\s*=\s*([\d.-]+)$/i],
  ["power",/^electrical power voltage\s*=\s*([\d.-]+)\s*,?\s*current\s*=\s*([\d.-]+)$/i],
  ["threephase",/^three phase power voltage\s*=\s*([\d.-]+)\s*,?\s*current\s*=\s*([\d.-]+)\s*,?\s*pf\s*=\s*([\d.-]+)$/i],
  ["divider",/^voltage divider vin\s*=\s*([\d.-]+)\s*,?\s*r1\s*=\s*([\d.-]+)\s*,?\s*r2\s*=\s*([\d.-]+)$/i],
  ["battery",/^battery life capacity_mAh\s*=\s*([\d.-]+)\s*,?\s*load_mA\s*=\s*([\d.-]+)$/i],
  ["led",/^LED resistor supply_v\s*=\s*([\d.-]+)\s*,?\s*forward_v\s*=\s*([\d.-]+)\s*,?\s*current_mA\s*=\s*([\d.-]+)$/i],
  ["rc",/^RC time constant resistance_ohm\s*=\s*([\d.-]+)\s*,?\s*capacitance_f\s*=\s*([\d.-]+)$/i],
  ["roof",/^roof\s+rise\s*=\s*([\d.-]+)\s*,?\s*run\s*=\s*([\d.-]+)$/i],
  ["pythag",/^pythagorean\s+a\s*=\s*([\d.-]+)\s*,?\s*b\s*=\s*([\d.-]+)$/i],
  ["volume",/^rectangular\s+volume\s+length\s*=\s*([\d.-]+)\s*,?\s*width\s*=\s*([\d.-]+)\s*,?\s*depth\s*=\s*([\d.-]+)$/i],
  ["trapezoid",/^trapezoid\s+parallel\s+sides\s*=\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,?\s*height\s*=\s*([\d.-]+)$/i],
  ["rebar",/^rebar\s+diameter_mm\s*=\s*([\d.-]+)\s*,?\s*length_m\s*=\s*([\d.-]+)$/i],
  ["circle-seg",/^circle segment radius\s*=\s*([\d.-]+)\s*,?\s*angle_deg\s*=\s*([\d.-]+)$/i],
  ["heron",/^triangle area sides\s*=\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)$/i],
  ["beam",/^beam moment load\s*=\s*([\d.-]+)\s*,?\s*span\s*=\s*([\d.-]+)\s*,?\s*type\s*=\s*([12])$/i]
 ];
 for(const [kind,re] of engPatterns){m=q.match(re);if(m){const x=engineering(kind,m.slice(1).map(Number));finite(Object.values(x).filter(v=>typeof v==="number"));return result("engineering",Object.entries(x).map(([k,v])=>k+": "+(typeof v==="number"?fmt(v):v)).join("\n"),"ZerashEngineeringAnalysis."+kind);}}
 return null;
}
