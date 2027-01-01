import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth,onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getIdToken } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";
import { API_PLATFORM_BASE,apiPlatformConfigured } from "./api-platform-config.js";

const $=id=>document.getElementById(id);
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);let user=null;let busy=false;let currentPlan="free";let securityReady=false;const pendingWebhookTokens=new Map();$("create-hook").disabled=true;
function message(text,error=false){$("message").textContent=text;$("message").style.borderLeft=error?"3px solid #ff7788":"3px solid #45e7ff";}
function base(){return API_PLATFORM_BASE.replace(/\/$/,"");}
async function call(path,options={}){
 if(!apiPlatformConfigured)throw new Error("Deploy api-platform-worker, then set its workers.dev URL in api-platform-config.js.");
 if(!user)throw new Error("Sign in with your verified Zerash account first.");
 const token=await getIdToken(user,true);
 const response=await fetch(base()+path,{...options,headers:{"Authorization":"Bearer "+token,...(options.body?{"Content-Type":"application/json"}:{}),...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||"Request failed ("+response.status+").");
 return data;
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
async function copySecret(value,status){
 try{
  if(navigator.clipboard&&window.isSecureContext){
   await navigator.clipboard.writeText(value);
  }else{
   const area=el("textarea");
   area.value=value;
   area.setAttribute("readonly","");
   area.style.position="fixed";
   area.style.opacity="0";
   document.body.append(area);
   area.select();
   const copied=document.execCommand("copy");
   area.remove();
   if(!copied)throw new Error("Clipboard access was blocked. Select and copy the key manually.");
  }
  status.textContent="Copied. Keep this value private.";
 }catch(error){
  status.textContent=error.message||"Copy failed. Select the key above and copy it manually.";
 }
}
function showSecret(targetId,intro,value,label){
 const panel=$(targetId);
 panel.replaceChildren();
 panel.classList.remove("hidden");
 panel.append(el("p","",intro));
 const output=el("pre","",value);
 output.setAttribute("aria-label",label);
 panel.append(output);
 const controls=el("div","row");
 const copy=el("button","secondary","Copy "+label);
 copy.style.minWidth="150px";
 copy.style.fontWeight="800";
 copy.type="button";
 const status=el("small","muted","This value is shown only once. Store it securely.");
 copy.addEventListener("click",()=>copySecret(value,status));
 controls.append(copy,status);
 panel.append(controls);
}
async function load(){
 if(!user)return;
 try{
  const [usage,keys,hooks]=await Promise.all([call("/dashboard/usage"),call("/dashboard/keys"),call("/dashboard/webhooks")]);
  currentPlan=usage.plan||"free";const burstText=usage.burstLimit?usage.burstLimit+" / minute":"burst limits pending secure Worker deployment";
  $("used").textContent=usage.used;$("quota").textContent=currentPlan+" plan · "+usage.limit+" requests / 30 days · "+burstText+". Webhooks: "+(currentPlan==="professional"?"Professional entitlement":"Professional only")+".";
  $("create-hook").disabled=!(securityReady&&currentPlan==="professional");
  $("create-key").disabled=currentPlan==="free";
  $("key-label").disabled=currentPlan==="free";
  if(currentPlan==="free")message("API key creation is a Plus / Professional entitlement. Existing calculator tools remain free.");
  $("keys").replaceChildren(el("p","muted","Your API keys"));
  keys.keys.forEach(k=>{const row=el("div","item");const left=el("div","",k.label);left.append(el("small","",k.key_prefix+"… · "+k.status));const btn=el("button","danger","Revoke");btn.className="danger";btn.onclick=async()=>{try{await call("/dashboard/keys/"+k.id,{method:"DELETE"});await load();message("API key revoked.");}catch(e){message(e.message,true);}};row.append(left,btn);$("keys").append(row);});
  $("hooks").replaceChildren(el("p","muted","Registered webhook endpoints"));
  hooks.webhooks.forEach(h=>{const row=el("div","item");const left=el("div","",h.url);left.append(el("small","",h.events.join(", ")+" · "+(h.verified?"verified":securityReady?"pending verification":"verification status unavailable until secure Worker deployment")));if(!h.verified&&pendingWebhookTokens.has(h.id)){const verify=el("button","secondary","Verify endpoint");verify.onclick=async()=>{try{await call("/dashboard/webhooks/"+h.id+"/verify",{method:"POST",body:JSON.stringify({verificationToken:pendingWebhookTokens.get(h.id)})});pendingWebhookTokens.delete(h.id);await load();message("Webhook ownership verified.");}catch(e){message(e.message,true);}};row.append(left,verify);}else{row.append(left,el("small","muted",h.verified?"":"Recreate this endpoint if its one-time verification token was lost."));}const btn=el("button","danger","Disable");btn.onclick=async()=>{try{await call("/dashboard/webhooks/"+h.id,{method:"DELETE"});pendingWebhookTokens.delete(h.id);await load();message("Webhook disabled.");}catch(e){message(e.message,true);}};row.append(btn);$("hooks").append(row);});
 }catch(e){message(e.message,true);}
}
$("signin").onclick=()=>{if(user){load().then(()=>message("Developer dashboard refreshed."));return;}window.location.href="login.html";};
$("create-key").onclick=async()=>{if(busy)return;busy=true;try{const data=await call("/dashboard/keys",{method:"POST",body:JSON.stringify({label:$("key-label").value})});showSecret("new-key","Copy and securely store this API key. It will not be shown again:",data.apiKey,"API key");message("API key created. Store it securely; never publish it.");await load();}catch(e){message(e.message,true);}finally{busy=false;}};
$("create-hook").onclick=async()=>{if(busy)return;if(!securityReady||currentPlan!=="professional"){message("Webhook creation is available only after the secure Worker and encryption key are deployed, for Professional accounts.",true);return;}busy=true;try{const events=[...$("hook-events").selectedOptions].map(x=>x.value);const data=await call("/dashboard/webhooks",{method:"POST",body:JSON.stringify({url:$("hook-url").value,events})});pendingWebhookTokens.set(data.id,data.verificationToken);showSecret("new-secret","Store both values securely. The signing secret authenticates event deliveries; the verification token proves endpoint control. Configure your endpoint to return the verification token as plain text when it receives a GET request with the zerash_challenge query parameter.", "Signing secret: "+data.secret+"\nVerification token: "+data.verificationToken,"webhook credentials");message("Webhook created in pending state. Configure its verification response, then choose Verify endpoint.");await load();}catch(e){message(e.message,true);}finally{busy=false;}};
if(apiPlatformConfigured){fetch(base()+"/health").then(r=>r.json()).then(d=>{securityReady=d.status==="online"&&d.securityVersion===2&&d.webhookEncryptionReady===true;$("connection").textContent=d.status==="online"?(securityReady?"API service online · webhook security ready":"API service online · security update pending"):"API service unavailable";$("create-hook").disabled=!(securityReady&&currentPlan==="professional");}).catch(()=>{$("connection").textContent="API service unreachable";$("create-hook").disabled=true;});}else $("connection").textContent="Worker deployment required";
onAuthStateChanged(auth,async current=>{user=current;if(current){$("identity").textContent=current.email||"Signed in";message("Signed in. Loading your developer resources.");await load();}else{$("identity").textContent="Not signed in";}});
