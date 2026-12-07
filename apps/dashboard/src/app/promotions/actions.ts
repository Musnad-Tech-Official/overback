'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema,promotionCampaignSchema} from '@overback/validation';
async function authorized(){
 if(!hasAuthConfig()||process.env.OVERBACK_PROMOTIONS_DRAFTS_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 return client;
}
export async function saveCampaign(form:FormData){
 const client=await authorized();
 const s=(key:string)=>String(form.get(key)??'').trim();
 const n=(key:string,optional=false)=>optional&&!s(key)?null:/^[0-9]{1,12}$/.test(s(key))?Number(s(key)):NaN;
 const date=(key:string)=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/.test(s(key))?s(key)+':00+03:00':'';
 const parsed=promotionCampaignSchema.safeParse({title:s('title'),code:s('code').toUpperCase()||null,kind:s('kind'),amount:n('amount'),minimum_yer:n('minimum_yer'),region_id:s('region_id')||null,starts_at:date('starts_at'),ends_at:date('ends_at'),max_uses:n('max_uses',true),max_per_customer:n('max_per_customer',true)});
 const id=s('id');
 if(!parsed.success||(id&&!idSchema.safeParse(id).success))redirect('/promotions?status=invalid');
 const result=id?await client.from('promotion_campaigns').update(parsed.data).eq('id',id).eq('archived',false).select('id').maybeSingle():await client.from('promotion_campaigns').insert(parsed.data).select('id').single();
 redirect('/promotions?status='+(!result.error&&result.data?'saved':'failed'));
}
export async function archiveCampaign(form:FormData){
 const client=await authorized(),id=idSchema.safeParse(form.get('id'));
 if(!id.success||form.get('confirmed')!=='yes')redirect('/promotions?status=invalid');
 const r=await client.from('promotion_campaigns').update({archived:true}).eq('id',id.data).eq('archived',false).select('id').maybeSingle();
 redirect('/promotions?status='+(!r.error&&r.data?'saved':'failed'));
}
