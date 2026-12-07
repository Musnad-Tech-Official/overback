'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {receivePosReturn,payPosReturn} from '@overback/api';
async function authorized(){if(!hasAuthConfig()||process.env.OVERBACK_POS_ENABLED!=='true'||process.env.OVERBACK_POS_RETURNS_ENABLED!=='true')redirect('/orders/pos');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');return client;}
export async function receiveReturn(form:FormData){const client=await authorized(),sale=idSchema.safeParse(form.get('sale'));if(!sale.success)redirect('/orders/pos');let ok=false;try{const condition=form.get('condition');if(form.get('confirmed')==='yes'&&(condition==='restock'||condition==='discard')){await receivePosReturn(client,sale.data,condition==='restock',String(form.get('note')??''));ok=true}}catch{}redirect('/orders/pos/receipt/'+sale.data+'?result='+(ok?'received':'failed'))}
export async function payReturn(form:FormData){const client=await authorized(),sale=idSchema.safeParse(form.get('sale'));if(!sale.success)redirect('/orders/pos');let ok=false;try{if(form.get('confirmed')==='yes'){await payPosReturn(client,sale.data,String(form.get('note')??''));ok=true}}catch{}redirect('/orders/pos/receipt/'+sale.data+'?result='+(ok?'refunded':'failed'))}
