import {createContext,useContext,useEffect,useRef,type ReactNode} from 'react';
import {create} from 'zustand';
import {persist,createJSONStorage} from 'zustand/middleware';
import {shoppingCartSchema,shoppingFavoritesSchema} from '@overback/validation';
import {useAuthStore,deviceStorage} from '../state/app-state';
import {useAccountShopping} from '../lib/use-account-shopping';
import {mergeGuestShopping,type ShoppingData} from '../lib/shopping-reconcile';
import {changeQuantity,MAX_LINES,MAX_QUANTITY,mergeAvailableOrderLines,type CartLine} from '../lib/cart';
const empty:ShoppingData={cart:[],favorites:[]};
type Guest=ShoppingData&{hydrated:boolean;replace:(data:ShoppingData)=>void;markHydrated:()=>void};
// Deliberately use a new key: the old device-wide cart/favorites may include
// purchases from a previously signed-in customer. Never import those implicitly.
const useGuest=create<Guest>()(persist(set=>({...empty,hydrated:false,replace:data=>set(data),markHydrated:()=>set({hydrated:true})}),{
 name:'overback.guest-shopping.v2',storage:createJSONStorage(()=>deviceStorage),skipHydration:true,
 partialize:s=>({cart:s.cart,favorites:s.favorites}),
 merge:(stored,current)=>{const data=stored as Partial<ShoppingData>|null;const cart=shoppingCartSchema.safeParse(data?.cart),favorites=shoppingFavoritesSchema.safeParse(data?.favorites);return {...current,cart:cart.success?cart.data:[],favorites:favorites.success?favorites.data:[]}}
}));
let hydration:Promise<void>|undefined;
function hydrateGuest(){return hydration??=Promise.resolve(useGuest.persist.rehydrate()).finally(()=>useGuest.getState().markHydrated());}
type OfferRef={variant_id:string;in_stock:boolean};
type Status='loading'|'ready'|'saving'|'pending'|'conflict'|'error';
type ShoppingController={
 data:ShoppingData;status:Status;canWrite:boolean;account:boolean;guest:ShoppingData;guestReady:boolean;
 setQuantity:(id:string,n:number)=>Promise<void>;addQuantity:(id:string,n:number)=>Promise<void>;
 clearCart:()=>Promise<void>;restoreMissing:(rows:CartLine[])=>Promise<void>;
 addAvailableOrder:(rows:CartLine[],offers:readonly OfferRef[])=>Promise<{added:number;skipped:number}>;
 toggleFavorite:(id:string)=>Promise<void>;clearFavorites:()=>Promise<void>;
 removePurchased:(rows:readonly {variant_id:string;quantity:number}[])=>Promise<void>;
 importGuest:()=>Promise<{remaining:ShoppingData}>;discardGuest:()=>void;
 retry:()=>Promise<void>;discardPending:()=>Promise<void>;refresh:()=>Promise<void>;
};
const Context=createContext<ShoppingController|null>(null);
export function useShopping(){const controller=useContext(Context);if(!controller)throw Error('ShoppingProvider required');return controller;}
const hasData=(data:ShoppingData)=>data.cart.length>0||data.favorites.length>0;
function validate(data:ShoppingData):ShoppingData{return {cart:shoppingCartSchema.parse(data.cart),favorites:shoppingFavoritesSchema.parse(data.favorites)};}
function makeActions(change:<T>(fn:(data:ShoppingData)=>{data:ShoppingData;result:T})=>Promise<T>){
 const update=(fn:(data:ShoppingData)=>ShoppingData)=>change(data=>({data:fn(data),result:undefined}));
 return {
  setQuantity:(id:string,n:number)=>update(data=>({...data,cart:changeQuantity(data.cart,id,n)})),
  addQuantity:(id:string,n:number)=>update(data=>{const before=data.cart.find(r=>r.variantId===id)?.quantity??0;if(!Number.isInteger(n)||n<1||before+n>MAX_QUANTITY||(!before&&data.cart.length>=MAX_LINES))throw Error('cart limit');return {...data,cart:changeQuantity(data.cart,id,before+n)}}),
  clearCart:()=>update(data=>({...data,cart:[]})),
  restoreMissing:(rows:CartLine[])=>update(data=>{const missing=rows.filter(row=>!data.cart.some(r=>r.variantId===row.variantId));if(data.cart.length+missing.length>MAX_LINES)throw Error('cart limit');return {...data,cart:[...data.cart,...missing]}}),
  addAvailableOrder:(rows:CartLine[],offers:readonly OfferRef[])=>change(data=>{const result=mergeAvailableOrderLines(data.cart,rows,offers);return {data:{...data,cart:result.lines},result:{added:result.added,skipped:result.skipped}}}),
  toggleFavorite:(id:string)=>update(data=>{const exists=data.favorites.includes(id);if(!exists&&data.favorites.length>=100)throw Error('favorites limit');return {...data,favorites:exists?data.favorites.filter(v=>v!==id):[id,...data.favorites]}}),
  clearFavorites:()=>update(data=>({...data,favorites:[]})),
  // One CAS write for all purchased rows. A concurrently changed quantity is
  // retained; successful order creation is never retried because cleanup failed.
  removePurchased:(rows:readonly {variant_id:string;quantity:number}[])=>update(data=>({...data,cart:data.cart.filter(row=>!rows.some(r=>r.variant_id===row.variantId&&r.quantity===row.quantity))}))
 };
}
function GuestBoundary({children}:{children:ReactNode}){
 const guest=useGuest(),ready=useAuthStore(s=>s.ready);
 const change=async<T,>(fn:(data:ShoppingData)=>{data:ShoppingData;result:T})=>{const auth=useAuthStore.getState(),latest=useGuest.getState();if(!auth.ready||auth.session||!latest.hydrated)throw Error('guest not ready');const next=fn({cart:latest.cart,favorites:latest.favorites});latest.replace(validate(next.data));return next.result;};
 const unavailable=async()=>{throw Error('account required')};
 const value:ShoppingController={data:ready&&guest.hydrated?{cart:guest.cart,favorites:guest.favorites}:empty,status:ready&&guest.hydrated?'ready':'loading',canWrite:ready&&guest.hydrated,account:false,guest:empty,guestReady:false,...makeActions(change),importGuest:unavailable,discardGuest:()=>{},retry:unavailable,discardPending:unavailable,refresh:async()=>{await hydrateGuest()}};
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
function AccountBoundary({userId,children}:{userId:string;children:ReactNode}){
 const controller=useAccountShopping(userId),guest=useGuest(),localLock=useRef(false);
 const own=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');};
 const state=controller.server.data;
 const status:Status=controller.mutation.isPending?'saving':controller.pending?(controller.reconciliation?'conflict':'pending'):controller.server.isError||controller.outbox.isError?'error':!controller.server.isSuccess||!controller.outbox.isSuccess?'loading':'ready';
 const change=async<T,>(fn:(data:ShoppingData)=>{data:ShoppingData;result:T})=>{
  own();if(localLock.current||status!=='ready'||!state)throw Error('shopping not ready');localLock.current=true;
  try{const next=fn({cart:state.cart,favorites:state.favorites});const data=validate(next.data);const result=await controller.commit(data,state.revision);own();if(result.status!=='applied')throw Error('shopping conflict');return next.result;}finally{localLock.current=false;}
 };
 const importGuest=async()=>{
  own();const snapshot=useGuest.getState();if(!snapshot.hydrated)throw Error('guest not ready');if(!hasData(snapshot))return {remaining:empty};
  const remaining=await change(data=>{const merged=mergeGuestShopping(data,snapshot);return {data:merged.data,result:merged.remaining}});
  own();const current=useGuest.getState();
  // Clear only the exact guest snapshot that was explicitly imported. Never
  // clear on conflict/unknown response or after switching account.
  if(current.cart===snapshot.cart&&current.favorites===snapshot.favorites)current.replace(remaining);
  return {remaining};
 };
 const discardGuest=()=>{own();if(localLock.current||status!=='ready')throw Error('shopping busy');useGuest.getState().replace(empty);};
 const value:ShoppingController={data:state?{cart:state.cart,favorites:state.favorites}:empty,status,canWrite:status==='ready',account:true,guest:{cart:guest.cart,favorites:guest.favorites},guestReady:guest.hydrated,...makeActions(change),importGuest,discardGuest,retry:async()=>{own();if(controller.pending){const result=await controller.retry();if(result.status!=='applied')throw Error('shopping conflict');}else{await Promise.all([controller.server.refetch(),controller.outbox.refetch()]);}},discardPending:async()=>{own();await controller.discardPending()},refresh:async()=>{own();await controller.server.refetch()}};
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
// Mount once inside QueryProvider. The account boundary is keyed by identity,
// so stale consumers and mutations cannot reuse another customer's state.
// Integrate every shopping consumer before enabling this boundary in RootLayout.
export function ShoppingProvider({children}:{children:ReactNode}){
 const userId=useAuthStore(s=>s.session?.user.id);
 useEffect(()=>{void hydrateGuest().catch(()=>{})},[]);
 return userId?<AccountBoundary key={userId} userId={userId}>{children}</AccountBoundary>:<GuestBoundary>{children}</GuestBoundary>;
}
