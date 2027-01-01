import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, normalize } from "node:path";
import { chromium } from "playwright";

const root=resolve(process.cwd(),"..");
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png"};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
  const relative=pathname==="/"?"index.html":pathname.replace(/^\/+/,"");
  const file=resolve(root,normalize(relative));
  if(!file.startsWith(root)){res.writeHead(403).end();return;}
  const body=await readFile(file);
  res.writeHead(200,{"content-type":mime[extname(file)]||"application/octet-stream","cache-control":"no-cache"}).end(body);
 }catch{res.writeHead(404).end("Not found");}
});
await new Promise(resolveListen=>server.listen(0,"127.0.0.1",resolveListen));
const address=server.address();
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext();
 const page=await context.newPage();
 const errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 const base="http://127.0.0.1:"+address.port;
 const response=await page.goto(base+"/workstation.html",{waitUntil:"domcontentloaded"});
 if(!response?.ok())throw new Error("Workstation did not load over HTTP.");
 const workerSource=await (await fetch(base+"/service-worker.js")).text();
 const cacheMatch=workerSource.match(/const CACHE_NAME = "([^"]+)";/);
 if(!cacheMatch)throw new Error("Service worker cache name is missing.");
 const cacheName=cacheMatch[1];
 const appShellStart=workerSource.indexOf("const APP_SHELL = [");
 const appShellEnd=workerSource.indexOf("];",appShellStart);
 if(appShellStart<0||appShellEnd<0)throw new Error("PWA app shell list is missing.");
 const appShellSource=workerSource.slice(appShellStart,appShellEnd);
 const shellPaths=[...appShellSource.matchAll(/"([^"]+)"/g)].map(match=>match[1]);
 if(new Set(shellPaths).size!==shellPaths.length)throw new Error("PWA app shell contains duplicate cache URLs.");
 const manifest=await page.evaluate(async()=>{
  const link=document.querySelector('link[rel="manifest"]');
  if(!link)throw new Error("Manifest link is missing.");
  const response=await fetch(link.href);
  if(!response.ok)throw new Error("Manifest could not be fetched.");
  return response.json();
 });
 if(manifest.display!=="standalone"||manifest.start_url!=="/workstation.html")throw new Error("Manifest display or start URL is incorrect.");
 const icon=manifest.icons?.find(x=>x.src);
 if(!icon||icon.type!=="image/svg+xml")throw new Error("Manifest install icon is missing or has an unexpected type.");
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await page.reload({waitUntil:"domcontentloaded"});
 const controlled=await page.evaluate(()=>!!navigator.serviceWorker.controller);
 if(!controlled)throw new Error("Service worker did not control the workstation after reload.");
 const controllerScript=await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL);
 if(!controllerScript.endsWith("/service-worker.js"))throw new Error("Unexpected service worker controls the app.");
 if(!await page.locator("#module-select").count())throw new Error("Calculator module selector is missing.");


 // Verify every existing module remains reachable through the original selector.
 const moduleValues=await page.locator("#module-select option").evaluateAll(options=>options.map(option=>option.value));
 for(const value of moduleValues){
  await page.selectOption("#module-select",value);
  if(!await page.locator("#panel-"+value+".active").count())throw new Error("Module navigation failed for "+value+".");
 }
 // Mock the live FX endpoint so the currency conversion path is deterministic in CI.
 await page.route("https://open.er-api.com/v6/latest/USD",route=>route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({result:"success",rates:{KES:130.5},time_last_update_utc:new Date().toUTCString()})}));
 await page.selectOption("#module-select","currency");await page.locator("#currency-amount").fill("100");await page.selectOption("#currency-direction","USD-KES");await page.locator("#convert-btn").click();
 await page.waitForFunction(()=>document.querySelector("#converter-result")?.textContent.includes("13050.00 KES"));
 if(!/13050\.00 KES/.test(await page.locator("#converter-result").textContent()))throw new Error("Currency conversion reference case failed.");
 await page.locator("#currency-amount").fill("0");await page.locator("#convert-btn").click();
 if(!/Enter a valid amount/.test(await page.locator("#converter-result").textContent()))throw new Error("Currency converter accepted a zero amount.");
 await page.unroute("https://open.er-api.com/v6/latest/USD");
 await page.evaluate(()=>localStorage.setItem("rate_USD-KES",JSON.stringify({rate:130,fetchedAt:Date.now(),providerUpdatedAt:Date.now()})));
 await page.route("https://open.er-api.com/v6/latest/USD",route=>route.abort());
 await page.locator("#currency-amount").fill("100");await page.locator("#convert-btn").click();
 await page.waitForFunction(()=>document.querySelector("#converter-result")?.textContent.includes("cached indicative rate"));
 if(!/13000\.00 KES/.test(await page.locator("#converter-result").textContent()))throw new Error("Currency converter did not use a valid cached rate after live refresh failure.");
 await page.unroute("https://open.er-api.com/v6/latest/USD");

 // Exercise representative calculator workflows at desktop and mobile widths.
 for (const viewport of [{width:1440,height:960},{width:1024,height:900},{width:768,height:900},{width:390,height:844}]) {
  await page.setViewportSize(viewport);
  await page.selectOption("#module-select","basic");
  await page.locator("#calc-num1").fill("12");
  await page.locator("#calc-num2").fill("3");
  await page.locator("#calc-operation").selectOption("add");
  await page.locator("#calc-btn").click();
  await page.waitForFunction(()=>document.querySelector("#calc-result")?.textContent.includes("15"));
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
  if(overflow)throw new Error(`Horizontal page overflow at ${viewport.width}px viewport.`);
 }
 await page.selectOption("#module-select","electrical");
 await page.selectOption("#ohm-mode","voltage");
 await page.locator("#elec-a").fill("2");
 await page.locator("#elec-b").fill("5");
 await page.locator("#elec-btn").click();
 if(!/10\s*V/.test(await page.locator("#elec-result").textContent()))throw new Error("Electrical voltage calculation failed.");
 await page.selectOption("#module-select","matrix");
 await page.selectOption("#matrix-op","det2");
 for (const [id,value] of [["m00","1"],["m01","2"],["m10","3"],["m11","4"]]) await page.locator("#"+id).fill(value);
 await page.locator("#matrix-btn").click();
 if (!/-2/.test(await page.locator("#matrix-result").textContent())) throw new Error("2x2 determinant reference case failed.");

 await page.selectOption("#matrix-op","det3");
 for(const [id,value] of [["m00","1"],["m01","2"],["m02","3"],["m10","0"],["m11","1"],["m12","4"],["m20","5"],["m21","6"],["m22","0"]])await page.locator("#"+id).fill(value);
 await page.locator("#matrix-btn").click();
 if(!/1/.test(await page.locator("#matrix-result").textContent()))throw new Error("3x3 determinant browser reference case failed.");
 await page.selectOption("#matrix-op","mul22");
 for (const [id,value] of [["m00","1"],["m01","2"],["m10","3"],["m11","4"],["n00","5"],["n01","6"],["n10","7"],["n11","8"]]) await page.locator("#"+id).fill(value);
 await page.locator("#matrix-btn").click();
 if(!/19[\s\S]*22[\s\S]*43[\s\S]*50/.test(await page.locator("#matrix-result").textContent()))throw new Error("2x2 matrix multiplication reference case failed: "+await page.locator("#matrix-result").textContent());
 await page.selectOption("#module-select","finance");
 await page.selectOption("#fin-mode","loan");
 await page.locator("#fin-p").fill("1000");
 await page.locator("#fin-r").fill("0");
 await page.locator("#fin-n").fill("10");
 await page.locator("#fin-btn").click();
 if(!/100(?:\.00)?/.test(await page.locator("#fin-result").textContent()))throw new Error("Zero-interest loan calculation failed.");


 await page.selectOption("#fin-mode","loan");
 await page.locator("#fin-p").fill("10000");
 await page.locator("#fin-r").fill("0.01");
 await page.locator("#fin-n").fill("12");
 await page.locator("#fin-btn").click();
 if(!/888\.49/.test(await page.locator("#fin-result").textContent()))throw new Error("Fixed-rate loan reference case failed.");
 await page.selectOption("#fin-mode","fire");
 await page.locator("#fin-p").fill("100");
 await page.locator("#fin-r").fill("0");
 await page.locator("#fin-n").fill("100");
 await page.locator("#fin-t").fill("300");
 await page.locator("#fin-btn").click();
 if(!/Reached target in 2 months/.test(await page.locator("#fin-result").textContent()))throw new Error("FIRE target projection reference case failed.");
 // Independent financial reference cases: compound, inflation, CAGR, break-even, tax and amortization.
 await page.selectOption("#module-select","finance");
 await page.selectOption("#fin-mode","compound");
 await page.locator("#fin-p").fill("1000");
 await page.locator("#fin-r").fill("0.1");
 await page.locator("#fin-n").fill("1");
 await page.locator("#fin-t").fill("1");
 await page.locator("#fin-btn").click();
 if(!/1100(?:\.00)?/.test(await page.locator("#fin-result").textContent()))throw new Error("Compound-interest reference case failed.");
 await page.selectOption("#fin-mode","inflation");
 await page.locator("#fin-p").fill("1000");
 await page.locator("#fin-r").fill("0.1");
 await page.locator("#fin-n").fill("2");
 await page.locator("#fin-btn").click();
 if(!/1210(?:\.00)?/.test(await page.locator("#fin-result").textContent()))throw new Error("Inflation-adjustment reference case failed.");
 await page.selectOption("#fin-mode","amort");
 await page.locator("#fin-p").fill("1000");
 await page.locator("#fin-r").fill("0.01");
 await page.locator("#fin-n").fill("12");
 await page.locator("#fin-btn").click();
 if(!/88\.85/.test(await page.locator("#fin-result").textContent()))throw new Error("Amortization payment reference case failed.");
  const schedule=await page.locator("#amort-table tr").evaluateAll(rows=>rows.slice(1).map(row=>Array.from(row.querySelectorAll("td")).map(cell=>Number(cell.textContent.replace(/,/g,"")))));
  const principalTotal=schedule.reduce((sum,row)=>sum+row[2],0);
  const interestTotal=schedule.reduce((sum,row)=>sum+row[1],0);
  if(Math.abs(principalTotal-1000)>0.001||Math.abs(interestTotal-66.18)>0.02||schedule.at(-1)[3]!==0)throw new Error("Displayed amortization schedule does not reconcile to principal, interest and zero closing balance.");
  await page.selectOption("#fin-mode","fire");
  await page.locator("#fin-p").fill("0");await page.locator("#fin-r").fill("0");await page.locator("#fin-n").fill("10");await page.locator("#fin-t").fill("12000");
  await page.locator("#fin-btn").click();
  if(!/Reached target in 1200 months/.test(await page.locator("#fin-result").textContent()))throw new Error("FIRE 100-year boundary was incorrectly reported as unreachable.");
  await page.locator("#fin-p").fill("100");await page.locator("#fin-n").fill("0");await page.locator("#fin-t").fill("101");
  await page.locator("#fin-btn").click();
  if(!/Target not reached within 100 years/.test(await page.locator("#fin-result").textContent()))throw new Error("Unreachable FIRE target was incorrectly reported as reached.");
 await page.selectOption("#module-select","roi");
 await page.selectOption("#roi-mode","cagr");
 await page.locator("#roi-a").fill("100");
 await page.locator("#roi-b").fill("121");
 await page.locator("#roi-c").fill("2");
 await page.locator("#roi-btn").click();
 if(!/10(?:\.00)?\s*%/.test(await page.locator("#roi-result").textContent()))throw new Error("CAGR reference case failed.");
 await page.selectOption("#roi-mode","breakeven");
 await page.locator("#roi-a").fill("1000");
 await page.locator("#roi-b").fill("50");
 await page.locator("#roi-c").fill("30");
 await page.locator("#roi-btn").click();
 if(!/50(?:\.00)? units/.test(await page.locator("#roi-result").textContent()))throw new Error("Break-even reference case failed.");
 await page.selectOption("#roi-mode","tax");
 await page.locator("#roi-a").fill("1000");
 await page.locator("#roi-b").fill("10");
 await page.locator("#roi-c").fill("500");
 await page.locator("#roi-d").fill("20");
 await page.locator("#roi-btn").click();
 if(!/150(?:\.00)?/.test(await page.locator("#roi-result").textContent()))throw new Error("Two-rate tax reference case failed.");
 await page.selectOption("#module-select","roi");
 await page.selectOption("#roi-mode","roi");
 await page.locator("#roi-a").fill("100");
 await page.locator("#roi-b").fill("150");
 await page.locator("#roi-btn").click();
 if(!/50(?:\.00)?\s*%/.test(await page.locator("#roi-result").textContent()))throw new Error("ROI calculation failed.");
 await page.selectOption("#module-select","architectural");
 await page.selectOption("#arch-mode","pythag");
 await page.locator("#arch-a").fill("3");
 await page.locator("#arch-b").fill("4");
 await page.locator("#arch-btn").click();
 if(!/=\s*5(?:\D|$)/.test(await page.locator("#arch-result").textContent()))throw new Error("Pythagorean calculation failed: "+await page.locator("#arch-result").textContent());
 await page.selectOption("#arch-mode","volume");
 await page.locator("#arch-a").fill("2");
 await page.locator("#arch-b").fill("3");
 await page.locator("#arch-c").fill("4");
 await page.locator("#arch-btn").click();
 if(!/24(?:\.0000)? m³/.test(await page.locator("#arch-result").textContent()))throw new Error("Architectural volume reference case failed.");

 await page.selectOption("#arch-mode","concrete");
 await page.locator("#arch-a").fill("1");
 await page.locator("#arch-b").fill("");
 await page.locator("#arch-btn").click();
 const concreteText=await page.locator("#arch-result").textContent();
 if(!/Cement ≈ 317 kg/.test(concreteText)||!/Sand ≈ 704 kg/.test(concreteText)||!/Aggregate ≈ 1320 kg/.test(concreteText))throw new Error("Concrete 1:2:4 dry-volume reference case failed.");
  await page.locator("#arch-b").fill("6");await page.locator("#arch-btn").click();
  if(!/seven total parts/i.test(await page.locator("#arch-result").textContent()))throw new Error("Concrete estimator accepted an invalid 1:2:4 ratio denominator.");
 await page.selectOption("#arch-mode","beam");
 await page.locator("#arch-a").fill("10");
 await page.locator("#arch-b").fill("4");
 await page.locator("#arch-c").fill("1");
 await page.locator("#arch-btn").click();
 if(!/10(?:\.000)? kN·m/.test(await page.locator("#arch-result").textContent()))throw new Error("Point-load beam moment reference case failed.");
 await page.locator("#arch-c").fill("2");
 await page.locator("#arch-btn").click();
 if(!/20(?:\.000)? kN·m/.test(await page.locator("#arch-result").textContent()))throw new Error("UDL beam moment reference case failed.");

 // Cover additional everyday modules and invalid-input handling.
 await page.selectOption("#module-select","basic");
 await page.locator("#expr-input").fill("2+3*(4^2)");
 await page.locator("#expr-btn").click();
 if(!/50/.test(await page.locator("#expr-result").textContent()))throw new Error("Expression parser UI reference case failed.");
  await page.locator("#expr-input").fill("1km+1kg");await page.locator("#expr-btn").click();
  if(!/incompatible units/i.test(await page.locator("#expr-result").textContent()))throw new Error("Expression parser allowed incompatible physical units to be added.");
 await page.selectOption("#module-select","statistics");
 await page.locator("#stat-input").fill("1, 2, 2, 3");
 await page.locator("#stat-btn").click();
 if(!/Mean=2/.test(await page.locator("#stat-result").textContent()))throw new Error("Statistics reference case failed.");
 await page.locator("#stat-input").fill("1, invalid, 3");
 await page.locator("#stat-btn").click();
 if(!/valid finite numbers/i.test(await page.locator("#stat-result").textContent()))throw new Error("Statistics invalid-input validation failed.");
 await page.selectOption("#module-select","base");
 await page.selectOption("#base-from","2");
 await page.locator("#base-input").fill("1011");
 await page.locator("#base-convert").click();
 if(!/Decimal: 11/.test(await page.locator("#base-result").textContent()))throw new Error("Base conversion reference case failed.");
 await page.locator("#base-input").fill("102");
 await page.locator("#base-convert").click();
 if(!/not valid for base 2/i.test(await page.locator("#base-result").textContent()))throw new Error("Base conversion invalid-digit validation failed.");
 await page.selectOption("#module-select","estimator");
 await page.locator("#est-len").fill("5");
 await page.locator("#est-wid").fill("4");
 await page.locator("#est-cov").fill("10");
 await page.locator("#est-coats").fill("2");
 await page.locator("#est-btn").click();
 if(!/4 unit\(s\) needed/.test(await page.locator("#est-result").textContent()))throw new Error("Paint/tile estimator reference case failed.");
 await page.locator("#est-cov").fill("0");
 await page.locator("#est-btn").click();
 if(!/positive dimensions and coverage/i.test(await page.locator("#est-result").textContent()))throw new Error("Estimator invalid-input validation failed.");
 await page.selectOption("#module-select","fuel");
 await page.locator("#fuel-dist").fill("100");
 await page.locator("#fuel-eff").fill("10");
 await page.locator("#fuel-price").fill("2");
 await page.locator("#fuel-btn").click();
 if(!/Fuel needed: 10 L.*Cost: 20/.test(await page.locator("#fuel-result").textContent()))throw new Error("Fuel calculator reference case failed.");
 await page.locator("#fuel-eff").fill("0");
 await page.locator("#fuel-btn").click();
 if(!/fuel efficiency must be positive/i.test(await page.locator("#fuel-result").textContent()))throw new Error("Fuel invalid-input validation failed.");
 await page.selectOption("#module-select","datetime");
 await page.locator("#dt-base").fill("2024-02-28");
 await page.locator("#dt-shift").fill("1");
 await page.locator("#dt-shift-btn").click();
 if(!/2024-02-29/.test(await page.locator("#dt-shift-result").textContent()))throw new Error("Leap-day date-shift reference case failed.");

 await page.selectOption("#module-select","roof");
 await page.locator("#roof-rise").fill("3");
 await page.locator("#roof-run").fill("4");
 await page.locator("#roof-btn").click();
 if(!/36\.87/.test(await page.locator("#roof-result").textContent())||!/75/.test(await page.locator("#roof-result").textContent())||!/5(?:\.0000)?/.test(await page.locator("#roof-result").textContent()))throw new Error("Roof pitch 3-4-5 reference case failed.");
  await page.locator("#roof-run").fill("0");await page.locator("#roof-btn").click();
  if(!/positive/i.test(await page.locator("#roof-result").textContent()))throw new Error("Roof calculator accepted zero run.");

 
 // Additional independent reference checks across engineering and construction modes.
 await page.selectOption("#module-select","electrical");
 for(const [mode,a,b,c,expected,unit] of [
  ["current","12","4","","3","A"],["resistance","12","3","","4","Ω"],["power","12","2","","24","W"],
  ["threephase","400","10","0.8","5542.56","W"],["divider","12","1000","1000","6","V"],
  ["battery","5000","500","","10","h"],["led","12","2","20","500","Ω"],["rc","1000","0.0001","","0.1","s"]
 ]){
  await page.selectOption("#ohm-mode",mode);await page.locator("#elec-a").fill(a);await page.locator("#elec-b").fill(b);
  if(c)await page.locator("#elec-c").fill(c);await page.locator("#elec-btn").click();
  const output=await page.locator("#elec-result").textContent();
  if(!output.includes(unit)||!output.includes(expected))throw new Error("Electrical "+mode+" displayed output mismatch: "+output);
 }
 await page.selectOption("#module-select","architectural");
 await page.selectOption("#arch-mode","stairs");
 await page.locator("#arch-a").fill("2800");await page.locator("#arch-b").fill("250");await page.locator("#arch-c").fill("190");await page.locator("#arch-btn").click();
 if(!/Risers: 15/.test(await page.locator("#arch-result").textContent())||!/treads: 14/.test(await page.locator("#arch-result").textContent())||!/3500 mm/.test(await page.locator("#arch-result").textContent()))throw new Error("Stair estimate display mismatch.");
 await page.selectOption("#arch-mode","trapezoid");
 await page.locator("#arch-a").fill("4");await page.locator("#arch-b").fill("6");await page.locator("#arch-c").fill("3");await page.locator("#arch-btn").click();
 if(!/15(?:\.0000)? m²/.test(await page.locator("#arch-result").textContent()))throw new Error("Trapezoid display mismatch.");
 await page.selectOption("#arch-mode","circle-seg");
 await page.locator("#arch-a").fill("2");await page.locator("#arch-b").fill("90");await page.locator("#arch-btn").click();
 if(!/1\.1416 m²/.test(await page.locator("#arch-result").textContent()))throw new Error("Circular segment display mismatch.");
 await page.selectOption("#arch-mode","heron");
 await page.locator("#arch-a").fill("3");await page.locator("#arch-b").fill("4");await page.locator("#arch-c").fill("5");await page.locator("#arch-btn").click();
 if(!/6(?:\.0000)? m²/.test(await page.locator("#arch-result").textContent()))throw new Error("Heron display mismatch.");
 await page.selectOption("#arch-mode","rebar");
 await page.locator("#arch-a").fill("12");await page.locator("#arch-b").fill("6");await page.locator("#arch-btn").click();
 if(!/5\.333 kg/.test(await page.locator("#arch-result").textContent()))throw new Error("Rebar display mismatch.");
 await page.selectOption("#module-select","estimator");
 await page.locator("#est-len").fill("4");await page.locator("#est-wid").fill("3");await page.locator("#est-cov").fill("6");await page.locator("#est-coats").fill("2");await page.locator("#est-btn").click();
 if(!/24\.00 m²/.test(await page.locator("#est-result").textContent())||!/4 unit/.test(await page.locator("#est-result").textContent()))throw new Error("Surface estimator display mismatch.");
 await page.selectOption("#module-select","fuel");
 await page.locator("#fuel-dist").fill("500");await page.locator("#fuel-eff").fill("10");await page.locator("#fuel-price").fill("200");await page.locator("#fuel-btn").click();
 if(!/Fuel needed: 50 L.*Cost: 10000/.test(await page.locator("#fuel-result").textContent()))throw new Error("Fuel calculator display mismatch.");
 await page.selectOption("#module-select","base");
 for(const [base,value,expected] of [["2","1011","11"],["8","17","15"],["10","255","255"],["16","ff","255"]]){
  await page.selectOption("#base-from",base);await page.locator("#base-input").fill(value);await page.locator("#base-convert").click();
  if(!new RegExp("Decimal: "+expected+"(?:\\n|$)").test(await page.locator("#base-result").textContent()))throw new Error("Base "+base+" conversion mismatch.");
 }
 await page.selectOption("#base-from","2");await page.locator("#base-input").fill("102");await page.locator("#base-convert").click();
 if(!/not valid for base 2/i.test(await page.locator("#base-result").textContent()))throw new Error("Invalid binary digit was not rejected.");
 await page.selectOption("#module-select","symbolic");
 await page.waitForFunction(()=>window.nerdamer&&window.math&&window.katex,{timeout:20000});
 await page.locator("#sym-solve-input").fill("x^2-1=0");await page.locator("#sym-solve-btn").click();
 await page.waitForFunction(()=>document.querySelector("#sym-solve-solutions")?.textContent.trim().length>0);
 const roots=await page.locator("#sym-solve-solutions").textContent();
 if(!/1/.test(roots)||!/-1/.test(roots))throw new Error("Symbolic quadratic solve reference case failed: "+roots);
 await page.locator('[data-sym="diff"]').click();await page.locator("#sym-diff-input").fill("x^3");await page.locator("#sym-diff-btn").click();
 if(!/3/.test(await page.locator("#sym-diff-result").textContent())||!/x/.test(await page.locator("#sym-diff-result").textContent()))throw new Error("Symbolic differentiation reference case failed.");
 await page.locator('[data-sym="int"]').click();await page.locator("#sym-int-input").fill("x^2");await page.locator("#sym-int-lower").fill("0");await page.locator("#sym-int-upper").fill("3");await page.locator("#sym-int-btn").click();
 if(!/9/.test(await page.locator("#sym-int-result").textContent()))throw new Error("Symbolic definite integration reference case failed.");
 await page.locator('[data-sym="simplify"]').click();await page.locator("#sym-simp-input").fill("(x^2-1)/(x-1)");await page.locator("#sym-simp-btn").click();
 if(/Error/.test(await page.locator("#sym-simp-result").textContent()))throw new Error("Symbolic simplification returned an error.");
 await page.locator('[data-sym="evaluate"]').click();await page.locator("#sym-eval-input").fill("5 km + 300 m");await page.locator("#sym-eval-btn").click();
 if(!/m/.test(await page.locator("#sym-eval-result").textContent()))throw new Error("Symbolic unit evaluation did not return a length unit.");
 if(await page.locator("#mat-btn").count()){
  await page.locator("#mat-a").fill("1,2;3,4");await page.selectOption("#mat-op","det");await page.locator("#mat-btn").click();
  if(!/-2/.test(await page.locator("#mat-result").textContent()))throw new Error("Symbolic matrix determinant reference case failed.");
  for(const [op,pattern] of [["inv",/A⁻¹|A\^{-1}/],["transpose",/Aᵀ|A\^\{T\}/],["trace",/5/],["mul",/19|22|43|50/],["add",/6|8|10|12/],["eigen",/L|lambda|λ/]]){
   await page.locator("#mat-a").fill("1,2;3,4");await page.locator("#mat-b").fill("5,6;7,8");await page.selectOption("#mat-op",op);await page.locator("#mat-btn").click();
   if(!pattern.test(await page.locator("#mat-result").textContent()))throw new Error("Symbolic matrix "+op+" operation failed.");
  }
  if(!/-2/.test(await page.locator("#mat-result").textContent()))throw new Error("Symbolic matrix determinant reference case failed.");
  await page.locator("#mat-a").fill("1,2;3");await page.locator("#mat-btn").click();
  if(!/Error|dimension|square/i.test(await page.locator("#mat-result").textContent()))throw new Error("Malformed symbolic matrix was not rejected.");
 }

  await context.setOffline(true);
 await page.reload({waitUntil:"domcontentloaded"});
 if(!await page.locator("#module-select").count())throw new Error("Workstation shell did not reload offline.");
 if(!await page.locator("#panel-basic").count())throw new Error("Basic calculator panel is missing offline.");
 // Confirm the app shell includes every same-origin script referenced by the workstation.
 const localScripts=await page.locator("script[src]").evaluateAll(nodes=>nodes.map(node=>new URL(node.src,location.href)).filter(url=>url.origin===location.origin).map(url=>url.pathname));
 const cachedScripts=await page.evaluate(async(name)=>{const cache=await caches.open(name);return (await cache.keys()).map(request=>new URL(request.url).pathname);},cacheName);
 const uncachedScripts=localScripts.filter(path=>!cachedScripts.includes(path));
 if(uncachedScripts.length)throw new Error("Local workstation scripts are missing from the offline app shell: "+uncachedScripts.join(", "));
 // Exercise core modules while the browser is offline, not just the static HTML shell.
 await page.selectOption("#module-select","basic");
 await page.locator("#calc-num1").fill("12");
 await page.locator("#calc-num2").fill("3");
 await page.locator("#calc-operation").selectOption("add");
 await page.locator("#calc-btn").click();
 if(!/15/.test(await page.locator("#calc-result").textContent()))throw new Error("Basic calculator did not calculate while offline.");
 await page.selectOption("#module-select","matrix");
 await page.selectOption("#matrix-op","det2");
 for (const [id,value] of [["m00","1"],["m01","2"],["m10","3"],["m11","4"]]) await page.locator("#"+id).fill(value);
 await page.locator("#matrix-btn").click();
 if(!/-2/.test(await page.locator("#matrix-result").textContent()))throw new Error("Matrix calculator did not calculate while offline.");
 if(errors.length)throw new Error("Browser JavaScript errors: "+errors.join("; "));
 process.stdout.write("PWA smoke test passed: manifest, service-worker control, workstation shell and offline navigation.\n");
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
