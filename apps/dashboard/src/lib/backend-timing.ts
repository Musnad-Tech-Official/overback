// Optional diagnostics: never record paths, search parameters, tokens, headers or bodies.
export function timedBackendFetch(fetcher:typeof fetch,emit:(entry:{kind:string;method:string;status:number|null;ms:number})=>void):typeof fetch{
 return async(input,init)=>{
  const started=performance.now();
  let kind='other',method='OTHER',status:number|null=null;
  try{
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
   kind=url.pathname.startsWith('/auth/v1/')?'auth':url.pathname.startsWith('/rest/v1/rpc/')?'rpc':url.pathname.startsWith('/rest/v1/')?'data':url.pathname.startsWith('/storage/v1/')?'storage':'other';
   const verb=(init?.method??(input instanceof Request?input.method:'GET')).toUpperCase();
   method=['GET','HEAD','POST','PATCH','PUT','DELETE','OPTIONS'].includes(verb)?verb:'OTHER';
  }catch{}
  try{const response=await fetcher(input,init);status=response.status;return response;}
  finally{try{emit({kind,method,status,ms:Math.round(performance.now()-started)})}catch{/* diagnostics must not break a request */}}
 };
}
