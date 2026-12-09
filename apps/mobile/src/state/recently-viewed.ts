import {create} from 'zustand';
type Viewed={productId:string;variantId:string};
type State={actor:string|null;items:Viewed[];remember:(actor:string,item:Viewed)=>void;clear:(actor:string)=>void};
export const useRecentlyViewed=create<State>(set=>({actor:null,items:[],
 remember:(actor,item)=>set(s=>({actor,items:[item,...(s.actor===actor?s.items:[]).filter(x=>x.productId!==item.productId)].slice(0,12)})),
 clear:actor=>set(s=>s.actor===actor?{items:[]}:s)
}));
