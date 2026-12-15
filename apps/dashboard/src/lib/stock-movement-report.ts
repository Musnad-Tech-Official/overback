import type {SupabaseClient} from '@supabase/supabase-js';
import {adenReportDate,validReportRange,reportCsv,textCell,numberCell} from './report-export';
export const stockMovementLabels={receipt:'استلام مشتريات',stocktake:'جرد',damage:'تالف',order_issue:'صرف طلب',order_return:'إرجاع طلب',pos_sale:'بيع نقطة البيع',customer_return:'مرتجع عميل',supplier_return:'مرتجع مورد'} as const;
type Kind=keyof typeof stockMovementLabels;
export function stockReportParams(p:URLSearchParams,today=adenReportDate()){
 const from=p.get('from'),to=p.get('to'),kind=p.get('kind'),raw=p.get('page');
 if(!from||!to||!validReportRange(from,to,today)||!raw||!/^\d{1,5}$/.test(raw)||Number(raw)>10000||!kind||(kind!=='all'&&!Object.hasOwn(stockMovementLabels,kind)))return null;
 return {from,to,kind:kind as Kind|'all',page:Number(raw)};
}
export type StockReportParams=NonNullable<ReturnType<typeof stockReportParams>>;
export function stockDateBounds(p:StockReportParams){
 return {start:new Date(Date.parse(p.from+'T00:00:00Z')-10800000).toISOString(),end:new Date(Date.parse(p.to+'T00:00:00Z')+86400000-10800000).toISOString()};
}
type Row={id:string;kind:Kind;quantity_delta:string;value_delta_yer:string;reason:string;created_at:string;sku:string;product:string;variant:string;lot:string};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const str=(x:unknown):string=>{if(typeof x!=='string')throw Error('Invalid stock report string');return x};
export async function loadStockMovementReport(client:SupabaseClient,p:StockReportParams){
 const bounds=stockDateBounds(p);
 // Cast database numeric/bigint values to text before JSON serialization; never round via JS numbers.
 let q=client.from('inventory_movements').select('id::text,kind,quantity_delta::text,value_delta_yer::text,reason,created_at,catalog_variants(sku,name_ar,catalog_products(name_ar)),inventory_lots(lot_code)').gte('created_at',bounds.start).lt('created_at',bounds.end).order('created_at',{ascending:false}).order('id',{ascending:false});
 if(p.kind!=='all')q=q.eq('kind',p.kind);
 const r=await q.range(p.page*50,p.page*50+50);
 if(r.error||!Array.isArray(r.data)||r.data.length>51)throw Error('Stock report unavailable');
 const rows:Row[]=(r.data as unknown[]).map(x=>{
  if(!obj(x)||!obj(x.catalog_variants)||!obj(x.catalog_variants.catalog_products)||!obj(x.inventory_lots))throw Error('Missing stock report relation');
  const kind=str(x.kind);if(!Object.hasOwn(stockMovementLabels,kind))throw Error('Unknown movement');
  const id=str(x.id),quantity_delta=str(x.quantity_delta),value_delta_yer=str(x.value_delta_yer),created_at=str(x.created_at);
  if(!/^\d+$/.test(id)||! /^-?\d+$/.test(quantity_delta)||! /^-?\d+(?:\.\d+)?$/.test(value_delta_yer)||!Number.isFinite(Date.parse(created_at)))throw Error('Invalid movement value');
  return {id,kind:kind as Kind,quantity_delta,value_delta_yer,created_at,reason:str(x.reason),sku:str(x.catalog_variants.sku),variant:str(x.catalog_variants.name_ar),product:str(x.catalog_variants.catalog_products.name_ar),lot:str(x.inventory_lots.lot_code)};
 });
 return {rows:rows.slice(0,50),more:rows.length>50};
}
export function stockMovementCsv(rows:Row[]){
 return reportCsv(['معرف الحركة','تاريخ الحركة (UTC)','المنتج','المتغير','SKU','الدفعة','نوع الحركة','تغير الكمية','تغير تكلفة المخزون (ر.ي)','السبب'],rows.map(r=>[textCell(r.id),textCell(r.created_at),textCell(r.product),textCell(r.variant),textCell(r.sku),textCell(r.lot),textCell(stockMovementLabels[r.kind]),numberCell(r.quantity_delta),numberCell(r.value_delta_yer),textCell(r.reason)]));
}
