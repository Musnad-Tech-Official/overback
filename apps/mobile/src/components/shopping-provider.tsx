import {createContext,useContext,useEffect,useRef,type ReactNode} from 'react';
import {create} from 'zustand';
import {sessionStorage} from '../lib/session-storage';
import {AppState,Platform} from 'react-native';
import {shoppingCartSchema,shoppingFavoritesSchema} from '@overback/validation';
import {useAuthStore,deviceStorage} from '../state/app-state';
import {useAccountShopping} from '../lib/use-account-shopping';
import type {ShoppingOutbox} from '../lib/shopping-outbox';
import {cleanCart} from '../lib/cart';
import {mergeGuestShopping,type ShoppingData} from '../lib/shopping-reconcile';
import {changeQuantity,MAX_LINES,MAX_QUANTITY,mergeAvailableOrderLines,type CartLine} from '../lib/cart';
const empty:ShoppingData={cart:[],favorites:[]};
type Guest=ShoppingData&{hydrated:boolean;legacyRecovered:boolean;legacyAvailable:boolean;storageError:boolean};
const guestKey='overback.guest-shopping.v2';
const useGuest=create<Guest>(()=>({...empty,hydrated:false,legacyRecovered:false,legacyAvailable:false,storageError:false}));
let hydration:Promise<void>|undefined,guestLock=false;
function legacyValue(raw:string|null):unknown{if(!raw)return null;try{return JSON.parse(raw)?.state??null}catch{return null}}
async function legacyData():Promise<ShoppingData>{
 const [cart,catalog]=await Promise.all([deviceStorage.getItem('overback.cart.v1'),deviceStorage.getItem('overback.catalog.v1')]);
 const c=legacyValue(cart) as {lines?:unknown}|null,f=legacyValue(catalog) as {favorites?:unknown}|null;
 const favorites=Array.isArray(f?.favorites)?[...new Set(f.favorites.filter((v:unknown)=>typeof v==='string'&&shoppingFavoritesSchema.safeParse([v]).success).map((v:string)=>v.toLowerCase()))].slice(0,100):[];
 return {cart:cleanCart(c?.lines),favorites};
}
function hydrateGuest(){
 return hydration??=(async()=>{try{
  const raw=await sessionStorage.getItem(guestKey),stored=raw?JSON.parse(raw).state:null;
  const cart=shoppingCartSchema.parse(stored?.cart??[]),favorites=shoppingFavoritesSchema.parse(stored?.favorites??[]);
  const legacyRecovered=stored?.legacyRecovered===true;
  const legacyAvailable=!legacyRecovered&&hasData(await legacyData());
  useGuest.setState({cart,favorites,legacyRecovered,legacyAvailable,hydrated:true,storageError:false});
 }catch{useGuest.setState({storageError:true,hydrated:false});hydration=undefined}})();
}
async function writeGuest(data:ShoppingData,legacyRecovered=useGuest.getState().legacyRecovered){
 const next=validate(data);
 await sessionStorage.setItem(guestKey,JSON.stringify({state:{...next,legacyRecovered},version:0}));
 useGuest.setState({...next,legacyRecovered,legacyAvailable:legacyRecovered?false:useGuest.getState().legacyAvailable,hydrated:true,storageError:false});
}
async function withGuestLock<T>(fn:()=>Promise<T>){if(guestLock)throw Error('guest busy');guestLock=true;try{return await fn()}finally{guestLock=false}}
type OfferRef={variant_id:string;in_stock:boolean;max_quantity:number};
type Status='loading'|'ready'|'saving'|'pending'|'conflict'|'error';
export type CartMoveReceipt={row:CartLine;addedFavorite:boolean;expectedFavorites:string[]};
type ShoppingController={
 data:ShoppingData;status:Status;canWrite:boolean;account:boolean;guest:ShoppingData;guestReady:boolean;
 setQuantity:(id:string,n:number)=>Promise<void>;addQuantity:(id:string,n:number)=>Promise<void>;
 setCheckedQuantity:(id:string,expected:number,n:number,limit:number)=>Promise<void>;
 replaceCartOption:(from:CartLine,to:string,limit:number)=>Promise<void>;
 removeCartLines:(rows:CartLine[])=>Promise<void>;
 moveCartToFavorite:(row:CartLine)=>Promise<CartMoveReceipt>;undoCartMove:(receipt:CartMoveReceipt)=>Promise<void>;
 addSavedOptions:(items:{id:string;limit:number}[])=>Promise<{added:number;skipped:number}>;
 removeFavorites:(ids:string[])=>Promise<void>;restoreFavorites:(ids:string[])=>Promise<void>;
 clearCart:()=>Promise<void>;restoreMissing:(rows:CartLine[])=>Promise<void>;
 addAvailableOrder:(rows:CartLine[],offers:readonly OfferRef[])=>Promise<{added:number;skipped:number}>;
 toggleFavorite:(id:string)=>Promise<void>;clearFavorites:()=>Promise<void>;
 removePurchased:(rows:readonly {variant_id:string;quantity:number}[])=>Promise<void>;
 importGuest:()=>Promise<{remaining:ShoppingData}>;discardGuest:()=>Promise<void>;legacyAvailable:boolean;recoverLegacy:()=>Promise<void>;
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
  setCheckedQuantity:(id:string,expected:number,n:number,limit:number)=>update(data=>{
   const before=data.cart.find(r=>r.variantId===id)?.quantity;
   if(before!==expected||!Number.isInteger(n)||n<1||n>MAX_QUANTITY||(n>expected&&n>limit))throw Error('quantity changed or stock limit');
   return {...data,cart:changeQuantity(data.cart,id,n)};
  }),
  replaceCartOption:(from:CartLine,to:string,limit:number)=>update(data=>{
   if(!data.cart.some(r=>r.variantId===from.variantId&&r.quantity===from.quantity)||to===from.variantId)throw Error('cart changed');
   const n=(data.cart.find(r=>r.variantId===to)?.quantity??0)+from.quantity;
   if(n>MAX_QUANTITY||n>limit)throw Error('stock limit');
   return {...data,cart:changeQuantity(changeQuantity(data.cart,from.variantId,0),to,n)};
  }),
  removeCartLines:(rows:CartLine[])=>update(data=>{
   if(rows.some(row=>!data.cart.some(r=>r.variantId===row.variantId&&r.quantity===row.quantity)))throw Error('cart changed');
   return {...data,cart:data.cart.filter(r=>!rows.some(row=>row.variantId===r.variantId))};
  }),
  moveCartToFavorite:(row:CartLine)=>change(data=>{
   if(!data.cart.some(r=>r.variantId===row.variantId&&r.quantity===row.quantity))throw Error('cart changed');
   const addedFavorite=!data.favorites.includes(row.variantId);
   if(addedFavorite&&data.favorites.length>=100)throw Error('favorites limit');
   const favorites=addedFavorite?[row.variantId,...data.favorites]:data.favorites;
   return {data:{...data,cart:data.cart.filter(r=>r.variantId!==row.variantId),favorites},result:{row:{...row},addedFavorite,expectedFavorites:[...favorites]}};
  }),
  undoCartMove:(receipt:CartMoveReceipt)=>update(data=>{
   const {row,addedFavorite,expectedFavorites}=receipt;
   if(data.cart.some(r=>r.variantId===row.variantId)||data.cart.length>=MAX_LINES||JSON.stringify(data.favorites)!==JSON.stringify(expectedFavorites))throw Error('shopping changed since move');
   return {...data,cart:[...data.cart,row],favorites:addedFavorite?data.favorites.filter(id=>id!==row.variantId):data.favorites};
  }),
  addSavedOptions:(items:{id:string;limit:number}[])=>change(data=>{
   let cart=data.cart,added=0,skipped=0;
   for(const {id,limit} of new Map(items.map(item=>[item.id,item])).values()){
    const before=cart.find(r=>r.variantId===id)?.quantity??0;
    if(!data.favorites.includes(id)||!Number.isFinite(limit)||before+1>Math.min(limit,MAX_QUANTITY)||(!before&&cart.length>=MAX_LINES)){skipped++;continue}
    cart=changeQuantity(cart,id,before+1);added++;
   }
   return {data:{...data,cart},result:{added,skipped}};
  }),
  removeFavorites:(ids:string[])=>update(data=>({...data,favorites:data.favorites.filter(id=>!ids.includes(id))})),
  restoreFavorites:(ids:string[])=>update(data=>{const favorites=[...new Set([...ids,...data.favorites])];if(favorites.length>100)throw Error('favorites limit');return {...data,favorites}}),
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
// Single stable provider: changing accounts changes query keys, not the
// navigation tree. Every command validates the current identity at execution.
export function ShoppingProvider({children}:{children:ReactNode}){
 const userId=useAuthStore(s=>s.session?.user.id)??'',authReady=useAuthStore(s=>s.ready);
 const guest=useGuest(),localLock=useRef(false);
 const acknowledgeGuest=async(pending:ShoppingOutbox)=>{
  if(!pending.guestImport)return;
  await withGuestLock(async()=>{
   if(useAuthStore.getState().session?.user.id!==pending.userId)throw Error('session changed');
   const current=useGuest.getState();if(!current.hydrated)throw Error('guest not ready');
   const {snapshot,remaining}=pending.guestImport!;
   if(JSON.stringify({cart:current.cart,favorites:current.favorites})===JSON.stringify(snapshot))await writeGuest(remaining);
  });
 };
 const controller=useAccountShopping(userId,acknowledgeGuest);
 useEffect(()=>{void hydrateGuest().catch(()=>{})},[]);
 const guestChange=async<T,>(fn:(data:ShoppingData)=>{data:ShoppingData;result:T})=>withGuestLock(async()=>{const auth=useAuthStore.getState(),latest=useGuest.getState();if(!auth.ready||auth.session||!latest.hydrated)throw Error('guest not ready');const next=fn({cart:latest.cart,favorites:latest.favorites});await writeGuest(next.data);return next.result;});
 const recoverLegacy=async()=>withGuestLock(async()=>{const auth=useAuthStore.getState(),current=useGuest.getState();if(!auth.ready||auth.session||!current.hydrated||current.legacyRecovered)throw Error('legacy not available');const old=await legacyData(),merged=mergeGuestShopping(current,old);if(hasData(merged.remaining))throw Error('legacy overflow');if(useAuthStore.getState().session)throw Error('session changed');await writeGuest(merged.data,true);});
 const unavailable=async()=>{throw Error('account required')};
 const guestValue:ShoppingController={data:authReady&&guest.hydrated?{cart:guest.cart,favorites:guest.favorites}:empty,status:guest.storageError?'error':authReady&&guest.hydrated?'ready':'loading',canWrite:authReady&&guest.hydrated,account:false,guest:empty,guestReady:false,...makeActions(guestChange),importGuest:unavailable,discardGuest:unavailable,legacyAvailable:guest.legacyAvailable,recoverLegacy,retry:async()=>{await hydrateGuest()},discardPending:unavailable,refresh:async()=>{await hydrateGuest()}};
 const own=()=>{if(!userId||useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');};
 const state=controller.server.data;
 const status:Status=controller.mutation.isPending?'saving':controller.pending?(controller.reconciliation?'conflict':'pending'):controller.server.isError||controller.outbox.isError||controller.server.fetchStatus==='paused'||controller.outbox.fetchStatus==='paused'?'error':!controller.server.isSuccess||!controller.outbox.isSuccess?'loading':'ready';
 const change=async<T,>(fn:(data:ShoppingData)=>{data:ShoppingData;result:T})=>{
  own();if(localLock.current||status!=='ready'||!state)throw Error('shopping not ready');localLock.current=true;
  try{const next=fn({cart:state.cart,favorites:state.favorites});const data=validate(next.data);const result=await controller.commit(data,state.revision);own();if(result.status!=='applied')throw Error('shopping conflict');return next.result;}finally{localLock.current=false;}
 };
 const importGuest=async()=>{
  own();const current=useGuest.getState();if(!current.hydrated||guestLock||localLock.current||status!=='ready'||!state)throw Error('shopping not ready');
  const snapshot={cart:current.cart,favorites:current.favorites};if(!hasData(snapshot))return {remaining:empty};
  const merged=mergeGuestShopping(state,snapshot);localLock.current=true;
  try{const result=await controller.commit(merged.data,state.revision,{snapshot,remaining:merged.remaining});own();if(result.status!=='applied')throw Error('shopping conflict');return {remaining:merged.remaining};}finally{localLock.current=false}
 };
 const discardGuest=async()=>{own();if(localLock.current||status!=='ready')throw Error('shopping busy');await withGuestLock(async()=>{own();await writeGuest(empty)});};
 // Only retry the same durable operation on a connectivity/foreground event.
 // Never silently rebase or send a new write after a conflict.
 const retryRef=useRef<()=>void>(()=>{});
 retryRef.current=()=>{if(!userId)return;if(status==='pending'&&!localLock.current)void controller.retry().catch(()=>{});else if(status==='error')void Promise.all([controller.server.refetch(),controller.outbox.refetch()]);};
 useEffect(()=>{if(Platform.OS==='web'){if(typeof window==='undefined')return;const online=()=>retryRef.current();window.addEventListener('online',online);return()=>window.removeEventListener('online',online);}const sub=AppState.addEventListener('change',s=>{if(s==='active')retryRef.current()});return()=>sub.remove()},[]);
 const value:ShoppingController={data:state?{cart:state.cart,favorites:state.favorites}:empty,status,canWrite:status==='ready',account:true,guest:{cart:guest.cart,favorites:guest.favorites},guestReady:guest.hydrated,...makeActions(change),importGuest,discardGuest,legacyAvailable:false,recoverLegacy:unavailable,retry:async()=>{own();if(controller.pending){const result=await controller.retry();if(result.status!=='applied')throw Error('shopping conflict');}else{await Promise.all([controller.server.refetch(),controller.outbox.refetch()]);}},discardPending:async()=>{own();await controller.discardPending()},refresh:async()=>{own();await controller.server.refetch()}};
 return <Context.Provider value={userId?value:guestValue}>{children}</Context.Provider>;
}
