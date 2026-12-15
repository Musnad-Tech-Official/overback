'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {manageHomeProductSections} from '@overback/api';
import {idSchema} from '@overback/validation';
export async function saveHomeSection(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_HOME_SECTIONS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const slot=Number(form.get('slot')),action=form.get('action');
 let ok=false;
 try{
  if(!Number.isInteger(slot)||slot<1||slot>8||(action!=='save'&&action!=='remove')||form.get('confirmed')!=='yes')throw Error('invalid section');
  const expected=form.get('revision')===''?null:idSchema.parse(form.get('revision'));
  const date=(name:string)=>{const v=String(form.get(name)??'');if(!v)return null;if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))throw Error('invalid date');return v+':00+03:00';};
  const active=form.get('active'),stock=form.get('stock');if(action==='save'&&(!['true','false'].includes(String(active))||!['true','false'].includes(String(stock))))throw Error('invalid choice');
  const extended=process.env.OVERBACK_HOME_SECTIONS_V2_ENABLED==='true';
  const source=extended?String(form.get('source_kind')??'category'):'category';
  const selected=extended&&source==='manual'?form.getAll('product_ids').map(v=>idSchema.parse(v)):[];
  if(action==='save'&&extended&&(!['category','manual','new','bestsellers','discounts'].includes(source)||(source==='manual'&&(!selected.length||selected.length>12||new Set(selected).size!==selected.length))))throw Error('invalid source');
  const rows=await manageHomeProductSections(client,access.userId,action,slot,expected,action==='save'?{title:String(form.get('title')??''),category_id:source==='category'?form.get('category'):null,region_id:form.get('region')||null,in_stock_only:stock==='true',active:active==='true',starts_at:date('starts'),ends_at:date('ends'),...(extended?{source_kind:source,layout:form.get('layout'),item_limit:Number(form.get('item_limit')),subtitle:String(form.get('subtitle')??'').trim()||null,product_ids:selected}:{})}:undefined);
  ok=action==='remove'?!rows.some(x=>x.slot===slot):rows.some(x=>x.slot===slot&&x.revision!==expected);
 }catch{}
 redirect('/content/sections?slot='+Math.max(1,Math.min(8,Number.isInteger(slot)?slot:1))+'&result='+(ok?'saved':'failed'));
}

/** Authorized bounded server-side lookup, independent of the first catalog page. */
export async function searchHomeSectionProducts(term:string,page:number=0){
 if(!hasAuthConfig()||process.env.OVERBACK_HOME_SECTIONS_ENABLED!=='true'||process.env.OVERBACK_HOME_SECTIONS_V2_ENABLED!=='true')throw Error('unavailable');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))throw Error('forbidden');
 if(typeof term!=='string'||term.length>100||!Number.isInteger(page)||page<0||page>10000)throw Error('invalid search');
 const clean=term.trim().replace(/[%_*\\]/g,' ').replace(/\s+/g,' ').trim();
 let q=client.from('catalog_products').select('id,name_ar,active').eq('active',true).order('name_ar').order('id');
 if(clean)q=q.ilike('name_ar','%'+clean+'%');
 const {data,error}=await q.range(page*30,page*30+30);
 if(error)throw Error('lookup failed');
 const rows=(data??[]) as {id:string;name_ar:string;active:boolean}[];
 return {rows:rows.slice(0,30),more:rows.length>30};
}
