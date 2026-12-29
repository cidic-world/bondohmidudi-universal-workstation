import { createRemoteJWKSet, jwtVerify } from "jose";
import { assertPublicDnsHost } from "./security.js";

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const EVENTS = ["calculation.completed", "api.quota.warning"];
const json = (data, status=200, origin="") => {
  const h = new Headers({"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"});
  if (origin) { h.set("access-control-allow-origin", origin); h.set("vary","Origin"); }
  return new Response(JSON.stringify(data),{status,headers:h});
};
const allowedOrigin = (origin,env) => !!origin && (env.ALLOWED_ORIGINS||"").split(",").map(x=>x.trim()).includes(origin);
function cors(origin) { return new Headers({"access-control-allow-origin":origin,"access-control-allow-methods":"GET, POST, DELETE, OPTIONS","access-control-allow-headers":"content-type, authorization","access-control-max-age":"86400","vary":"Origin"}); }
async function firebaseUser(request,env) {
  const m=(request.headers.get("authorization")||"").match(/^Bearer\s+(.+)$/i);
  if(!m) throw new Error("AUTH_REQUIRED");
  const {payload}=await jwtVerify(m[1],JWKS,{issuer:`https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,audience:env.FIREBASE_PROJECT_ID,algorithms:["RS256"]});
  if(!payload.sub || payload.email_verified!==true) throw new Error("VERIFIED_EMAIL_REQUIRED");
  return payload.sub;
}
async function sha256(value) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function randomToken(bytes=32) { const a=crypto.getRandomValues(new Uint8Array(bytes)); return [...a].map(x=>x.toString(16).padStart(2,"0")).join(""); }
async function dashboardAuth(request,env) { return firebaseUser(request,env); }
async function readJsonBody(request,maxBytes=8192) {
  if(!(request.headers.get("content-type")||"").toLowerCase().includes("application/json")) throw new Error("Send JSON content.");
  const raw=await request.text();
  if(new TextEncoder().encode(raw).byteLength>maxBytes) throw new Error("Request body is too large.");
  let body; try{body=JSON.parse(raw);}catch{throw new Error("Request body must contain valid JSON.");}
  if(!body || typeof body!=="object" || Array.isArray(body)) throw new Error("Request body must be a JSON object.");
  return body;
}
async function planFor(uid,env) {
  const row=await env.DB.prepare("SELECT plan,status,current_period_end FROM subscriptions WHERE firebase_uid=?").bind(uid).first();
  if(!row || row.status!=="active" || Number(row.current_period_end)<=Math.floor(Date.now()/1000)) return "free";
  const plan=String(row.plan||"").toLowerCase();
  return Object.hasOwn(limits,plan) ? plan : "free";
}
const limits={free:100,plus:10000,professional:50000};
const burstLimits={free:60,plus:120,professional:300};
function entitlements(plan){return {plan,calculator:{allExistingModules:true,signInRequired:false},api:{enabled:true,requestsPer30Days:limits[plan],burstPerMinute:burstLimits[plan]},webhooks:{enabled:plan==="professional",endpointVerificationRequired:true},cloudSync:false,liveCollaboration:false};}
async function enforceRateLimit(env,key,limit){const now=Math.floor(Date.now()/1000),windowStart=Math.floor(now/60)*60;const row=await env.DB.prepare("INSERT INTO api_rate_limits(scope_key,window_start,request_count) VALUES(?,?,1) ON CONFLICT(scope_key) DO UPDATE SET window_start=excluded.window_start,request_count=CASE WHEN api_rate_limits.window_start=excluded.window_start THEN api_rate_limits.request_count+1 ELSE 1 END RETURNING request_count").bind(key,windowStart).first();return Number(row?.request_count||0)<=limit;}
const burstLimits={free:60,plus:120,professional:300};
function entitlements(plan){
 return {
  plan,
  calculator:{allExistingModules:true,signInRequired:false},
  api:{enabled:true,requestsPer30Days:limits[plan],burstPerMinute:burstLimits[plan]},
  webhooks:{enabled:plan==="professional",endpointVerificationRequired:true},
  cloudSync:false,
  liveCollaboration:false,
  premiumCalculatorGates:false
 };
}
async function enforceRateLimit(env,key,limit){
 const now=Math.floor(Date.now()/1000),windowStart=Math.floor(now/60)*60;
 const row=await env.DB.prepare("INSERT INTO api_rate_limits(scope_key,window_start,request_count) VALUES(?,?,1) ON CONFLICT(scope_key) DO UPDATE SET window_start=excluded.window_start,request_count=CASE WHEN api_rate_limits.window_start=excluded.window_start THEN api_rate_limits.request_count+1 ELSE 1 END RETURNING request_count").bind(key,windowStart).first();
 return Number(row?.request_count||0)<=limit;
}
function tokenize(input) {
  const out=[]; const re=/\s*([0-9]*\.?[0-9]+(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|\*\*|[()+\-*/^,])/gy;
  let pos=0;
  while(pos<input.length){re.lastIndex=pos;const m=re.exec(input);if(!m)throw new Error("Unsupported character or malformed expression near position "+pos);out.push(m[1]);pos=re.lastIndex;}
  return out;
}
function evaluateExpression(source) {
  if(typeof source!=="string" || !source.trim() || source.length>300) throw new Error("Expression must be a non-empty string of at most 300 characters.");
  const t=tokenize(source);let i=0;
  const peek=()=>t[i]; const take=()=>t[i++];
  const functions={sin:Math.sin,cos:Math.cos,tan:Math.tan,sqrt:Math.sqrt,abs:Math.abs,log:Math.log,log10:Math.log10,exp:Math.exp,floor:Math.floor,ceil:Math.ceil,round:Math.round};
  const primary=()=>{
    const x=take();
    if(x===undefined) throw new Error("Unexpected end of expression.");
    if(x==="+") return primary();
    if(x==="-") return -primary();
    if(x==="("){const v=add();if(take()!==")")throw new Error("Missing closing parenthesis.");return v;}
    if(/^\d/.test(x)){const n=Number(x);if(!Number.isFinite(n))throw new Error("Invalid number.");return n;}
    if(x==="pi")return Math.PI;if(x==="e")return Math.E;
    if(Object.hasOwn(functions,x)){
      if(take()!=="(")throw new Error("Function calls require parentheses.");
      const v=add();if(take()!==")")throw new Error("Missing function parenthesis.");
      const result=functions[x](v);if(!Number.isFinite(result))throw new Error("Function result is outside the real number range.");return result;
    }
    throw new Error("Unknown token: "+x);
  };
  const power=()=>{let v=primary();if(peek()==="^"||peek()==="**"){take();v=v**unary();}return v;};
  const unary=()=>{if(peek()==="+"){take();return unary();}if(peek()==="-"){take();return -unary();}return power();};
  const mul=()=>{let v=unary();while(peek()==="*"||peek()==="/"){const op=take(),r=unary();v=op==="*"?v*r:v/r;if(!Number.isFinite(v))throw new Error("Result is not finite.");}return v;};
  const add=()=>{let v=mul();while(peek()==="+"||peek()==="-"){const op=take(),r=mul();v=op==="+"?v+r:v-r;}return v;};
  const result=add();if(i!==t.length)throw new Error("Unexpected token: "+t[i]);if(!Number.isFinite(result))throw new Error("Result is not finite.");return result;
}
async function encryptWebhookSecret(secret,env){
 const raw=Uint8Array.from(atob(env.WEBHOOK_ENCRYPTION_KEY||""),c=>c.charCodeAt(0));
 if(raw.length!==32)throw new Error("WEBHOOK_ENCRYPTION_KEY must be base64 for 32 random bytes.");
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]);
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(secret));
 const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
 return "enc:v1:"+b64(iv)+":"+b64(cipher);
}
async function decryptWebhookSecret(stored,env){
 if(!String(stored||"").startsWith("enc:v1:"))throw new Error("Legacy webhook secret must be rotated before delivery.");
 const parts=stored.split(":"),raw=Uint8Array.from(atob(env.WEBHOOK_ENCRYPTION_KEY||""),c=>c.charCodeAt(0));
 if(raw.length!==32)throw new Error("Webhook encryption key is unavailable.");
 const from64=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:from64(parts[2])},key,from64(parts[3]));
 return new TextDecoder().decode(plain);
}
async function verifyWebhookTarget(url,token){
 const parsed=new URL(url);await assertPublicDnsHost(parsed.hostname);
 parsed.searchParams.set("zerash_challenge",token);
 const response=await fetch(parsed.toString(),{method:"GET",redirect:"manual",headers:{accept:"text/plain"},signal:AbortSignal.timeout(8000)});
 if(!response.ok||response.status>=300)throw new Error("Endpoint must return a direct 2xx verification response.");
 const body=await response.text();
 if(body.length>512||body.trim()!==token)throw new Error("Endpoint did not return the exact verification token.");
}

async function sendWebhook(env,endpoint,eventType,payload,deliveryId) {
  const body=JSON.stringify(payload);const timestamp=String(Math.floor(Date.now()/1000));
  let clearSecret;try{clearSecret=await decryptWebhookSecret(endpoint.secret,env);await assertPublicDnsHost(new URL(endpoint.url).hostname);}catch(e){return {status:0,error:String(e.message||"Webhook security validation failed").slice(0,200)};}
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(clearSecret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(timestamp+"."+body));
  const hex=[...new Uint8Array(sig)].map(x=>x.toString(16).padStart(2,"0")).join("");
  let status=0,error="";
  try {
    const response=await fetch(endpoint.url,{method:"POST",headers:{"content-type":"application/json","x-zerash-event":eventType,"x-zerash-delivery":deliveryId,"x-zerash-timestamp":timestamp,"x-zerash-signature":"v1="+hex},body,redirect:"manual",signal:AbortSignal.timeout(8000)});
    status=response.status;
    if(status<200||status>=300) error="Webhook returned HTTP "+status;
  } catch(e) { error=String(e.message||"Delivery failed").slice(0,200); }
  return {status,error};
}
async function emitEvent(env,uid,eventType,data) {
  if(await planFor(uid,env)!=="professional")return;
  const endpoints=await env.DB.prepare("SELECT e.* FROM webhook_endpoints e JOIN webhook_security s ON s.endpoint_id=e.id AND s.verified_at IS NOT NULL WHERE e.firebase_uid=? AND e.status='active'").bind(uid).all();
  const now=Math.floor(Date.now()/1000);
  for(const ep of endpoints.results||[]){
    let subscribed=[];try{subscribed=JSON.parse(ep.events_json);}catch{}
    if(!subscribed.includes(eventType))continue;
    const deliveryId=crypto.randomUUID();
    const payload={id:deliveryId,type:eventType,createdAt:now,data};
    await env.DB.prepare("INSERT INTO webhook_deliveries(id,endpoint_id,event_type,payload_json,status,attempts,next_attempt_at,created_at) VALUES(?,?,?,?,'pending',0,?,?)").bind(deliveryId,ep.id,eventType,JSON.stringify(payload),now,now).run();
    const result=await sendWebhook(env,ep,eventType,payload,deliveryId);
    await env.DB.prepare("UPDATE webhook_deliveries SET attempts=1,last_status_code=?,last_error=?,status=?,delivered_at=?,next_attempt_at=? WHERE id=?")
      .bind(result.status||null,result.error||null,result.error?"pending":"delivered",result.error?null:now,now+60,deliveryId).run();
  }
}
async function recordUsage(env,uid,keyId,route,status) {
  await env.DB.prepare("INSERT INTO api_usage(firebase_uid,api_key_id,route,status_code,created_at) VALUES(?,?,?,?,?)").bind(uid,keyId,route,status,Math.floor(Date.now()/1000)).run();
}
async function apiKeyAuth(request,env) {
  const token=(request.headers.get("authorization")||"").replace(/^Bearer\s+/i,"").trim();
  if(!/^zrk_[a-f0-9]{64}$/.test(token))throw new Error("API_KEY_REQUIRED");
  const hash=await sha256(token);
  const row=await env.DB.prepare("SELECT id,firebase_uid FROM api_keys WHERE key_hash=? AND status='active'").bind(hash).first();
  if(!row)throw new Error("INVALID_API_KEY");
  await env.DB.prepare("UPDATE api_keys SET last_used_at=? WHERE id=?").bind(Math.floor(Date.now()/1000),row.id).run();
  return row;
}
async function dashboard(request,env,uid,url) {
  if(!await enforceRateLimit(env,"dashboard:"+uid,30))return json({error:"Dashboard request rate limit reached. Try again in a minute."},429,request.headers.get("Origin"));
  const plan=await planFor(uid,env);
  if(url.pathname==="/dashboard/entitlements" && request.method==="GET")return json({entitlements:entitlements(plan)},200,request.headers.get("Origin"));
  if(url.pathname==="/dashboard/keys" && request.method==="GET"){
    const rows=await env.DB.prepare("SELECT id,label,key_prefix,status,created_at,last_used_at FROM api_keys WHERE firebase_uid=? ORDER BY created_at DESC").bind(uid).all();
    return json({keys:rows.results||[]},200,request.headers.get("Origin"));
  }
  if(url.pathname==="/dashboard/keys" && request.method==="POST"){
    let body;try{body=await readJsonBody(request,2048);}catch(e){return json({error:e.message},400,request.headers.get("Origin"));}const label=String(body.label||"My integration").trim().slice(0,50)||"My integration";
    const raw="zrk_"+randomToken(32),id=crypto.randomUUID(),now=Math.floor(Date.now()/1000);
    await env.DB.prepare("INSERT INTO api_keys(id,firebase_uid,label,key_prefix,key_hash,status,created_at) VALUES(?,?,?,?,?,'active',?)").bind(id,uid,label,raw.slice(0,12),await sha256(raw),now).run();
    return json({id,label,apiKey:raw,warning:"Copy this key now. It cannot be shown again."},201,request.headers.get("Origin"));
  }
  const keyMatch=url.pathname.match(/^\/dashboard\/keys\/([a-f0-9-]+)$/);
  if(keyMatch && request.method==="DELETE"){
    const result=await env.DB.prepare("UPDATE api_keys SET status='revoked' WHERE id=? AND firebase_uid=? AND status='active'").bind(keyMatch[1],uid).run();
    return json({revoked:!!result.meta?.changes},200,request.headers.get("Origin"));
  }
  if(url.pathname==="/dashboard/webhooks" && request.method==="GET"){
    const rows=await env.DB.prepare("SELECT e.id,e.url,e.events_json,e.status,e.created_at,s.verified_at FROM webhook_endpoints e LEFT JOIN webhook_security s ON s.endpoint_id=e.id WHERE e.firebase_uid=? ORDER BY e.created_at DESC").bind(uid).all();
    return json({webhooks:(rows.results||[]).map(x=>({...x,events:JSON.parse(x.events_json),verified:!!x.verified_at}))},200,request.headers.get("Origin"));
  }
  if(url.pathname==="/dashboard/webhooks" && request.method==="POST"){
    if(plan!=="professional")return json({error:"Webhook automation is included with Professional. Existing calculator tools remain free."},403,request.headers.get("Origin"));
    let body;try{body=await readJsonBody(request,4096);}catch(e){return json({error:e.message},400,request.headers.get("Origin"));}
    let parsed;try{parsed=new URL(String(body.url||""));}catch{return json({error:"Enter a valid HTTPS webhook URL."},400,request.headers.get("Origin"));}
    const host=parsed.hostname.toLowerCase();
    if(parsed.protocol!=="https:"||parsed.username||parsed.password||(parsed.port&&parsed.port!=="443")||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")||host.endsWith(".test")||host.endsWith(".example")||host.endsWith(".invalid")||host==="metadata.google.internal"||host.startsWith("[")||/^\d{1,3}(\.\d{1,3}){3}$/.test(host))return json({error:"Use a public HTTPS hostname on port 443. Local, reserved, credential-bearing and IP-literal destinations are not accepted."},400,request.headers.get("Origin"));
    try{await assertPublicDnsHost(host);}catch(e){return json({error:"Webhook DNS validation failed: "+e.message},400,request.headers.get("Origin"));}
    if(!env.WEBHOOK_ENCRYPTION_KEY)return json({error:"Webhook creation is unavailable until the server-side encryption key is configured."},503,request.headers.get("Origin"));
    const events=Array.isArray(body.events)?[...new Set(body.events.filter(x=>EVENTS.includes(x)))]:[];
    if(!events.length)return json({error:"Choose at least one supported event."},400,request.headers.get("Origin"));
    const id=crypto.randomUUID(),secret="whsec_"+randomToken(32),verificationToken="zv_"+randomToken(24),now=Math.floor(Date.now()/1000);
    const encrypted=await encryptWebhookSecret(secret,env);
    await env.DB.prepare("INSERT INTO webhook_endpoints(id,firebase_uid,url,secret,events_json,status,created_at) VALUES(?,?,?,?,?,'active',?)").bind(id,uid,parsed.toString(),encrypted,JSON.stringify(events),now).run();
    await env.DB.prepare("INSERT INTO webhook_security(endpoint_id,challenge_hash,verified_at) VALUES(?,?,NULL)").bind(id,await sha256(verificationToken)).run();
    return json({id,url:parsed.toString(),secret,verificationToken,events,verified:false,warning:"Save the signing secret and verification token. Endpoint is inactive until verified."},201,request.headers.get("Origin"));
  }
  const verifyMatch=url.pathname.match(/^\/dashboard\/webhooks\/([a-f0-9-]+)\/verify$/);
  if(verifyMatch && request.method==="POST"){
    const row=await env.DB.prepare("SELECT e.url,s.challenge_hash,s.verified_at FROM webhook_endpoints e JOIN webhook_security s ON s.endpoint_id=e.id WHERE e.id=? AND e.firebase_uid=? AND e.status='active'").bind(verifyMatch[1],uid).first();
    if(!row)return json({error:"Webhook endpoint not found."},404,request.headers.get("Origin"));
    if(row.verified_at)return json({verified:true},200,request.headers.get("Origin"));
    let body;try{body=await readJsonBody(request,1024);}catch(e){return json({error:e.message},400,request.headers.get("Origin"));}
    const token=String(body.verificationToken||"");
    if(!token||await sha256(token)!==row.challenge_hash)return json({error:"Invalid verification token."},400,request.headers.get("Origin"));
    try{await verifyWebhookTarget(row.url,token);}catch(e){return json({error:e.message||"Endpoint verification failed."},400,request.headers.get("Origin"));}
    await env.DB.prepare("UPDATE webhook_security SET verified_at=? WHERE endpoint_id=? AND verified_at IS NULL").bind(Math.floor(Date.now()/1000),verifyMatch[1]).run();
    return json({verified:true},200,request.headers.get("Origin"));
  }
  const hookMatch=url.pathname.match(/^\/dashboard\/webhooks\/([a-f0-9-]+)$/);
  if(hookMatch && request.method==="DELETE"){
    const result=await env.DB.prepare("UPDATE webhook_endpoints SET status='disabled' WHERE id=? AND firebase_uid=? AND status='active'").bind(hookMatch[1],uid).run();
    return json({disabled:!!result.meta?.changes},200,request.headers.get("Origin"));
  }
  if(url.pathname==="/dashboard/usage" && request.method==="GET"){
    const month=Math.floor(Date.now()/1000)-30*86400;
    const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM api_usage WHERE firebase_uid=? AND created_at>=?").bind(uid,month).first();
    const plan=await planFor(uid,env);
    return json({plan,used:Number(count?.total||0),limit:limits[plan],burstLimit:burstLimits[plan],entitlements:entitlements(plan)},200,request.headers.get("Origin"));
  }
  return json({error:"Dashboard route not found."},404,request.headers.get("Origin"));
}
async function handleApi(request,env,url) {
  let key;
  try{key=await apiKeyAuth(request,env);}catch(e){return json({error:e.message==="INVALID_API_KEY"?"Invalid or revoked API key.":"A valid Zerash API key is required."},401);}
  const plan=await planFor(key.firebase_uid,env);
  if(!await enforceRateLimit(env,"api:"+key.id,burstLimits[plan]))return json({error:"Per-key request rate limit reached. Try again in a minute.",plan,limit:burstLimits[plan],window:"1 minute"},429);
  const month=Math.floor(Date.now()/1000)-30*86400;
  const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM api_usage WHERE firebase_uid=? AND created_at>=?").bind(key.firebase_uid,month).first();
  if(Number(count?.total||0)>=limits[plan]){await recordUsage(env,key.firebase_uid,key.id,url.pathname,429);return json({error:"Monthly API quota reached.",plan,limit:limits[plan]},429);}
  if(url.pathname==="/api/v1/calculate" && request.method==="POST"){
    if(!(request.headers.get("content-type")||"").toLowerCase().includes("application/json"))return json({error:"Send JSON content."},415);
    const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>2048)return json({error:"Request body is too large."},413);
    const body=(()=>{try{return JSON.parse(raw);}catch{return null;}})();
    if(!body||typeof body.expression!=="string"){await recordUsage(env,key.firebase_uid,key.id,url.pathname,400);return json({error:"Send JSON with an expression field."},400);}
    try{
      const result=evaluateExpression(body.expression);
      await recordUsage(env,key.firebase_uid,key.id,url.pathname,200);
      await emitEvent(env,key.firebase_uid,"calculation.completed",{expression:body.expression,result});
      const next=Number(count?.total||0)+1;
      if(next===Math.floor(limits[plan]*0.8)) await emitEvent(env,key.firebase_uid,"api.quota.warning",{used:next,limit:limits[plan],plan});
      return json({success:true,result,plan,usage:{used:next,limit:limits[plan]}});
    }catch(e){await recordUsage(env,key.firebase_uid,key.id,url.pathname,400);return json({error:e.message},400);}
  }
  if(url.pathname==="/api/v1/usage" && request.method==="GET"){
    await recordUsage(env,key.firebase_uid,key.id,url.pathname,200);
    return json({plan,used:Number(count?.total||0),limit:limits[plan]});
  }
  return json({error:"API route not found."},404);
}
async function retryDeliveries(env) {
  const now=Math.floor(Date.now()/1000);
  const rows=await env.DB.prepare("SELECT d.*,e.url,e.secret,e.status AS endpoint_status FROM webhook_deliveries d JOIN webhook_endpoints e ON e.id=d.endpoint_id JOIN webhook_security s ON s.endpoint_id=e.id AND s.verified_at IS NOT NULL WHERE d.status='pending' AND d.next_attempt_at<=? AND d.attempts<8 AND e.status='active' ORDER BY d.created_at LIMIT 50").bind(now).all();
  for(const d of rows.results||[]){
    const payload=JSON.parse(d.payload_json);
    const result=await sendWebhook(env,{url:d.url,secret:d.secret},d.event_type,payload,d.id);
    const attempts=d.attempts+1,done=!result.error,next=now+Math.min(3600,Math.pow(2,attempts)*30);
    await env.DB.prepare("UPDATE webhook_deliveries SET attempts=?,last_status_code=?,last_error=?,status=?,delivered_at=?,next_attempt_at=? WHERE id=?")
      .bind(attempts,result.status||null,result.error||null,done?"delivered":attempts>=8?"failed":"pending",done?now:null,next,d.id).run();
  }
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url),origin=request.headers.get("Origin")||"";
    if(request.method==="OPTIONS")return allowedOrigin(origin,env)?new Response(null,{status:204,headers:cors(origin)}):json({error:"Origin not allowed."},403);
    if(url.pathname==="/health"&&request.method==="GET")return json({status:"online",service:"Zerash API Platform",securityVersion:2,webhookEncryptionReady:!!env.WEBHOOK_ENCRYPTION_KEY},200,allowedOrigin(origin,env)?origin:"");
    // Server-to-server API calls commonly have no Origin header. Permit those
    // with an API key; browser origins are still restricted by the allowlist.
    if(url.pathname.startsWith("/api/v1/")&&(request.method==="POST"||request.method==="GET")){
      if(origin&&!allowedOrigin(origin,env))return json({error:"Origin not allowed."},403);
      const response=await handleApi(request,env,url);
      if(!origin)return response;
      const h=new Headers(response.headers);h.set("access-control-allow-origin",origin);h.set("vary","Origin");
      return new Response(response.body,{status:response.status,headers:h});
    }
    if(!allowedOrigin(origin,env))return json({error:"Origin not allowed."},403);
    if(url.pathname.startsWith("/dashboard/")){
      try{const uid=await dashboardAuth(request,env);const response=await dashboard(request,env,uid,url);const h=new Headers(response.headers);h.set("access-control-allow-origin",origin);h.set("vary","Origin");return new Response(response.body,{status:response.status,headers:h});}
      catch(e){return json({error:"Sign in with a verified Zerash account to manage developer settings."},401,origin);}
    }
    if(url.pathname.startsWith("/api/v1/")&&(request.method==="POST"||request.method==="GET")){
      const response=await handleApi(request,env,url);const h=new Headers(response.headers);h.set("access-control-allow-origin",origin);h.set("vary","Origin");return new Response(response.body,{status:response.status,headers:h});
    }
    return json({error:"Not found."},404,origin);
  },
  async scheduled(controller,env,ctx){ctx.waitUntil(retryDeliveries(env));}
};
