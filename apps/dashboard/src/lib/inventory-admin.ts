import {validId} from './catalog-admin.ts';
export const canManageInventory=(role:string)=>['owner','admin','inventory'].includes(role);
export const inventoryTabs=['balances','suppliers','receipts','lots','movements'] as const;
export type InventoryTab=typeof inventoryTabs[number];
export function inventoryTab(value:unknown):InventoryTab{return inventoryTabs.includes(value as InventoryTab)?value as InventoryTab:'balances';}
const str=(form:FormData,key:string)=>String(form.get(key)??'').trim();
export function parseSupplier(form:FormData){
 const id=str(form,'id'),name_ar=str(form,'name_ar'),phone=str(form,'phone'),notes=str(form,'notes'),active=str(form,'active');
 if((id&&!validId(id))||!name_ar||name_ar.length>160||phone.length>40||notes.length>2000||!['true','false'].includes(active))return null;
 return {id:id||null,values:{name_ar,phone:phone||null,notes,active:active==='true'}};
}
const dateValid=(v:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===v;};
export function parseReceipt(form:FormData){
 const request_id=str(form,'request_id'),supplier_id=str(form,'supplier_id'),supplier_reference=str(form,'supplier_reference');
 if(!validId(request_id)||!validId(supplier_id)||!supplier_reference||supplier_reference.length>120)return null;
 const keys=['variant_id','lot_code','quantity','unit_cost_yer','expires_on'] as const;
 const columns=keys.map(k=>form.getAll(k).map(v=>String(v).trim()));
 const n=columns[0]!.length;
 if(n<1||n>50||columns.some(v=>v.length!==n))return null;
 const lines=[],seen=new Set<string>();
 for(let i=0;i<n;i++){
  const [variant_id,lot_code,quantity,unit_cost_yer,expires_on]=columns.map(c=>c[i]!) as [string,string,string,string,string];
  if(!validId(variant_id)||!lot_code||lot_code.length>100||! /^[1-9]\d{0,6}$/.test(quantity)||Number(quantity)>1000000||! /^\d{1,12}(\.\d{1,4})?$/.test(unit_cost_yer)||!/[1-9]/.test(unit_cost_yer)||(expires_on&&!dateValid(expires_on)))return null;
  const key=variant_id+'\u0000'+lot_code;if(seen.has(key))return null;seen.add(key);
  lines.push({variant_id,lot_code,quantity,unit_cost_yer,expires_on:expires_on||null});
 }
 return {request_id,payload:{supplier_id,supplier_reference,lines}};
}
export function parseCount(form:FormData){
 const request_id=str(form,'request_id'),lot_id=str(form,'lot_id'),operation=str(form,'operation'),expected_quantity=str(form,'expected_quantity'),counted_quantity=str(form,'counted_quantity'),reason=str(form,'reason');
 if(!validId(request_id)||!validId(lot_id)||!['stocktake','damage'].includes(operation)||!reason||reason.length>500||![expected_quantity,counted_quantity].every(v=>/^\d{1,10}$/.test(v)&&Number(v)<=1000000000)||(operation==='damage'&&Number(counted_quantity)>=Number(expected_quantity)))return null;
 return {request_id,operation,payload:{lot_id,expected_quantity,counted_quantity,reason}};
}
