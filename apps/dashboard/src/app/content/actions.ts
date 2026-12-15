'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {homeBannerSchema,idSchema} from '@overback/validation';
export async function saveBanner(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='content'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'))redirect('/');
 const get=(k:string)=>String(form.get(k)??'').trim(),id=get('id');
 const localDate=(k:string)=>{const s=get(k);if(!s)return null;if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s))return 'invalid';return s+':00+03:00'};
 const kind=get('target_kind'),order=get('sort_order');
 if((id&&!idSchema.safeParse(id).success)||!/^\d{1,6}$/.test(order)||!['true','false'].includes(get('active')))redirect('/content?status=invalid');
 const parsed=homeBannerSchema.safeParse({id:id||'00000000-0000-4000-8000-000000000000',title:get('title'),subtitle:get('subtitle'),image_url:get('image_url'),desktop_image_url:get('desktop_image_url')||null,cta:kind==='none'?'':get('cta'),target_kind:kind,product_id:kind==='product'?get('product_id'):null,category_id:kind==='category'?get('category_id'):null,region_id:get('region_id')||null,sort_order:Number(order),active:get('active')==='true',starts_at:localDate('starts_at'),ends_at:localDate('ends_at')});
 if(!parsed.success)redirect('/content?status=invalid');
 const {id:_id,...values}=parsed.data;
 const result=id?await client.from('home_banners').update(values).eq('id',id).select('id').maybeSingle():await client.from('home_banners').insert(values).select('id').single();
 redirect('/content?status='+(!result.error&&result.data?'saved':'failed'));
}

export async function changeBannerState(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='content'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'))redirect('/');
 const id=idSchema.safeParse(form.get('id')),expected=form.get('expected');
 if(!id.success||(expected!=='true'&&expected!=='false')||form.get('confirmed')!=='yes')redirect('/content?status=invalid');
 let status='failed';try{const r=await client.from('home_banners').update({active:expected==='false'}).eq('id',id.data).eq('active',expected==='true').select('id').maybeSingle();status=r.error?'failed':r.data?'state-saved':'state-stale'}catch{}
 redirect('/content?status='+status);
}

/** The database RPC verifies permissions, current state and dependencies. */
export async function deleteBanner(form:FormData){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='content'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'))redirect('/');
 const id=idSchema.safeParse(form.get('id')),title=String(form.get('expected_title')??'');
 if(!id.success||!title||title.length>100||form.get('confirmed')!=='yes')redirect('/content?status=invalid');
 let status='delete-failed';
 try{const r=await client.rpc('overback_delete_inactive_banner',{p_id:id.data,p_expected_title:title});if(!r.error&&r.data==='deleted')status='deleted';else if(r.error?.code==='40001')status='state-stale';else if(r.error?.code==='23503')status='delete-retained';else if(r.error?.code==='PGRST202'||r.error?.code==='42883')status='delete-unavailable';}catch{}
 redirect('/content?status='+status);
}
