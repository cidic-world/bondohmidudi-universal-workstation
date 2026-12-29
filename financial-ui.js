(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const engine=window.ZerashFinancialAnalysis;
  if(!engine) return;
  const money=n=>new Intl.NumberFormat(undefined,{maximumFractionDigits:2}).format(n);
  function panel(id,title){let node=$(id);if(!node){node=document.createElement("section");node.id=id;node.className="financial-breakdown";const target=$(id==="fin-analysis-breakdown"?"fin-result":"roi-result");if(target)target.insertAdjacentElement("afterend",node);}node.replaceChildren();const h=document.createElement("h4");h.textContent=title;node.append(h);return node;}
  function line(host,label,value){const row=document.createElement("div");row.className="financial-breakdown-row";const a=document.createElement("span");a.textContent=label;const b=document.createElement("strong");b.textContent=value;row.append(a,b);host.append(row);}
  function notes(host,formula,assumptions){const f=document.createElement("p");f.className="financial-formula";f.textContent="Formula: "+formula;host.append(f);const a=document.createElement("p");a.className="financial-assumption";a.textContent="Assumptions: "+assumptions;host.append(a);}
  $("fin-btn").addEventListener("click",()=>{
    const mode=$("fin-mode").value,p=Number($("fin-p").value),r=Number($("fin-r").value),n=Number($("fin-n").value),t=Number($("fin-t").value);
    const host=panel("fin-analysis-breakdown","Calculation breakdown & assumptions");
    try{let x;
      if(mode==="compound"){x=engine.compound(p,r,n,t);line(host,"Starting principal",money(x.principal));line(host,"Interest earned",money(x.interest));line(host,"Future value",money(x.futureValue));}
      else if(mode==="loan"||mode==="amort"){x=mode==="loan"?engine.loan(p,r,n):engine.amortization(p,r,n);line(host,"Principal",money(x.principal));line(host,"Monthly payment",money(x.monthlyPayment));line(host,"Total interest",money(x.totalInterest));line(host,"Total repayment",money(x.totalPaid));line(host,"Number of payments",String(x.payments));}
      else if(mode==="inflation"){x=engine.inflation(p,r,n);line(host,"Starting amount",money(x.startingAmount));line(host,"Adjusted amount",money(x.adjustedAmount));line(host,"Difference",money(x.change));}
      else if(mode==="fire"){line(host,"Projection note","Existing FIRE result shown above.");notes(host,"Monthly balance = previous balance × (1 + monthly rate) + contribution","Uses the entered monthly rate and contribution; excludes fees, taxes, volatility and changing contributions.");return;}
      notes(host,x.formula,x.assumptions);
    }catch(error){const p=document.createElement("p");p.className="financial-assumption";p.textContent="Breakdown unavailable: "+error.message;host.append(p);}
  });
  $("roi-btn").addEventListener("click",()=>{
    const mode=$("roi-mode").value,a=Number($("roi-a").value),b=Number($("roi-b").value),c=Number($("roi-c").value),d=Number($("roi-d").value);
    const host=panel("roi-analysis-breakdown","Calculation breakdown & assumptions");
    try{let x;
      if(mode==="roi"){x=engine.roi(a,b);line(host,"Change in value",money(x.change));line(host,"Return on initial value",x.percent.toFixed(2)+"%");}
      else if(mode==="cagr"){x=engine.cagr(a,b,c);line(host,"Equivalent annual growth",x.percent.toFixed(2)+"%");}
      else if(mode==="breakeven"){x=engine.breakEven(a,b,c);line(host,"Contribution per unit",money(x.contribution));line(host,"Break-even volume",x.units.toFixed(2)+" units");}
      else{x=engine.illustrativeTax(a,b,c,d);line(host,"Tax in first band",money(x.firstBandTax));line(host,"Tax in second band",money(x.secondBandTax));line(host,"Illustrative total",money(x.tax));line(host,"Amount after estimate",money(x.net));}
      notes(host,x.formula,x.assumptions);
    }catch(error){const p=document.createElement("p");p.className="financial-assumption";p.textContent="Breakdown unavailable: "+error.message;host.append(p);}
  });
})();