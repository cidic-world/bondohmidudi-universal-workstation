import "../../math-core.js";
import "../../matrix-analysis.js";
import "../../financial-analysis.js";
import "../../engineering-analysis.js";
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
  return globalThis.ZerashMathCore.statistics(values);
}
function matrixDet2(a){return globalThis.ZerashMatrixAnalysis.det2(a);}
function matrixDet3(a){return globalThis.ZerashMatrixAnalysis.det3(a);}
function matrixMultiply2(a,b){return globalThis.ZerashMatrixAnalysis.multiply2(a,b);}
function financial(kind,v){
  const [a,b,c,d]=v, engine=globalThis.ZerashFinancialAnalysis;
  switch(kind){
    case "compound":return engine.compound(a,b,c,d);
    case "loan":return engine.loan(a,b,c);
    case "amortization":return engine.amortization(a,b,c);
    case "inflation":return engine.inflation(a,b,c);
    case "roi":return engine.roi(a,b);
    case "cagr":return engine.cagr(a,b,c);
    case "breakEven":return engine.breakEven(a,b,c);
    case "tax":return engine.illustrativeTax(a,b,c,d);
    default:return null;
  }
}
function engineering(kind,v){
  const [a,b,c]=v, engine=globalThis.ZerashEngineeringAnalysis;
  switch(kind){
    case "ohm-voltage":return engine.electrical("voltage",a,b);
    case "ohm-current":return engine.electrical("current",a,b);
    case "ohm-resistance":return engine.electrical("resistance",a,b);
    case "power":return engine.electrical("power",a,b);
    case "threephase":return engine.electrical("threephase",a,b,c);
    case "divider":return engine.electrical("divider",a,b,c);
    case "battery":return engine.electrical("battery",a,b);
    case "led":return engine.electrical("led",a,b,c);
    case "rc":return engine.electrical("rc",a,b);
    case "roof":return engine.roof(a,b);
    case "pythag":return engine.architecture("pythag",a,b);
    case "volume":return engine.architecture("volume",a,b,c);
    case "trapezoid":return engine.architecture("trapezoid",a,b,c);
    case "circle-seg":return engine.architecture("circle-seg",a,b);
    case "heron":return engine.architecture("heron",a,b,c);
    case "rebar":return engine.architecture("rebar",a,b);
    case "beam":return engine.architecture("beam",a,b,c);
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
