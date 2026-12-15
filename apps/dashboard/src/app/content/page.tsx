import {PagePagination} from '../../components/page-pagination';
import {PageToolbar} from '../../components/page-toolbar';
import {Checkbox} from '../../components/ui/checkbox';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {RouteDialog} from '../../components/route-dialog';
import {SubmitButton} from '../../components/ui/submit-button';
import {MediaField} from '../../components/media-field';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Table} from '../../components/ui/table';
import {Notice} from '../../components/ui/notice';
import {Badge} from '../../components/ui/badge';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {homeBannerSchema,idSchema} from '@overback/validation';
import {saveBanner,changeBannerState,deleteBanner} from './actions';
import {RemoveRecord} from '../../components/remove-record';
export const dynamic='force-dynamic';
const kinds={none:'إعلان بلا رابط',catalog:'كل المنتجات',product:'منتج',category:'تصنيف'} as const;
const local=(v:string|null|undefined)=>v?new Date(Date.parse(v)+3*3600000).toISOString().slice(0,16):'';
export default async function ContentPage({searchParams}:{searchParams:Promise<{edit?:string;new?:string;page?:string;status?:string;visibility?:string;active?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='content'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'))redirect('/');
 return <AdminShell title="المحتوى التسويقي" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='content'} inventory={access.role!=='content'} orders={access.role!=='content'} active="content"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} admin={access.role!=='content'}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,admin}:{admin:boolean;client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof ContentPage>[0]['searchParams']}){
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,edit=idSchema.safeParse(p.edit);
 const needForm=p.new==='1'||edit.success,empty={data:[],error:null},filter=p.active==='true'||p.active==='false'?p.active:'';
 const listHref='/content?'+(filter?'active='+filter+'&':'');
 let listing=client.from('home_banners').select('*').order('sort_order').order('id');if(filter)listing=listing.eq('active',filter==='true');
 const [list,products,categories,regions,editing]=await Promise.all([
 listing.range(page*30,page*30+30),
 needForm?client.from('catalog_products').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve(empty),
 needForm?client.from('catalog_categories').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve(empty),
 needForm?client.from('pricing_regions').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve(empty),
 edit.success?client.from('home_banners').select('*').eq('id',edit.data).maybeSingle():Promise.resolve({data:null,error:null})]);
 const rows=homeBannerSchema.array().safeParse(list.data??[]),item=homeBannerSchema.safeParse(editing.data),b=item.success?item.data:null;
 const failed=[list,products,categories,regions,editing].some(x=>!!x.error)||!rows.success,formMode=!failed&&(!!b||p.new==='1');
 const selectTarget=(name:string,label:string,options:{id:string;name_ar:string;active:boolean}[],value:string|null|undefined)=><label>{label}<Select name={name} defaultValue={value??''}><option value="">بدون تحديد</option>{options.map(o=><option key={o.id} value={o.id}>{o.name_ar}{!o.active?' (غير نشط)':''}</option>)}</Select></label>;
 const stateTarget=rows.success?rows.data.slice(0,30).find(row=>row.id===p.visibility):undefined;
 const stateAction=(row:{id:string;title:string;active:boolean})=><RemoveRecord label={row.active?'إيقاف النشر':'إعادة النشر'} kind={row.active?'disable':'enable'} record={row.title} description={row.active?'تختفي الشريحة من المتجر دون حذفها.':'يستأنف النشر وفق تاريخ البداية والنهاية والمنطقة.'} action={changeBannerState} fields={{id:row.id,expected:String(row.active)}} confirmLabel="تأكيد" confirmationLabel="أؤكد تغيير حالة النشر."/>;
 const visible=(row:{active:boolean;starts_at:string|null;ends_at:string|null})=>!row.active?'مسودة':row.ends_at&&Date.parse(row.ends_at)<=Date.now()?'منتهي':row.starts_at&&Date.parse(row.starts_at)>Date.now()?'مجدول':'مفعّل';

 return <>
 <PageToolbar title="بنرات الرئيسية" description="إدارة الشرائح وترتيبها ووجهاتها ومواعيد النشر.">{admin&&process.env.OVERBACK_HOME_SECTIONS_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/content/sections">أقسام منتجات الرئيسية</Link></Button>}{admin&&process.env.OVERBACK_STORE_INFORMATION_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/content/information">صفحات المتجر والسياسات</Link></Button>}{admin&&process.env.OVERBACK_SUPPORT_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/support">خدمة العملاء</Link></Button>}{admin&&process.env.OVERBACK_REVIEWS_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/reviews">تقييمات المنتجات</Link></Button>}{admin&&process.env.OVERBACK_PROMOTIONS_DRAFTS_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/promotions">العروض والكوبونات</Link></Button>}<Button asChild variant={formMode?'outline':'default'}><Link href={formMode?'/content':'/content?new=1'}>{formMode?'العودة للقائمة':'إضافة شريحة'}</Link></Button></PageToolbar>
 {p.status==='deleted'?<Notice>تم حذف الشريحة.</Notice>:p.status==='delete-retained'?<Notice error>لا يمكن حذف الشريحة لوجود ارتباطات أخرى.</Notice>:p.status==='delete-unavailable'?<Notice error>حذف الشرائح يحتاج إلى تحديث قاعدة البيانات.</Notice>:p.status==='delete-failed'?<Notice error>تعذر حذف الشريحة. حدّث القائمة وأعد المحاولة.</Notice>:p.status==='saved'?<Notice>تم حفظ الشريحة.</Notice>:p.status==='state-saved'?<Notice>تم تحديث حالة النشر.</Notice>:p.status==='state-stale'?<Notice error>تغيرت حالة الشريحة. حدّث القائمة قبل المحاولة.</Notice>:p.status==='invalid'||p.status==='failed'?<Notice error>تعذر الحفظ. تحقق من الروابط والوجهة والتواريخ والصلاحيات.</Notice>:null}
 {failed?<Notice error>تعذر تحميل المحتوى. تحقق من تطبيق ترحيل قاعدة البيانات.</Notice>:<>{p.visibility&&!stateTarget&&<Notice error>الشريحة غير متاحة في هذه الصفحة.</Notice>}{stateTarget&&!formMode&&<RouteDialog title={stateTarget.active?'إيقاف النشر':'إعادة النشر'} closeHref={listHref+'page='+page}><form action={changeBannerState} className="grid gap-3"><input type="hidden" name="id" value={stateTarget.id}/><input type="hidden" name="expected" value={String(stateTarget.active)}/><p className="font-bold">{stateTarget.title}</p><Notice>{stateTarget.active?'ستختفي الشريحة من المتجر دون حذفها.':'سيُستأنف النشر وفق تاريخ البداية والنهاية والمنطقة المحددة.'}</Notice><label className="flex items-center gap-2"><Checkbox name="confirmed" value="yes" required/>أؤكد تغيير حالة النشر.</label><SubmitButton>تأكيد</SubmitButton></form></RouteDialog>}{formMode&&<RouteDialog title={b?'تعديل الشريحة':'إضافة شريحة'} closeHref={listHref+'page='+page}><form action={saveBanner} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="id" value={b?.id??''}/>
 <label>العنوان<Input name="title" defaultValue={b?.title??''} required maxLength={100}/></label><label>الوصف المختصر<Input name="subtitle" defaultValue={b?.subtitle??''} maxLength={240}/></label>
 <MediaField name="image_url" label="صورة الموبايل" folder="banners" initial={b?.image_url??''} required/><MediaField name="desktop_image_url" label="صورة الويب (اختياري)" folder="banners" initial={b?.desktop_image_url??''}/>
 <label>نوع الوجهة<Select name="target_kind" defaultValue={b?.target_kind??'none'}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</Select></label><label>نص الزر<Input name="cta" defaultValue={b?.cta??''} maxLength={40} placeholder="تسوّق الآن"/></label>
 {selectTarget('product_id','المنتج (لوجهة منتج فقط)',products.data??[],b?.product_id)}{selectTarget('category_id','التصنيف (لوجهة تصنيف فقط)',categories.data??[],b?.category_id)}
 {selectTarget('region_id','المنطقة (فارغ = كل المناطق)',regions.data??[],b?.region_id)}<label>ترتيب الظهور<Input name="sort_order" type="number" min={0} max={100000} required defaultValue={b?.sort_order??0}/></label>
 <label>بداية النشر — توقيت اليمن<Input name="starts_at" type="datetime-local" defaultValue={local(b?.starts_at)}/></label><label>نهاية النشر — توقيت اليمن<Input name="ends_at" type="datetime-local" defaultValue={local(b?.ends_at)}/></label>
 <label>الحالة<Select name="active" defaultValue={String(b?.active??false)}><option value="false">مسودة / إيقاف النشر</option><option value="true">مفعّل</option></Select></label><SubmitButton className="sm:col-span-2">حفظ الشريحة</SubmitButton></form>{b&&<div className="rounded-xl border border-[var(--border)] overflow-hidden max-w-lg"><img src={b.image_url} alt={b.title} className="w-full aspect-[16/7] object-cover" referrerPolicy="no-referrer"/><div className="p-3"><strong>{b.title}</strong><p>{b.subtitle}</p></div></div>}</RouteDialog>}<Card className="grid gap-4"><nav aria-label="حالة النشر" className="flex flex-wrap gap-2">{[['','الكل'],['true','مفعّل أو مجدول'],['false','مسودة أو متوقف']].map(([v,label])=><Button key={label} asChild variant={filter===v?'default':'outline'}><Link href={v?'/content?active='+v:'/content'}>{label}</Link></Button>)}</nav><div className="staff-mobile-records" aria-label="شرائح الرئيسية">{(rows.success?rows.data.slice(0,30):[]).map(row=><article key={row.id} className="staff-mobile-record"><img src={row.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-full aspect-[16/7] rounded-lg object-cover"/><div className="flex flex-wrap justify-between items-center gap-2"><strong>{row.title}</strong><Badge tone={visible(row)==='مفعّل'?'success':'neutral'}>{visible(row)}</Badge></div><dl><dt>الوجهة</dt><dd>{kinds[row.target_kind]}</dd><dt>الترتيب</dt><dd>{row.sort_order}</dd></dl><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={listHref+'page='+page+'&edit='+row.id}>تعديل الشريحة</Link></Button>{stateAction(row)}<RemoveRecord label="حذف الشريحة" record={row.title} description="إزالة إعداد الشريحة نهائياً دون حذف ملفات الصور." blocked={row.active?'أوقف نشر الشريحة أولاً.':undefined} action={deleteBanner} fields={{id:row.id,expected_title:row.title}}/></div></article>)}</div><div className="staff-wide-table"><Table label="شرائح الرئيسية"><thead><tr><th>الشريحة</th><th>الوجهة</th><th>الترتيب</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{(rows.success?rows.data.slice(0,30):[]).map(row=><tr key={row.id}><td><div className="flex items-center gap-3"><img src={row.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-24 h-12 rounded-lg object-cover"/><strong>{row.title}</strong></div></td><td>{kinds[row.target_kind]}</td><td>{row.sort_order}</td><td><Badge tone={visible(row)==='مفعّل'?'success':'neutral'}>{visible(row)}</Badge></td><td><div className="flex flex-wrap gap-1"><Button asChild variant="outline"><Link href={listHref+'page='+page+'&edit='+row.id}>تعديل</Link></Button>{stateAction(row)}<RemoveRecord label="حذف الشريحة" record={row.title} description="إزالة إعداد الشريحة نهائياً دون حذف ملفات الصور." blocked={row.active?'أوقف نشر الشريحة أولاً.':undefined} action={deleteBanner} fields={{id:row.id,expected_title:row.title}}/></div></td></tr>)}</tbody></Table></div>{rows.success&&!rows.data.length&&<p className="text-center py-8">لا توجد شرائح بعد. أضف أول إعلان.</p>}<PagePagination page={page} previousHref={page>0?listHref+'page='+(page-1):undefined} nextHref={rows.success&&rows.data.length>30?listHref+'page='+(page+1):undefined}/></Card></>}
 </>;
}
