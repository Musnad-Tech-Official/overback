'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {parseReturnQuantities as quantities} from '../../lib/return-quantities';
import {requestCustomerReturn,changeCustomerReturn,saveReturnPolicy,requestPartialReturn,inspectPartialReturn,linkExchange} from '@overback/api';
async function authorized(){if(!hasAuthConfig()||process.env.OVERBACK_RETURNS_ENABLED!=='true')redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed')redirect('/');return {client,role:access.role};}
const finish=(ok:boolean,order?:string,mode?:'partial')=>redirect('/returns?result='+(ok?'saved':'failed')+(!ok&&order&&idSchema.safeParse(order).success?'&new=1&order='+order+(mode?'&mode='+mode:''):''));
export async function requestReturn(form:FormData){const {client,role}=await authorized();if(!['owner','admin','sales'].includes(role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await requestCustomerReturn(client,idSchema.parse(form.get('id')),idSchema.parse(form.get('order')),String(form.get('note')??''));ok=true}}catch{}finish(ok,String(form.get('order')??''))}
export async function reviewReturn(form:FormData){const {client,role}=await authorized();const action=String(form.get('action'));const allowed=['approve','reject'].includes(action)?['owner','admin','sales']:['restock','discard'].includes(action)?['owner','admin','inventory']:action==='refund'?['owner','admin','accountant']:[];if(!allowed.includes(role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await changeCustomerReturn(client,idSchema.parse(form.get('id')),action as 'approve'|'reject'|'restock'|'discard'|'refund',String(form.get('note')??''),String(form.get('account')??''),String(form.get('reference')??''));ok=true}}catch{}finish(ok)}
export async function updateReturnPolicy(form:FormData){const {client,role}=await authorized();if(!['owner','admin'].includes(role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await saveReturnPolicy(client,{kind:form.get('kind'),target:form.get('target'),allowed:form.get('allowed')==='true',days:Number(form.get('days')),refund_delivery:form.get('delivery')==='yes'});ok=true}}catch{}finish(ok)}


export async function requestPartial(form:FormData){const {client,role}=await authorized();if(process.env.OVERBACK_PARTIAL_RETURNS_ENABLED!=='true'||!['owner','admin','sales'].includes(role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await requestPartialReturn(client,idSchema.parse(form.get('id')),idSchema.parse(form.get('order')),String(form.get('note')??''),quantities(form,'variant:','variant_id'));ok=true}}catch{}finish(ok,String(form.get('order')??''),'partial')}
export async function inspectPartial(form:FormData){const {client,role}=await authorized();if(process.env.OVERBACK_PARTIAL_RETURNS_ENABLED!=='true'||!['owner','admin','inventory'].includes(role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await inspectPartialReturn(client,idSchema.parse(form.get('id')),String(form.get('note')??''),quantities(form,'lot:','lot_id'));ok=true}}catch{}finish(ok)}

export async function completeExchange(form:FormData){
 const {client,role}=await authorized();if(process.env.OVERBACK_EXCHANGES_ENABLED!=='true'||!['owner','admin','sales'].includes(role))redirect('/');
 let ok=false;try{if(form.get('confirmed')==='yes'){await linkExchange(client,idSchema.parse(form.get('return')),idSchema.parse(String(form.get('replacement')??'').trim()));ok=true}}catch{}
 redirect('/returns?view=exchange&result='+(ok?'saved':'failed'));
}
