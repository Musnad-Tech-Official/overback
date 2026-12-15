'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema,promotionCampaignSchema} from '@overback/validation';
import {campaignAmount} from '../../lib/campaign-defaults';
import {parseGroupRequirements} from '../../lib/promotion-group';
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
 const parsed=promotionCampaignSchema.safeParse({title:s('title'),code:s('code').toUpperCase()||null,kind:s('kind'),amount:campaignAmount(s('kind'),s('amount')),minimum_yer:n('minimum_yer'),region_id:s('region_id')||null,starts_at:date('starts_at'),ends_at:date('ends_at'),max_uses:n('max_uses',true),max_per_customer:n('max_per_customer',true)});
 const id=s('id');
 if(!parsed.success||(id&&!idSchema.safeParse(id).success))redirect('/promotions?status=invalid');
 const automatic=s('automatic_apply');
 if(form.has('automatic_apply')&&(process.env.OVERBACK_AUTOMATIC_COUPONS_ENABLED!=='true'||!['true','false'].includes(automatic)||(automatic==='true'&&!parsed.data.code)))redirect('/promotions?status=invalid');
 const group=form.has('group_requirements')?parseGroupRequirements(form.get('group_requirements')):undefined;
 if(group===null||(group!==undefined&&process.env.OVERBACK_GROUP_COUPONS_ENABLED!=='true'))redirect('/promotions?status=invalid');
 if(group?.length){
  const ids=group.map(g=>g.variant_id);
  const check=await client.from('catalog_variants').select('id,catalog_products!inner(active,catalog_categories!inner(active))').in('id',ids).eq('active',true).eq('catalog_products.active',true).eq('catalog_products.catalog_categories.active',true);
  if(check.error||!Array.isArray(check.data)||check.data.length!==ids.length)redirect('/promotions?status=group-unavailable');
 }
 const values={...parsed.data,...(form.has('automatic_apply')?{automatic_apply:automatic==='true'}:{}),...(group!==undefined?{group_requirements:group}:{})};
 const result=id?await client.from('promotion_campaigns').update(values).eq('id',id).eq('archived',false).select('id').maybeSingle():await client.from('promotion_campaigns').insert(values).select('id').single();
 redirect('/promotions?status='+(!result.error&&result.data?'saved':result.error?.code==='23505'?'duplicate-code':'failed'));
}
export async function archiveCampaign(form:FormData){
 const client=await authorized(),id=idSchema.safeParse(form.get('id'));
 if(!id.success||form.get('confirmed')!=='yes')redirect('/promotions?status=invalid');
 const r=await client.from('promotion_campaigns').update({archived:true}).eq('id',id.data).eq('archived',false).select('id').maybeSingle();
 redirect('/promotions?status='+(!r.error&&r.data?'saved':'failed'));
}

export async function changeCouponPreview(form:FormData){
 const client=await authorized();
 if(process.env.OVERBACK_COUPON_PREVIEW_ENABLED!=='true')redirect('/promotions');
 const id=idSchema.safeParse(form.get('id')),enabled=form.get('enabled'),raw=String(form.get('expected')??'');
 if(!id.success||(enabled!=='true'&&enabled!=='false')||form.get('confirmed')!=='yes'||raw.length>10000)redirect('/promotions?status=invalid');
 let expected:unknown;
 try{expected=JSON.parse(raw)}catch{redirect('/promotions?status=invalid')}
 const {data,error}=await client.rpc('overback_set_coupon_preview',{p_campaign:id.data,p_enabled:enabled==='true',p_expected:expected});
 redirect('/promotions?status='+(!error&&data===(enabled==='true')?'saved':error?.message==='campaign_changed'?'stale':error?.message==='campaign_unavailable'?'campaign-unavailable':'failed'));
}

export async function changeLiveCoupon(form:FormData){
 const client=await authorized();
 if(process.env.OVERBACK_LIVE_COUPONS_ENABLED!=='true')redirect('/promotions');
 const id=idSchema.safeParse(form.get('id')),enabled=form.get('enabled'),raw=String(form.get('expected')??'');
 if(!id.success||(enabled!=='true'&&enabled!=='false')||form.get('confirmed')!=='yes'||raw.length>10000)redirect('/promotions?status=invalid');
 let expected:unknown;try{expected=JSON.parse(raw)}catch{redirect('/promotions?status=invalid')}
 const {data,error}=await client.rpc('overback_set_coupon_live',{p_campaign:id.data,p_enabled:enabled==='true',p_expected:expected});
 redirect('/promotions?status='+(!error&&data===(enabled==='true')?'saved':error?.message==='campaign_changed'?'stale':error?.message==='campaign_unavailable'?'campaign-unavailable':'failed'));
}

export async function restoreCampaign(form:FormData){
 const client=await authorized();
 if(process.env.OVERBACK_PROMOTION_RESTORE_ENABLED!=='true')redirect('/promotions');
 const id=idSchema.safeParse(form.get('id')),raw=String(form.get('expected')??'');
 if(!id.success||raw.length>10000||form.get('confirmed')!=='yes')redirect('/promotions?status=invalid');
 let expected:unknown;try{expected=JSON.parse(raw)}catch{redirect('/promotions?status=invalid')}
 let status='failed';
 try{const {data,error}=await client.rpc('overback_restore_promotion_draft',{p_campaign:id.data,p_expected:expected});if(!error&&['restored','stale','missing'].includes(data))status=data}catch{}
 redirect('/promotions?status='+status);
}
