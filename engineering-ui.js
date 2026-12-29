(() => {
 "use strict";
 const $=id=>document.getElementById(id), engine=window.ZerashEngineeringAnalysis;
 if(!engine)return;
 function addPanel(id,title,items,formula,assumptions){
  let box=$(id);if(!box){box=document.createElement("section");box.id=id;box.className="engineering-breakdown";const target=$(id.replace("-breakdown","-result"));if(target)target.insertAdjacentElement("afterend",box);}
  box.replaceChildren();const h=document.createElement("h4");h.textContent=title;box.append(h);
  items.forEach(([label,value])=>{const row=document.createElement("div");row.className="engineering-breakdown-row";const l=document.createElement("span"),v=document.createElement("strong");l.textContent=label;v.textContent=value;row.append(l,v);box.append(row);});
  const f=document.createElement("p");f.className="engineering-note";f.textContent="Formula: "+formula;box.append(f);
  const a=document.createElement("p");a.className="engineering-note";a.textContent="Assumptions: "+assumptions;box.append(a);
 }
 const fmt=(n,d=6)=>Number(n).toLocaleString(undefined,{maximumFractionDigits:d});
 $("elec-btn").addEventListener("click",()=>{
  const mode=$("ohm-mode").value,a=Number($("elec-a").value),b=Number($("elec-b").value),c=Number($("elec-c").value);
  try{const x=engine.electrical(mode,a,b,["threephase","divider","led"].includes(mode)?c:undefined);
   addPanel("elec-breakdown","Engineering formula & assumptions",[["Calculated value",fmt(x.value)+" "+x.unit]],x.formula,x.assumptions);
  }catch(err){addPanel("elec-breakdown","Engineering formula & assumptions",[["Validation",err.message]],"Not calculated","Correct the inputs before relying on a result.");}
 });
 $("roof-btn").addEventListener("click",()=>{
  try{const x=engine.roof(Number($("roof-rise").value),Number($("roof-run").value));
   addPanel("roof-breakdown","Roof geometry breakdown",[["Pitch angle",fmt(x.angle,2)+"°"],["Slope",fmt(x.slope,2)+"%"],["Rafter length",fmt(x.rafter)+" (same unit as inputs)"]],x.formula,x.assumptions);
  }catch(err){addPanel("roof-breakdown","Roof geometry breakdown",[["Validation",err.message]],"Not calculated","Correct the inputs before relying on a result.");}
 });
 $("arch-btn").addEventListener("click",()=>{
  const mode=$("arch-mode").value,a=Number($("arch-a").value),b=Number($("arch-b").value),c=Number($("arch-c").value);
  try{
   if(["stairs","concrete"].includes(mode)){
    const msg=mode==="stairs"?"Stair layout is an estimate; check local building regulations, headroom, landing and stair geometry.":"Concrete quantities are approximate; mix ratio, dry-volume factor, aggregate grading, moisture and bulk densities vary by materials and supplier.";
    addPanel("arch-breakdown","Construction assumptions",[["Selected calculation",mode==="stairs"?"Stair riser and tread estimate":"Concrete material estimate"],["Important limitation",msg]],"See the calculator result and input guidance","This is an estimating aid, not a design approval or code-compliance certificate.");return;
   }
   let x;
   if(mode==="pythag")x=engine.architecture(mode,a,b);
   else if(mode==="volume"||mode==="trapezoid"||mode==="circle-seg"||mode==="heron"||mode==="beam")x=engine.architecture(mode,a,b,c);
   else if(mode==="rebar")x=engine.architecture(mode,a,b);
   else throw new Error("Unsupported construction calculation.");
   addPanel("arch-breakdown","Geometry / construction breakdown",[["Calculated value",fmt(x.value)+" "+x.unit]],x.formula,x.assumptions);
  }catch(err){addPanel("arch-breakdown","Geometry / construction breakdown",[["Validation",err.message]],"Not calculated","Correct the inputs before relying on a result.");}
 });
})();