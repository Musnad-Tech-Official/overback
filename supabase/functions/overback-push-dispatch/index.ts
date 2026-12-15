import {validJob,payload,classifySend,classifyReceipt} from './protocol.mjs';
const url=Deno.env.get('SUPABASE_URL');
const role=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const secret=Deno.env.get('OVERBACK_PUSH_WORKER_SECRET');
const expo=Deno.env.get('OVERBACK_EXPO_PUSH_ACCESS_TOKEN');
const encoder=new TextEncoder();
async function authorized(s:string){
 if(!secret||secret.length<32||!s||s.length>512)return false;
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',encoder.encode(s)),crypto.subtle.digest('SHA-256',encoder.encode(secret))]);
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;
 for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
async function rpc(name:string,input:object){
 const r=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:role!,Authorization:'Bearer '+role,'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('database request failed');return r.json();
}
async function send(path:string,body:object){
 const r=await fetch('https://exp.host/--/api/v2/push/'+path,{method:'POST',headers:{Authorization:'Bearer '+expo,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 return {ok:r.ok,body:await r.json().catch(()=>null)};
}
const reply=(status:number,body:object)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return reply(405,{error:'method_not_allowed'});
 if(!url||!role||!secret||!expo)return reply(503,{error:'worker_not_configured'});
 if(!await authorized(req.headers.get('x-overback-worker-secret')??''))return reply(401,{error:'unauthorized'});
 // No request body, token, event or destination can be supplied by the caller.
 let jobs:unknown;
 try{jobs=await rpc('overback_claim_push_batch',{p_limit:8})}catch{return reply(503,{error:'claim_failed'})}
 if(!Array.isArray(jobs)||jobs.length>8||!jobs.every(validJob))return reply(502,{error:'invalid_claim'});
 const results=await Promise.all(jobs.map(async j=>{
  let result:{outcome:string;receipt:string|null};
  try{
   if(j.mode==='send'){const r=await send('send',payload(j));result=classifySend(r.ok,r.body);}
   else{const r=await send('getReceipts',{ids:[j.receipt_id]});result=classifyReceipt(r.ok,r.body,j.receipt_id);}
  }catch{result={outcome:j.mode==='send'?'uncertain':'retry',receipt:null}}
  try{return await rpc('overback_finish_push_attempt',{p_id:j.id,p_lease:j.lease,p_outcome:result.outcome,p_receipt:result.receipt})===true}catch{return false}
 }));
 // Aggregate only. Never log or echo tokens, messages, JWTs, receipt IDs or remote response bodies.
 return reply(results.every(Boolean)?200:503,{claimed:jobs.length,recorded:results.filter(Boolean).length});
});
