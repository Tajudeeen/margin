import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/assistant/route.ts';

test('Groq route: opt-in, authentication, request contract, validation and failure paths', async () => {
  const names=['MARGIN_AI_ENABLE_RESTRICTED_TESTING','GROQ_API_KEY','GROQ_MODEL','MARGIN_AI_ACCESS_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','VERCEL','NODE_ENV'];
  const previous=Object.fromEntries(names.map(n=>[n,process.env[n]]));
  const originalFetch=globalThis.fetch;
  let calls=0;
  const access='test-only-access-token-123456789';
  const payload={rows:[{kind:'sale',amount:500000,note:'Cash sale'}],issues:[]};
  const request=(token=access)=>new Request('https://example.test/api/assistant',{
    method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
    body:JSON.stringify({text:'Cash sales 5k'})
  });
  let response=()=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(payload)}}]});
  globalThis.fetch=async (url,options)=>{
    calls++;
    assert.equal(String(url),'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(options.headers.Authorization,'Bearer fake-test-key');
    assert.equal(options.redirect,'error');
    const body=JSON.parse(options.body);
    assert.equal(body.model,process.env.GROQ_MODEL||'openai/gpt-oss-20b');
    assert.equal(body.messages[1].content,'Cash sales 5k');
    assert.equal(body.response_format.type,'json_object');
    assert.equal(body.reasoning_effort,'low');
    assert.equal(body.max_completion_tokens,3500);
    return response();
  };
  try {
    delete process.env.VERCEL;delete process.env.UPSTASH_REDIS_REST_URL;delete process.env.UPSTASH_REDIS_REST_TOKEN;process.env.NODE_ENV='test';
    process.env.MARGIN_AI_ENABLE_RESTRICTED_TESTING='false';
    process.env.GROQ_API_KEY='fake-test-key';
    process.env.MARGIN_AI_ACCESS_TOKEN=access;
    delete process.env.GROQ_MODEL;
    assert.equal((await POST(request())).status,503);
    process.env.MARGIN_AI_ENABLE_RESTRICTED_TESTING='true';
    assert.equal((await POST(request('wrong-token'))).status,401);
    process.env.GROQ_MODEL='unsupported';
    assert.equal((await POST(request())).status,503);
    assert.equal(calls,0);
    delete process.env.GROQ_MODEL;
    let result=await POST(request());assert.equal(result.status,200);assert.deepEqual(await result.json(),payload);
    process.env.GROQ_MODEL='openai/gpt-oss-120b';
    result=await POST(request());assert.equal(result.status,200);
    response=()=>new Response('',{status:429});
    assert.equal((await POST(request())).status,429);
    response=()=>Response.json({choices:[{finish_reason:'length',message:{content:JSON.stringify(payload)}}]});
    assert.equal((await POST(request())).status,502);
    response=()=>Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({rows:[{kind:'sale',amount:-10,note:'Invalid'}],issues:[]})}}]});
    assert.equal((await POST(request())).status,502);
    assert.equal(calls,5);
  } finally {
    globalThis.fetch=originalFetch;
    for(const n of names){if(previous[n]===undefined)delete process.env[n];else process.env[n]=previous[n];}
  }
});

test('hosted Groq fails closed without an atomic quota, and quota failure never calls Groq',async()=>{
 const names=['MARGIN_AI_ENABLE_RESTRICTED_TESTING','GROQ_API_KEY','GROQ_MODEL','MARGIN_AI_ACCESS_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','VERCEL','NODE_ENV'];
 const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));const original=globalThis.fetch;
 const token='test-only-access-token-123456789';let redisCalls=0,groqCalls=0,result=0;
 const req=()=>new Request('https://example.test/api/assistant',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({text:'Cash sales 5k'})});
 try{
  Object.assign(process.env,{VERCEL:'1',MARGIN_AI_ENABLE_RESTRICTED_TESTING:'true',GROQ_API_KEY:'fake-test-key',GROQ_MODEL:'openai/gpt-oss-20b',MARGIN_AI_ACCESS_TOKEN:token});
  delete process.env.UPSTASH_REDIS_REST_URL;delete process.env.UPSTASH_REDIS_REST_TOKEN;
  globalThis.fetch=async(url,options)=>{
   if(String(url)==='https://test-db.upstash.io/'){redisCalls++;const args=JSON.parse(options.body);assert.equal(args[0],'EVAL');assert.equal(args[2],2);assert(!options.body.includes('Cash sales'));return Response.json({result});}
   groqCalls++;return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({rows:[{kind:'sale',amount:500000,note:'Cash sale'}],issues:[]})}}]});
  };
  assert.equal((await POST(req())).status,503);assert.equal(groqCalls,0);assert.equal(redisCalls,0);
  process.env.UPSTASH_REDIS_REST_URL='https://test-db.upstash.io';process.env.UPSTASH_REDIS_REST_TOKEN='fake-redis-token';
  assert.equal((await POST(req())).status,429);assert.equal(groqCalls,0);
  result='bad';assert.equal((await POST(req())).status,503);assert.equal(groqCalls,0);
  result=1;assert.equal((await POST(req())).status,200);assert.equal(groqCalls,1);assert.equal(redisCalls,3);
 }finally{globalThis.fetch=original;for(const n of names){if(old[n]===undefined)delete process.env[n];else process.env[n]=old[n];}}
});
