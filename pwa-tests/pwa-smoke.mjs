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
 if(!workerSource.includes("zerash-shell-v2"))throw new Error("Expected current offline cache version was not found.");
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
 await context.setOffline(true);
 await page.reload({waitUntil:"domcontentloaded"});
 if(!await page.locator("#module-select").count())throw new Error("Workstation shell did not reload offline.");
 if(!await page.locator("#panel-basic").count())throw new Error("Basic calculator panel is missing offline.");
 if(errors.length)throw new Error("Browser JavaScript errors: "+errors.join("; "));
 process.stdout.write("PWA smoke test passed: manifest, service-worker control, workstation shell and offline navigation.\n");
}finally{
 await browser.close();
 await new Promise(resolveClose=>server.close(resolveClose));
}
