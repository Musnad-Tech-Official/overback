'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {reorderSettingSchema} from '@overback/validation';
export async function saveThreshold(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_INVENTORY_ALERTS_ENABLED!=='true')redirect('/inventory');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const str=(k:string)=>String(form.get(k)??'').trim();
 const mode=str('mode')==='low'?'low':'settings',page=/^\d{1,5}$/.test(str('page'))?Math.min(Number(str('page')),10000):0;
 const url='/inventory/alerts?mode='+mode+'&page='+page;
 const parsed=reorderSettingSchema.safeParse({variant:str('variant'),threshold:str('threshold')||null,expected:str('expected')||null});
 if(!parsed.success)redirect(url+'&result=invalid');
 const p=parsed.data;let result='failed';
 try{const r=await client.rpc('overback_inventory_monitor',{p_action:'set',p_variant:p.variant,p_threshold:p.threshold,p_expected:p.expected});if(!r.error)result='saved';else if(r.error.code==='40001')result='stale';}catch{}
 redirect(url+'&result='+result);
}
