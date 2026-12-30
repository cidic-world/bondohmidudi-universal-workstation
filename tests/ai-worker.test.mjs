import test from "node:test";
import assert from "node:assert/strict";
import worker from "../ai-worker/src/index.js";

const origin="https://zerashcalculator.store";
const env={ALLOWED_ORIGINS:origin,GEMINI_API_KEY:"test-key"};

test("worker routes workstation statistics through a verified engine", async()=>{
  const req=new Request("https://worker.example/api/ask",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({prompt:"statistics 1,2,2,3"})});
  const res=await worker.fetch(req,env);
  const data=await res.json();
  assert.equal(res.status,200);
  assert.equal(data.calculationVerified,true);
  assert.equal(data.engine,"ZerashMathCore.statistics");
  assert.match(data.answer,/mean: 2/);
});

test("worker rejects invalid workstation inputs without calling the language model", async()=>{
  const req=new Request("https://worker.example/api/ask",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({prompt:"loan payment P=1000, monthly rate=-1, payments=12"})});
  const res=await worker.fetch(req,env);
  const data=await res.json();
  assert.equal(res.status,422);
  assert.equal(data.calculationVerified,false);
});

test("follow-up requests pass bounded prior turns to Gemini", async(t)=>{
  const original=globalThis.fetch;
  let providerBody;
  globalThis.fetch=async(_url,options)=>{
    providerBody=JSON.parse(options.body);
    return new Response(JSON.stringify({candidates:[{content:{parts:[{text:"Because the previous result used the population formula."}]}}]}),{status:200,headers:{"content-type":"application/json"}});
  };
  t.after(()=>{globalThis.fetch=original;});
  const history=[
    {role:"user",content:"statistics 1,2,2,3"},
    {role:"assistant",content:"mean: 2"}
  ];
  const req=new Request("https://worker.example/api/ask",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({prompt:"Why is the mean 2?",history})});
  const res=await worker.fetch(req,env);
  const data=await res.json();
  assert.equal(res.status,200);
  assert.equal(providerBody.contents[0].role,"user");
  assert.equal(providerBody.contents[1].role,"model");
  assert.equal(providerBody.contents[2].parts[0].text,"Why is the mean 2?");
  assert.match(data.answer,/population formula/);
});

test("current-information requests require actual grounded source references", async(t)=>{
  const original=globalThis.fetch;
  let called=false;
  globalThis.fetch=async(_url,options)=>{
    called=true;
    const body=JSON.parse(options.body);
    assert.ok(body.tools?.some(x=>x.google_search));
    return new Response(JSON.stringify({candidates:[{
      content:{parts:[{text:"A current sourced answer."}]},
      groundingMetadata:{groundingChunks:[{web:{title:"Official reference",uri:"https://example.com/official"}}],webSearchQueries:["latest policy"]}
    }]}),{status:200,headers:{"content-type":"application/json"}});
  };
  t.after(()=>{globalThis.fetch=original;});
  const makeRequest=()=>new Request("https://worker.example/api/ask",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({prompt:"What is the latest policy today?"})});
  const disabled=await worker.fetch(makeRequest(),env);
  assert.equal(disabled.status,503);
  assert.equal(called,false);
  const enabled=await worker.fetch(makeRequest(),{...env,ENABLE_GOOGLE_SEARCH:"true"});
  const data=await enabled.json();
  assert.equal(enabled.status,200);
  assert.equal(data.grounded,true);
  assert.equal(data.sources[0].url,"https://example.com/official");
  assert.equal(called,true);
});

test("current-information answers without returned grounding citations are rejected", async(t)=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({candidates:[{content:{parts:[{text:"Uncited current answer"}]}}]}),{status:200,headers:{"content-type":"application/json"}});
  t.after(()=>{globalThis.fetch=original;});
  const req=new Request("https://worker.example/api/ask",{method:"POST",headers:{Origin:origin,"content-type":"application/json"},body:JSON.stringify({prompt:"What is the latest policy today?"})});
  const res=await worker.fetch(req,{...env,ENABLE_GOOGLE_SEARCH:"true"});
  assert.equal(res.status,502);
  assert.match((await res.json()).error,/verifiable source references/);
});
