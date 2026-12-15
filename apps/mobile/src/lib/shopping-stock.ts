import type {SupabaseClient} from '@supabase/supabase-js';
import {loadCartOffers,loadVariantPresentation} from '@overback/api';
import type {Offer,Currency} from '@overback/types';
import {useAuthStore} from '../state/app-state';
import {useCatalogState} from '../state/catalog-state';
import {MAX_QUANTITY} from './cart';
export const quantityContractEnabled=process.env.EXPO_PUBLIC_OVERBACK_VARIANT_PRESENTATION_ENABLED==='true';
export function shoppingContext(region:string,currency:Currency){
 const actor=useAuthStore.getState().session?.user.id??null;
 return ()=>{const state=useCatalogState.getState();return (useAuthStore.getState().session?.user.id??null)===actor&&state.regionId===region&&state.currency===currency};
}
/** A cart edit is not a reservation. The checkout server still validates inventory. */
export async function loadQuantityLimits(client:SupabaseClient,offers:Offer[],region:string,currency:Currency,signal:AbortSignal,checkQuantity=quantityContractEnabled){
 const limits:Record<string,number>={};
 if(!checkQuantity){for(const o of offers)limits[o.variant_id]=o.in_stock===true?MAX_QUANTITY:0;return limits}
 const ids=[...new Set(offers.map(o=>o.product_id))];
 // Bound concurrent requests; abort together when the TanStack observer changes.
 for(let i=0;i<ids.length;i+=5){
  const rows=await Promise.all(ids.slice(i,i+5).map(id=>loadVariantPresentation(client,id,region,currency,signal)));
  for(const row of rows.flat())limits[row.id]=Math.min(MAX_QUANTITY,row.max_quantity);
 }
 return limits;
}
export async function verifySavedOptions(client:SupabaseClient,region:string,currency:Currency,ids:string[],signal:AbortSignal){
 const offers=await loadCartOffers(client,region,currency,ids,signal);
 const limits=await loadQuantityLimits(client,offers,region,currency,signal);
 return {offers,limits};
}
