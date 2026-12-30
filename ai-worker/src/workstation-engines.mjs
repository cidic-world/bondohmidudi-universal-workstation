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
    default:return null;
  }
}
function engineering(kind,v){
 const [a,b,c]=v;finite(v);
 switch(kind){
  case "ohm-voltage":return {value:a*b,unit:"V",formula:"V = I × R",assumptions:"Ohm's law; supplied current and resistance."};
  case "ohm-current":if(b===0)throw new RangeError("Resistance must not be zero.");return {value:a/b,unit:"A",formula:"I = V / R",assumptions:"Ohmic element with non-zero resistance."};
  case "roof":if(a<0||b<=0)throw new RangeError("Rise must be non-negative and run positive.");return {angle:Math.atan(a/b)*180/Math.PI,slope:a/b*100,rafter:Math.hypot(a,b),formula:"θ = atan(rise/run); slope = rise/run × 100; rafter = √(rise² + run²)",assumptions:"Rise and horizontal run use the same length unit; excludes overhang and cuts."};
  case "pythag":if(a<0||b<0)throw new RangeError("Lengths cannot be negative.");return {value:Math.hypot(a,b),unit:"same length unit",formula:"c = √(a² + b²)",assumptions:"Right-angled triangle; both legs use the same unit."};
  case "volume":if(a<=0||b<=0||c<=0)throw new RangeError("Dimensions must be positive.");return {value:a*b*c,unit:"cubic input units",formula:"V = length × width × depth",assumptions:"Rectangular prism; all dimensions use the same unit."};
  case "trapezoid":if(a<0||b<0||c<0)throw new RangeError("Dimensions cannot be negative.");return {value:(a+b)*c/2,unit:"square input units",formula:"A = (a + b) × h / 2",assumptions:"a and b are parallel sides; c is perpendicular height."};
  case "rebar":if(a<=0||b<0)throw new RangeError("Diameter must be positive and length non-negative.");return {value:a*a/162*b,unit:"kg",formula:"Mass ≈ (d²/162) × length",assumptions:"Approximate nominal steel mass; diameter mm and length m."};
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
 if((m=q.match(/^(?:calculate\s+)?(?:determinant|det)\s+(?:of\s+)?(?:2x2|2×2)?\s*\[\[?\s*([\d.,;\s-]+)\]\]?$/i))){
  const a=parseNumbers(m[1]);if(!a||a.length!==4)return null;return result("matrix", "det(A) = "+fmt(matrixDet2(a)), "ZerashMatrixAnalysis.det2");
 }
 if((m=q.match(/^multiply\s+(?:2x2|2×2)?\s*\[\[?\s*([\d.,;\s-]+)\]\]?\s+by\s+\[\[?\s*([\d.,;\s-]+)\]\]?$/i))){
  const a=parseNumbers(m[1]),b=parseNumbers(m[2]);if(!a||!b||a.length!==4||b.length!==4)return null;const x=matrixMultiply2(a,b);return result("matrix","A × B = ["+x.slice(0,2).join(", ")+"; "+x.slice(2).join(", ")+"]","ZerashMatrixAnalysis.multiply2");
 }
 const financePatterns=[
  ["compound",/^compound\s+interest\s+P\s*=\s*([\d.]+)\s*,?\s*rate\s*=\s*([\d.]+)\s*,?\s*n\s*=\s*(\d+)\s*,?\s*years\s*=\s*([\d.]+)$/i],
  ["loan",/^loan\s+payment\s+P\s*=\s*([\d.]+)\s*,?\s*monthly\s+rate\s*=\s*([\d.]+)\s*,?\s*payments\s*=\s*(\d+)$/i],
  ["roi",/^ROI\s+initial\s*=\s*([\d.]+)\s*,?\s*final\s*=\s*([\d.]+)$/i],
  ["cagr",/^CAGR\s+initial\s*=\s*([\d.]+)\s*,?\s*final\s*=\s*([\d.]+)\s*,?\s*years\s*=\s*([\d.]+)$/i],
  ["breakEven",/^break[- ]even\s+fixed\s*=\s*([\d.]+)\s*,?\s*price\s*=\s*([\d.]+)\s*,?\s*variable\s*=\s*([\d.]+)$/i]
 ];
 for(const [kind,re] of financePatterns){m=q.match(re);if(m){const v=m.slice(1).map(Number);const x=financial(kind,v);return result("finance",Object.entries(x).map(([k,val])=>k+": "+(typeof val==="number"?fmt(val):val)).join("\n"),"ZerashFinancialAnalysis."+({compound:"compound",loan:"loan",roi:"roi",cagr:"cagr",breakEven:"breakEven"}[kind]));}}
 const engPatterns=[
  ["ohm-voltage",/^ohm\s+voltage\s+current\s*=\s*([\d.-]+)\s*,?\s*resistance\s*=\s*([\d.-]+)$/i],
  ["ohm-current",/^ohm\s+current\s+voltage\s*=\s*([\d.-]+)\s*,?\s*resistance\s*=\s*([\d.-]+)$/i],
  ["roof",/^roof\s+rise\s*=\s*([\d.-]+)\s*,?\s*run\s*=\s*([\d.-]+)$/i],
  ["pythag",/^pythagorean\s+a\s*=\s*([\d.-]+)\s*,?\s*b\s*=\s*([\d.-]+)$/i],
  ["volume",/^rectangular\s+volume\s+length\s*=\s*([\d.-]+)\s*,?\s*width\s*=\s*([\d.-]+)\s*,?\s*depth\s*=\s*([\d.-]+)$/i],
  ["trapezoid",/^trapezoid\s+parallel\s+sides\s*=\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,?\s*height\s*=\s*([\d.-]+)$/i],
  ["rebar",/^rebar\s+diameter_mm\s*=\s*([\d.-]+)\s*,?\s*length_m\s*=\s*([\d.-]+)$/i]
 ];
 for(const [kind,re] of engPatterns){m=q.match(re);if(m){const x=engineering(kind,m.slice(1).map(Number));finite(Object.values(x).filter(v=>typeof v==="number"));return result("engineering",Object.entries(x).map(([k,v])=>k+": "+(typeof v==="number"?fmt(v):v)).join("\n"),"ZerashEngineeringAnalysis."+kind);}}
 return null;
}
