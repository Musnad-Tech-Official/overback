import {create} from 'zustand';
import {persist,createJSONStorage} from 'zustand/middleware';
import {deviceStorage} from './app-state';
import {changeQuantity,cleanCart,mergeAvailableOrderLines,type CartLine} from '../lib/cart';
type State={lines:CartLine[];hydrated:boolean;add:(id:string)=>void;setQuantity:(id:string,quantity:number)=>void;clear:()=>void;restoreMissing:(lines:CartLine[])=>void;addAvailableOrder:(rows:CartLine[],offers:readonly {variant_id:string;in_stock:boolean;max_quantity:number}[])=>{added:number;skipped:number};markHydrated:()=>void};
export const useCartState=create<State>()(persist(set=>({lines:[],hydrated:false,
 add:id=>set(s=>s.hydrated?{lines:changeQuantity(s.lines,id,(s.lines.find(l=>l.variantId===id)?.quantity??0)+1)}:s),
 setQuantity:(id,quantity)=>set(s=>s.hydrated?{lines:changeQuantity(s.lines,id,quantity)}:s),
 clear:()=>set(s=>s.hydrated?{lines:[]}:s),
 restoreMissing:rows=>set(s=>s.hydrated?{lines:cleanCart([...s.lines,...rows.filter(r=>!s.lines.some(l=>l.variantId===r.variantId))])}:s),
 addAvailableOrder:(rows,offers)=>{let result={added:0,skipped:rows.length};set(s=>{if(!s.hydrated)return s;const merged=mergeAvailableOrderLines(s.lines,rows,offers);result={added:merged.added,skipped:merged.skipped};return {lines:merged.lines}});return result},
 markHydrated:()=>set({hydrated:true})
}),{name:'overback.cart.v1',storage:createJSONStorage(()=>deviceStorage),skipHydration:true,partialize:s=>({lines:s.lines}),merge:(stored,current)=>({...current,lines:cleanCart(typeof stored==='object'&&stored!==null&&'lines' in stored?stored.lines:[])})}));
let hydration:Promise<void>|undefined;
export function hydrateCart(){return hydration??=Promise.resolve(useCartState.persist.rehydrate()).catch(()=>{}).then(()=>useCartState.getState().markHydrated());}
