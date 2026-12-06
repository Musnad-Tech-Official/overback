'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema,orderActionSchema,preparationActionSchema} from '@overback/validation';
import {changeOrder,prepareOrder} from '@overback/api';
export async function updateOrder(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 const id=idSchema.safeParse(form.get('order_id')),action=orderActionSchema.safeParse(form.get('action'));
 if(!id.success||!action.success||form.get('confirmed')!=='yes')redirect('/orders?result=invalid');
 let ok=false;try{const state=await changeOrder(client,id.data,action.data);ok=state===(action.data==='confirm'?'confirmed':'cancelled')}catch{}
 redirect('/orders?result='+(ok?'saved':'failed'));
}

export async function updatePreparation(form:FormData){if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');const id=idSchema.safeParse(form.get('order_id')),action=preparationActionSchema.safeParse(form.get('action')),courier=idSchema.safeParse(form.get('courier_id'));if(!id.success||!action.success||(action.data==='assign'&&!courier.success)||form.get('confirmed')!=='yes')redirect('/orders?result=invalid');let ok=false;try{await prepareOrder(client,id.data,action.data,action.data==='assign'&&courier.success?courier.data:null);ok=true}catch{}redirect('/orders?result='+(ok?'saved':'failed'))}
