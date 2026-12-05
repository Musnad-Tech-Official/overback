import {supplierFormSchema,receiptFormSchema,inventoryCountSchema} from '@overback/validation';
export const canManageInventory=(role:string)=>['owner','admin','inventory'].includes(role);
export const inventoryTabs=['balances','suppliers','receipts','lots','movements'] as const;
export type InventoryTab=typeof inventoryTabs[number];
export function inventoryTab(value:unknown):InventoryTab{return inventoryTabs.includes(value as InventoryTab)?value as InventoryTab:'balances';}
const str=(form:FormData,key:string)=>String(form.get(key)??'').trim();
export function parseSupplier(form:FormData){
 const parsed=supplierFormSchema.safeParse(Object.fromEntries(['id','name_ar','phone','notes','active'].map(k=>[k,str(form,k)])));
 if(!parsed.success)return null;const {id,...values}=parsed.data;return {id,values};
}
export function parseReceipt(form:FormData){
 const keys=['variant_id','lot_code','quantity','unit_cost_yer','expires_on'] as const;
 const columns=keys.map(k=>form.getAll(k).map(v=>String(v).trim()));
 const n=columns[0]!.length;if(n<1||n>50||columns.some(v=>v.length!==n))return null;
 const lines=Array.from({length:n},(_,i)=>Object.fromEntries(keys.map((key,j)=>[key,columns[j]![i]])));
 const parsed=receiptFormSchema.safeParse({request_id:str(form,'request_id'),supplier_id:str(form,'supplier_id'),supplier_reference:str(form,'supplier_reference'),lines});
 if(!parsed.success)return null;const {request_id,...payload}=parsed.data;return {request_id,payload};
}
export function parseCount(form:FormData){
 const parsed=inventoryCountSchema.safeParse(Object.fromEntries(['request_id','lot_id','operation','expected_quantity','counted_quantity','reason'].map(k=>[k,str(form,k)])));
 if(!parsed.success)return null;const {request_id,operation,...payload}=parsed.data;return {request_id,operation,payload};
}
