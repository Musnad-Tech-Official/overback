import {create} from 'zustand';
import {persist,createJSONStorage} from 'zustand/middleware';
import {deviceStorage,useAuthStore} from './app-state';
type Viewed={productId:string;variantId:string};
type State={actor:string|null;items:Viewed[];hydrated:boolean;remember:(actor:string,item:Viewed)=>void;clear:(actor:string)=>void};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const currentActor=()=>{const s=useAuthStore.getState();return s.ready?s.session?.user.id??'guest':null};
function clean(value:unknown):Viewed[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>(),items:Viewed[]=[];
 for(const row of value){if(!row||!uuid(row.productId)||!uuid(row.variantId)||seen.has(row.productId))continue;seen.add(row.productId);items.push({productId:row.productId,variantId:row.variantId});if(items.length===12)break}
 return items;
}
let writes=Promise.resolve();
const orderedStorage={...deviceStorage,setItem:(key:string,value:string)=>writes=writes.catch(()=>{}).then(()=>deviceStorage.setItem(key,value)).then(()=>{})};
export const useRecentlyViewed=create<State>()(persist(set=>({actor:null,items:[],hydrated:false,
 remember:(actor,item)=>{void hydrateRecentlyViewed().then(()=>{if(currentActor()!==actor)return;set(s=>({actor,items:clean([item,...(s.actor===actor?s.items:[])])}))})},
 clear:actor=>{void hydrateRecentlyViewed().then(()=>{if(currentActor()===actor)set(s=>s.actor===actor?{items:[]}:s)})}
}),{name:'overback.recently-viewed.v1',storage:createJSONStorage(()=>orderedStorage),skipHydration:true,partialize:s=>({actor:s.actor,items:s.items}),merge:(stored,current)=>{
 const p=typeof stored==='object'&&stored!==null?stored as Partial<State>:{};
 const actor=p.actor==='guest'||uuid(p.actor)?p.actor:null;
 return {...current,actor,items:actor?clean(p.items):[]};
}}));
let hydration:Promise<void>|undefined;
export function hydrateRecentlyViewed(){return hydration??=Promise.resolve(useRecentlyViewed.persist.rehydrate()).catch(()=>{}).then(()=>{useRecentlyViewed.setState({hydrated:true})})}
