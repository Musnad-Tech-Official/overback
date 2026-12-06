'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {recordFailedPrepaidRefund,cancelVerifiedPrepaid} from '@overback/api';
export async function recordRefund(form:FormData){if(!hasAuthConfig()||process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED!=='true')redirect('/payments');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await recordFailedPrepaidRefund(client,String(form.get('order')??''),String(form.get('account')??''),String(form.get('reference')??''),String(form.get('note')??''));ok=true}}catch{}redirect('/payments/failed-refunds?result='+(ok?'saved':'failed'))}

export async function cancelPaidOrder(form:FormData){if(!hasAuthConfig()||process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED!=='true')redirect('/payments');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');let ok=false;try{if(form.get('confirmed')==='yes'){await cancelVerifiedPrepaid(client,String(form.get('order')??''),String(form.get('note')??''));ok=true}}catch{}redirect('/payments/failed-refunds?result='+(ok?'cancelled':'failed'))}
