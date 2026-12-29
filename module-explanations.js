(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 function explain(id,title,lines){
  let box=$(id);if(!box){box=document.createElement("section");box.id=id;box.className="module-explanation";const target=$(id.replace("-explanation","-result"));if(target)target.insertAdjacentElement("afterend",box);}
  box.replaceChildren();const h=document.createElement("h4");h.textContent=title;box.append(h);
  lines.forEach(t=>{const p=document.createElement("p");p.textContent=t;box.append(p);});
 }
 $("stat-btn").addEventListener("click",()=>{
  const values=$("stat-input").value.trim().split(/[\s,;\n]+/).filter(Boolean).map(Number);
  if(!values.length||values.some(v=>!Number.isFinite(v))||values.length>10000){explain("stat-explanation","Statistical method",["Enter 1–10,000 finite values."]);return;}
  const sorted=[...values].sort((a,b)=>a-b),n=values.length,mean=values.reduce((s,v)=>s+v,0)/n;
  const variance=values.reduce((s,v)=>s+(v-mean)**2,0)/n;
  const counts=new Map();values.forEach(v=>counts.set(v,(counts.get(v)||0)+1));
  const max=Math.max(...counts.values()),modes=[...counts].filter(x=>x[1]===max).map(x=>x[0]);
  explain("stat-explanation","Statistical interpretation",[
   "Mean = sum of observations ÷ count. Variance and standard deviation use the population denominator n.",
   "Median = middle sorted value (or average of the two middle values). Mode = most frequent value(s); ties can produce multiple modes.",
   "Dataset size: "+n+". This calculator reports descriptive statistics; it does not establish causation or statistical significance.",
   "Calculated mean (independent check): "+mean.toPrecision(8)+"; population variance check: "+variance.toPrecision(8)+"; mode(s): "+modes.join(", ")
  ]);
 });
 $("matrix-btn").addEventListener("click",()=>{
  const op=$("matrix-op").value;
  const info=op==="det2"?"det(A) = a₁₁a₂₂ − a₁₂a₂₁. A non-zero determinant means the 2×2 matrix is invertible.":op==="det3"?"The 3×3 determinant is evaluated by cofactor expansion along the first row. A zero determinant means the matrix is singular.":"Cᵢⱼ = Σₖ AᵢₖBₖⱼ. Each output entry is the dot product of one row of A and one column of B.";
  explain("matrix-explanation","Matrix method",[
   info,
   "Matrix entries are treated as dimensionless numbers unless the user has separately defined consistent units. Determinants and products may overflow for very large entries."
  ]);
 });
 $("fuel-btn").addEventListener("click",()=>{
  const d=Number($("fuel-dist").value),e=Number($("fuel-eff").value),p=Number($("fuel-price").value);
  if(![$("fuel-dist").value,$("fuel-eff").value,$("fuel-price").value].every(v=>String(v).trim()!=="")||![d,e,p].every(Number.isFinite)||d<0||e<=0||p<0){explain("fuel-explanation","Fuel estimate assumptions",["Enter distance ≥ 0 km, efficiency > 0 km/L and price ≥ 0 per litre."]);return;}
  const litres=d/e,cost=litres*p;
  explain("fuel-explanation","Fuel calculation breakdown",[
   "Fuel required = distance ÷ vehicle efficiency = "+litres.toFixed(3)+" L.",
   "Estimated cost = fuel required × price per litre = "+cost.toFixed(2)+".",
   "Assumes constant efficiency and fuel price; excludes traffic, idling, terrain, load, driving style and price changes."
  ]);
 });
 $("dt-diff").addEventListener("click",()=>{
  explain("date-explanation","Date difference method",["Counts calendar days between the two supplied dates using UTC date arithmetic to avoid daylight-saving shifts. The years figure is an approximate conversion using 365.25 days per year."]);
 });
 $("dt-age").addEventListener("click",()=>{
  explain("date-explanation","Age calculation method",["Completed years, remaining months and days are calculated against the device's current local calendar date. Future birthdates and invalid calendar dates are rejected."]);
 });
 $("dt-shift-btn").addEventListener("click",()=>{
  explain("date-explanation","Date shifting method",["Adds or subtracts a whole number of calendar days. The result is a calendar date, not a time-of-day or business-day calculation."]);
 });
})();