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
  const rows=await manageHomeProductSections(client,access.userId,action,slot,expected,action==='save'?{title:String(form.get('title')??''),category_id:form.get('category'),region_id:form.get('region')||null,in_stock_only:stock==='true',active:active==='true',starts_at:date('starts'),ends_at:date('ends')}:undefined);
  ok=action==='remove'?!rows.some(x=>x.slot===slot):rows.some(x=>x.slot===slot&&x.revision!==expected);
 }catch{}
 redirect('/content/sections?slot='+Math.max(1,Math.min(8,Number.isInteger(slot)?slot:1))+'&result='+(ok?'saved':'failed'));
}
