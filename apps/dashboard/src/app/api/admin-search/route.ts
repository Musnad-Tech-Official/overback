import {NextResponse} from 'next/server';
import {loadOrders,orderStatusLabels} from '@overback/api';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import type {Destination} from '../../../lib/admin-navigation';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
export async function GET(request:Request){
 const respond=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
 if(!hasAuthConfig())return respond({results:[],unavailable:true},503);
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed')return respond({results:[]},403);
 const term=(new URL(request.url).searchParams.get('q')??'').trim().slice(0,64);
 if(term.length<2)return respond({results:[]});
 const catalog=['owner','admin'].includes(access.role),inventory=['owner','admin','inventory'].includes(access.role),orders=['owner','admin','sales'].includes(access.role);
 const safe=term.replace(/[%_\\]/g,'').trim(),code=/^[A-Za-z0-9_-]{1,64}$/.test(term);
 const tasks:Promise<Destination[]>[]=[];
 if(catalog&&safe.length>=2)tasks.push((async()=>{
  const {data,error}=await client.from('catalog_products').select('id,name_ar').is('archived_at',null).ilike('name_ar','%'+safe+'%').order('name_ar').limit(5);
  if(error)throw error;return (data??[]).map(r=>({label:String(r.name_ar),href:'/admin/products/'+encodeURIComponent(r.id),group:'المنتجات'}));
 })());
 if((catalog||inventory)&&safe.length>=2)tasks.push((async()=>{
  const queries=[client.from('catalog_variants').select('id,product_id,name_ar,sku').ilike('name_ar','%'+safe+'%').limit(5)];
  if(code)queries.push(client.from('catalog_variants').select('id,product_id,name_ar,sku').eq('sku',term).limit(5),client.from('catalog_variants').select('id,product_id,name_ar,sku').eq('barcode',term).limit(5));
  const res=await Promise.all(queries);if(res.some(r=>r.error))throw Error('variant lookup failed');
  const rows=[...new Map(res.flatMap(r=>r.data??[]).map(r=>[r.id,r])).values()].slice(0,5);
  return rows.map(r=>({label:String(r.name_ar)+' · '+String(r.sku),href:inventory?'/inventory?tab=balances&variant='+encodeURIComponent(r.id):'/catalog/products/'+encodeURIComponent(r.product_id),group:'أصناف المخزون'}));
 })());
 if(orders)tasks.push((async()=>{
  const {rows}=await loadOrders(client,{page:0,staffSearch:term,includeReference:process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true',includeSource:process.env.OVERBACK_MANUAL_ORDERS_ENABLED==='true'});
  return rows.slice(0,5).map(r=>({label:'طلب '+(r.order_number?'OB-'+r.order_number:r.id.slice(0,8))+' · '+orderStatusLabels[r.status],href:catalog?'/admin/orders/'+encodeURIComponent(r.id):'/orders?order='+encodeURIComponent(r.id),group:'الطلبات'}));
 })());
 const outcomes=await Promise.allSettled(tasks);
 return respond({results:outcomes.flatMap(r=>r.status==='fulfilled'?r.value:[]),unavailable:outcomes.some(r=>r.status==='rejected')});
}
