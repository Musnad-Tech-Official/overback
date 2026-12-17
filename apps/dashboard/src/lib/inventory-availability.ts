import {idSchema} from '@overback/validation';
import type {serverAuth} from './server-auth';
export type Availability={variant_id:string;physical:string;reserved:string;available:string;expired:string;stock_value_yer:string};
const qty=(v:unknown):v is string=>typeof v==='string'&&/^\d{1,20}$/.test(v);
export async function loadInventoryAvailability(client:Awaited<ReturnType<typeof serverAuth>>,ids:string[]){
 if(!ids.length)return new Map<string,Availability>();
 if(ids.length>50||new Set(ids).size!==ids.length||ids.some(id=>!idSchema.safeParse(id).success))throw Error('Invalid inventory scope');
 const {data,error}=await client.rpc('overback_inventory_availability',{p_ids:ids});if(error)throw error;
 if(!Array.isArray(data)||data.length!==ids.length)throw Error('Incomplete inventory availability');
 const out=new Map<string,Availability>();
 for(const item of data as unknown[]){
  if(!item||typeof item!=='object'||Array.isArray(item))throw Error('Invalid inventory availability');
  const r=item as Record<string,unknown>;
  if(typeof r.variant_id!=='string'||!ids.includes(r.variant_id)||out.has(r.variant_id)||!qty(r.physical)||!qty(r.reserved)||!qty(r.available)||!qty(r.expired)||typeof r.stock_value_yer!=='string'||!/^\d{1,26}(\.\d{1,6})?$/.test(r.stock_value_yer))throw Error('Invalid inventory availability');
  out.set(r.variant_id,{variant_id:r.variant_id,physical:r.physical,reserved:r.reserved,available:r.available,expired:r.expired,stock_value_yer:r.stock_value_yer});
 }
 return out;
}

// The list and availability RPC can observe different committed receipts.
// Never attach a previous timestamp to changed quantities or valuations.
export function balanceSnapshot(row: Record<string, unknown>, current?: Availability) {
  const quantity = current?.physical ?? row.quantity;
  const value = current?.stock_value_yer ?? row.stock_value_yer;
  const changed = String(quantity) !== String(row.quantity) || String(value) !== String(row.stock_value_yer);
  return {
    quantity,
    value,
    updatedAt: changed ? '' : String(row.updated_at ?? ''),
    depleted: /^0+$/.test(String(quantity)),
    saleable: current ? BigInt(current.available) > BigInt(0) : null,
  };
}
