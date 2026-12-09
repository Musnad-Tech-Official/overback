import {useEffect} from 'react';
import {Image,Platform} from 'react-native';
// Native image cache is managed by the platform; web uses its HTTP cache.
// Keep only a bounded in-memory set of successful prefetches, never persist image URLs.
const prefetched=new Set<string>(),pending=new Set<string>();
function valid(value:string){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash}catch{return false}}
export function useCatalogImagePrefetch(urls:(string|null|undefined)[],enabled:boolean){
 const identity=JSON.stringify([...new Set(urls.filter((u):u is string=>!!u&&valid(u)))].slice(0,8));
 useEffect(()=>{
  if(!enabled||Platform.OS==='web')return;
  let stopped=false;
  const work=JSON.parse(identity) as string[];
  void (async()=>{for(const url of work){
   if(stopped)return;
   if(prefetched.has(url)||pending.has(url))continue;
   pending.add(url);
   try{if(await Image.prefetch(url)){prefetched.add(url);if(prefetched.size>64){const oldest=prefetched.values().next().value;if(oldest)prefetched.delete(oldest)}}}
   catch{/* Ordinary image rendering retains its own fallback and retry path. */}
   finally{pending.delete(url)}
  }})();
  return()=>{stopped=true};
 },[identity,enabled]);
}
