import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import {PageToolbar} from '../../components/page-toolbar';
import {Checkbox} from '../../components/ui/checkbox';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../components/ui/card';
import {Badge} from '../../components/ui/badge';
import {MarketingNavigation} from '../../components/workspace-navigation';
import {PagePagination} from '../../components/page-pagination';
import {EmptyState} from '../../components/ui/empty-state';
import {OperationDialog} from '../../components/operation-dialog';
import {Plus} from 'lucide-react';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Notice} from '../../components/ui/notice';
import {RouteDialog} from '../../components/route-dialog';
import {SubmitButton} from '../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {loadReferralSummary} from '@overback/api';
import {saveCampaign,archiveCampaign,changeCouponPreview,changeLiveCoupon,restoreCampaign} from './actions';
import {RemoveRecord} from '../../components/remove-record';
import {PromotionSimulator} from './promotion-simulator';
import {GroupEditor} from './group-editor';
import {CouponFields,DiscountFields} from './campaign-fields';
import {generateCouponCode,campaignDateDefaults} from '../../lib/campaign-defaults';
import {parseGroupRequirements,type GroupOption} from '../../lib/promotion-group';
import {campaignTiming,campaignTimingFilter,campaignTimingLabels} from '../../lib/promotion-simulation';
export const dynamic='force-dynamic';
const referralsEnabled=process.env.OVERBACK_REFERRALS_ENABLED==='true';
const groupEnabled=process.env.OVERBACK_GROUP_COUPONS_ENABLED==='true';
const automaticEnabled=process.env.OVERBACK_AUTOMATIC_COUPONS_ENABLED==='true';
const liveCouponEnabled=process.env.OVERBACK_LIVE_COUPONS_ENABLED==='true';
const restoreEnabled=process.env.OVERBACK_PROMOTION_RESTORE_ENABLED==='true';
const couponPreviewEnabled=process.env.OVERBACK_COUPON_PREVIEW_ENABLED==='true';
const draftSnapshot=(row:Record<string,unknown>)=>Object.fromEntries(Object.entries(row).filter(([key])=>!['preview_enabled','preview_approved_by','preview_approved_at'].includes(key)));
const kinds={percentage:'خصم نسبة مئوية',fixed_yer:'خصم ثابت بالريال اليمني',free_delivery:'توصيل مجاني'} as const;
const local=(v:string|null|undefined)=>v&&Number.isFinite(Date.parse(v))?new Date(Date.parse(v)+3*3600000).toISOString().slice(0,16):'';
export default async function PromotionsPage({searchParams}:{searchParams:Promise<{edit?:string;new?:string;page?:string;status?:string;archived?:string;referrals?:string;timing?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_PROMOTIONS_DRAFTS_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 return <AdminShell title="العروض والكوبونات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="content"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams}:{client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof PromotionsPage>[0]['searchParams']}){
 const p=await searchParams,n=/^[0-9]{1,4}$/.test(p.page??'')?Number(p.page):0,edit=idSchema.safeParse(p.edit);
 const filter=p.archived==='true'||p.archived==='false'?p.archived:'',timing=campaignTimingFilter(p.timing),now=Date.now(),instant=new Date(now).toISOString(),href=(page:number)=>'/promotions?page='+page+(filter?'&archived='+filter:'')+(timing?'&timing='+timing:'');
 let listing=client.from('promotion_campaigns').select('*').order('created_at',{ascending:false}).order('id');if(filter)listing=listing.eq('archived',filter==='true');
 if(timing==='scheduled')listing=listing.gt('starts_at',instant);else if(timing==='current')listing=listing.lte('starts_at',instant).gt('ends_at',instant);else if(timing==='expired')listing=listing.lte('ends_at',instant);
 const [list,regions,editing]=await Promise.all([
  listing.range(n*30,n*30+30),
  (p.new==='1'||edit.success)?client.from('pricing_regions').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve({data:[],error:null}),
  edit.success?client.from('promotion_campaigns').select('*').eq('id',edit.data).maybeSingle():Promise.resolve({data:null,error:null})
 ]);
 const referralsOpen=referralsEnabled&&p.referrals==='1';
 const [referrals,live]=await Promise.all([
  referralsOpen?loadReferralSummary(client).catch(()=>null):Promise.resolve(null),
  liveCouponEnabled&&!list.error&&(list.data??[]).length?client.rpc('overback_coupon_live_ids',{p_ids:(list.data??[]).map(r=>r.id)}):Promise.resolve({data:[],error:null})
 ]);
 const liveIds=new Set(Array.isArray(live.data)?live.data:[]);
 const defaults=campaignDateDefaults(now);
 const item=editing.data,group=groupEnabled?parseGroupRequirements(JSON.stringify(item?.group_requirements??[])):[];
 let groupLabels:GroupOption[]=[],groupLoadError=group===null;
 if(groupEnabled&&group?.length){
  const result=await client.from('catalog_variants').select('id,name_ar,sku,catalog_products(name_ar)').in('id',group.map(g=>g.variant_id));
  if(result.error||!Array.isArray(result.data))groupLoadError=true;
  else groupLabels=(result.data as unknown as {id:string;name_ar:string;sku:string;catalog_products:{name_ar:string}|null}[]).map(v=>({id:v.id,name:(v.catalog_products?.name_ar??'منتج غير متاح')+' / '+v.name_ar+' · '+v.sku}));
 }
 const failed=!!(list.error||regions.error||editing.error||live.error||groupLoadError),open=!failed&&(p.new==='1'||(!!item&&!item.archived));
 return <>
 <MarketingNavigation active="promotions"/><PageToolbar title="الحملات التسويقية" description="إدارة الخصومات والكوبونات حسب المنطقة والفترة."><Button asChild size="sm"><Link href={href(n)+'&new=1'}><Plus aria-hidden="true"/>إضافة حملة</Link></Button></PageToolbar>
 {referralsEnabled&&<Card className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold">إحالات العملاء</h3><p className="text-sm">متابعة رموز الدعوة والعملاء الذين استلموا طلباً، دون مكافآت مالية.</p></div><Button asChild variant="outline"><Link href={href(n)+(referralsOpen?'':'&referrals=1')}>{referralsOpen?'إغلاق التقرير':'عرض تقرير الإحالات'}</Link></Button></div>{referralsOpen&&(referrals?<div className="grid gap-3 sm:grid-cols-3">{[['الرموز المنشأة',referrals.codes],['الإحالات المسجلة',referrals.claims],['عملاء استلموا طلباً',referrals.delivered_customers]].map(([label,value])=><div className="rounded-lg border p-3" key={label}><p>{label}</p><strong className="text-xl">{value}</strong></div>)}</div>:<Notice error>تعذر تحميل تقرير الإحالات.</Notice>)}</Card>}
 <Notice>{liveCouponEnabled?'تفعيل الكوبون الفعلي يتطلب اعتماد المعاينة والحسابات. تعديل الحملة يوقف قبول الحجوزات الجديدة حتى إعادة الاعتماد؛ الحجوزات السابقة تحفظ سعرها.':'الحملات مسودات فقط؛ لا تطبق على الأسعار أو الطلبات حتى اكتمال الربط المالي.'}</Notice><OperationDialog label="معاينة حساب الخصم"><PromotionSimulator/></OperationDialog>
 {p.status==='saved'?<Notice>تم حفظ الحملة.</Notice>:p.status==='restored'?<Notice>تمت استعادة الحملة كمسودة. راجعها واعتمدها من جديد قبل تطبيق الخصم.</Notice>:p.status==='stale'||p.status==='missing'?<Notice error>تغيرت الحملة أو لم تعد متاحة. حدّث القائمة قبل المحاولة.</Notice>:p.status==='duplicate-code'?<Notice error>رمز الكوبون مستخدم بالفعل. اختر رمزاً آخر أو ولّد رمزاً جديداً.</Notice>:p.status==='group-unavailable'?<Notice error>بعض عناصر المجموعة غير نشطة أو غير متاحة. راجع المنتجات المختارة.</Notice>:p.status==='campaign-unavailable'?<Notice error>الحملة غير مؤهلة للاعتماد أو لم تعد متاحة. راجع حالتها وفترة صلاحيتها وإعداداتها.</Notice>:p.status==='failed'||p.status==='invalid'?<Notice error>تعذر الحفظ. تحقق من القيم والرمز والتواريخ.</Notice>:null}
 {failed?<Notice error>تعذر تحميل الحملات. تحقق من جاهزية قاعدة البيانات.</Notice>:<>
 {open&&<RouteDialog title={item?'تعديل الحملة':'إضافة حملة'} closeHref={href(n)}>
 <form action={saveCampaign} className="grid gap-4 sm:grid-cols-2">
 <input type="hidden" name="id" value={item?.id??''}/>
 <label>اسم الحملة<Input name="title" required maxLength={100} defaultValue={item?.title??''}/></label>
 <CouponFields key={item?.id??"new"} initial={item?item.code??"":generateCouponCode()}/>
 {automaticEnabled&&<label>تطبيق الكوبون<Select name="automatic_apply" defaultValue={String(item?.automatic_apply===true)}><option value="false">إدخال الرمز يدوياً</option><option value="true">اختيار تلقائي عند الأهلية</option></Select><span className="text-xs text-[var(--muted)]">يتطلب رمزاً واعتماداً فعلياً. لا يجمع مع كوبون آخر؛ يمكن للعميل إدخال رمز بديل.</span></label>}
 <DiscountFields key={item?.id??"new"} initialKind={item?.kind??"percentage"} initialAmount={Number(item?.amount??10)}/>
 <label>الحد الأدنى للمنتجات بالريال اليمني<Input name="minimum_yer" type="number" min={0} max={999999999999} step={1} required defaultValue={item?.minimum_yer??0}/></label>
 <label>المنطقة<Select name="region_id" defaultValue={item?.region_id??''}><option value="">كل المناطق</option>{(regions.data??[]).map(r=><option key={r.id} value={r.id}>{r.name_ar}{r.active?'':' (غير نشطة)'}</option>)}</Select></label>
 <label>البداية — توقيت اليمن<Input name="starts_at" type="datetime-local" required defaultValue={item?local(item.starts_at):defaults.start}/></label>
 <label>النهاية — توقيت اليمن<Input name="ends_at" type="datetime-local" required defaultValue={item?local(item.ends_at):defaults.end}/></label>
 <label>الحد الكلي للاستخدام (اختياري)<Input name="max_uses" type="number" min={1} max={1000000} step={1} defaultValue={item?.max_uses??''}/></label>
 <label>الحد لكل عميل (اختياري)<Input name="max_per_customer" type="number" min={1} max={1000} step={1} defaultValue={item?.max_per_customer??''}/></label>
 {groupEnabled&&group&&<GroupEditor key={item?.id??'new'} initial={group} labels={groupLabels}/>}
 <SubmitButton className="sm:col-span-2">حفظ المسودة</SubmitButton></form></RouteDialog>}
 <Card className="grid gap-3"><nav aria-label="حالة الحملات" className="flex flex-wrap gap-2">{[['','الكل'],['false','غير مؤرشفة'],['true','مؤرشفة']].map(([value,label])=><Button key={label} asChild variant={filter===value?'default':'outline'}><Link href={'/promotions?'+new URLSearchParams({...value?{archived:value}:{},...timing?{timing}:{}}).toString()} aria-current={filter===value?'page':undefined}>{label}</Link></Button>)}</nav><nav aria-label="الفترة الزمنية للحملة" className="flex flex-wrap gap-2">{[['','كل الفترات'],['scheduled','قادمة'],['current','ضمن الفترة'],['expired','منتهية']].map(([value,label])=><Button key={label} asChild variant={timing===value?'default':'outline'}><Link href={'/promotions?'+new URLSearchParams({...filter?{archived:filter}:{},...value?{timing:value}:{}}).toString()} aria-current={timing===value?'page':undefined}>{label}</Link></Button>)}</nav>{!(list.data??[]).length&&<EmptyState title="لا توجد حملات في هذه الصفحة." description="أضف حملة أو غيّر الفلاتر."/>}{(list.data??[]).slice(0,30).map(row=><Card key={row.id} className="gap-3"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">{row.title}</CardTitle><Badge tone={row.archived?'neutral':liveIds.has(row.id)?'success':row.preview_enabled?'info':'neutral'}>{row.archived?'مؤرشفة':liveIds.has(row.id)?'معتمد للتطبيق ضمن الفترة':row.preview_enabled?'معاينة تجريبية':'مسودة'}</Badge></div><CardDescription>{campaignTimingLabels[campaignTiming(row.starts_at,row.ends_at,now)]} · {local(row.starts_at)} — {local(row.ends_at)}</CardDescription></CardHeader><CardContent className="grid gap-2"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-muted-foreground">{kinds[row.kind as keyof typeof kinds]??row.kind}</span><bdi className="text-xl font-bold">{row.kind==='free_delivery'?'مجاني':row.kind==='percentage'?row.amount+'%':row.amount+' ر.ي'}</bdi></div><p className="text-sm">الرمز: <bdi>{row.code??'بلا رمز'}</bdi>{automaticEnabled&&row.automatic_apply?' · اختيار تلقائي':''}{groupEnabled&&Array.isArray(row.group_requirements)&&row.group_requirements.length>0?' · عرض مجموعة ('+row.group_requirements.length+' متغيرات)':''}</p></CardContent>{!row.archived&&<div className="flex flex-wrap items-center gap-2"><Button asChild variant="outline"><Link href={href(n)+'&edit='+row.id}>تعديل</Link></Button>{couponPreviewEnabled&&row.code&&<OperationDialog label={row.preview_enabled?'إيقاف المعاينة':'إتاحة المعاينة'}><form action={changeCouponPreview} className="grid gap-3"><input type="hidden" name="id" value={row.id}/><input type="hidden" name="enabled" value={String(!row.preview_enabled)}/><input type="hidden" name="expected" value={JSON.stringify(draftSnapshot(row))}/><label><Checkbox name="confirmed" value="yes" required/> تأكيد {row.preview_enabled?'إيقاف':'إتاحة'} المعاينة التجريبية فقط</label><SubmitButton variant="outline">{row.preview_enabled?'إيقاف المعاينة':'إتاحة المعاينة'}</SubmitButton></form></OperationDialog>}{liveCouponEnabled&&row.preview_enabled&&row.code&&<OperationDialog label={liveIds.has(row.id)?'إيقاف الكوبون':'اعتماد الكوبون'}><form action={changeLiveCoupon} className="grid gap-3"><input type="hidden" name="id" value={row.id}/><input type="hidden" name="enabled" value={String(!liveIds.has(row.id))}/><input type="hidden" name="expected" value={JSON.stringify(row)}/><label><Checkbox name="confirmed" value="yes" required/> تأكيد {liveIds.has(row.id)?'إيقاف':'اعتماد'} الكوبون الفعلي</label><SubmitButton variant="outline">{liveIds.has(row.id)?'إيقاف الكوبون':'اعتماد الكوبون'}</SubmitButton></form></OperationDialog>}<RemoveRecord label="أرشفة" kind="archive" title="أرشفة الحملة" record={row.title} description="تُوقف الحملة عن الاستخدام الجديد مع الاحتفاظ بسجل الخصومات والطلبات السابقة." action={archiveCampaign} fields={{id:row.id}} confirmationLabel="أؤكد أرشفة الحملة." confirmLabel="تأكيد الأرشفة"/></div>}{row.archived&&restoreEnabled&&<form action={restoreCampaign} className="grid gap-2"><input type="hidden" name="id" value={row.id}/><input type="hidden" name="expected" value={JSON.stringify(row)}/><label><Checkbox name="confirmed" value="yes" required/> تأكيد استعادة الحملة كمسودة دون تفعيل الخصم</label><SubmitButton variant="outline">استعادة المسودة</SubmitButton></form>}</Card>)}<PagePagination page={n} previousHref={n>0?href(n-1):undefined} nextHref={(list.data??[]).length>30&&n<9999?href(n+1):undefined}/></Card></>}
 </>;
}
