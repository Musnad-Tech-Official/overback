import {Checkbox} from '../../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {MarketingNavigation} from '../../../components/workspace-navigation';
import {PageToolbar} from '../../../components/page-toolbar';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {manageHomeProductSections} from '@overback/api';
import {saveHomeSection} from './actions';
import {RemoveRecord} from '../../../components/remove-record';
import {HomeSectionSource} from './home-section-source';
export const dynamic='force-dynamic';
const local=(v:string|null|undefined)=>v?new Date(Date.parse(v)+3*3600000).toISOString().slice(0,16):'';
export default async function HomeSectionsPage({searchParams}:{searchParams:Promise<{slot?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_HOME_SECTIONS_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const extended=process.env.OVERBACK_HOME_SECTIONS_V2_ENABLED==='true';
 const p=await searchParams,slot=/^[1-8]$/.test(p.slot??'')?Number(p.slot):1;
 return <AdminShell title="أقسام منتجات الرئيسية" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="content">
 <MarketingNavigation active="sections"/><PageToolbar title="أقسام منتجات الرئيسية" description="رتّب الأقسام وحدد المنتجات التي تظهر للعملاء."/><Suspense key={slot+':'+(p.result??'')} fallback={<ModuleLoading/>}><Sections client={client} userId={access.userId} slot={slot} result={p.result} extended={extended}/></Suspense></AdminShell>;
}
async function Sections({client,userId,slot,result,extended}:{client:Awaited<ReturnType<typeof serverAuth>>;userId:string;slot:number;result?:string;extended:boolean}){
 const [rows,categories,regions]=await Promise.all([manageHomeProductSections(client,userId,'list').catch(()=>null),client.from('catalog_categories').select('id,name_ar,active').order('name_ar').limit(1000),client.from('pricing_regions').select('id,name_ar,active').order('name_ar').limit(1000)]),row=rows?.find(r=>r.slot===slot);
 const productChoices=extended&&row?.product_ids?.length?await client.from('catalog_products').select('id,name_ar,active').in('id',row.product_ids):null;
 const versions=<><input type="hidden" name="slot" value={slot}/><input type="hidden" name="revision" value={row?.revision??''}/></>;
 return <>
 <Notice>حتى ثمانية أقسام حسب ترتيب الخانة. تُعرض المنتجات بأسعار المنطقة والعملة الحالية. الأقسام الفارغة أو غير المنشورة لا تظهر للعميل.{extended?' اختر مصدر المنتجات وطريقة العرض والعنوان وعدد العناصر.':''}</Notice>
 <nav className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="ترتيب الأقسام">{Array.from({length:8},(_,i)=>i+1).map(n=>{const section=rows?.find(x=>x.slot===n);return <Button asChild key={n} variant={n===slot?'secondary':'outline'} className="h-auto min-h-16 justify-start whitespace-normal text-start"><Link href={'/content/sections?slot='+n} aria-current={n===slot?'page':undefined}><div className="min-w-0 grid gap-1"><span className="text-xs text-muted-foreground">الخانة {n}</span><strong className="break-words">{section?.title??'فارغ'}</strong><Badge tone={section?.active?'success':'neutral'}>{section?.active?'مفعّل':section?'غير منشور':'فارغ'}</Badge></div></Link></Button>})}</nav>
 {result==='saved'?<Notice>تم حفظ القسم.</Notice>:result?<Notice error>تعذر الحفظ. تحقق من النسخة والتصنيف والمنطقة والتواريخ.</Notice>:null}
 {rows===null||categories.error||regions.error||productChoices?.error?<Notice error>تعذر تحميل الأقسام والكتالوج.</Notice>:<Card className="grid gap-4">
 <CardHeader><CardTitle>القسم رقم {slot}</CardTitle><CardDescription>اختر المصدر والإعدادات ثم احفظ القسم.</CardDescription></CardHeader>
 <form action={saveHomeSection} key={slot+':'+(row?.revision??'new')} className="grid gap-3">{versions}<input type="hidden" name="action" value="save"/>
 <label>عنوان القسم<Input name="title" required maxLength={100} defaultValue={row?.title??''}/></label>
 {extended?<HomeSectionSource row={row} categories={categories.data??[]} products={productChoices?.data??[]}/>:<label>التصنيف<Select name="category" aria-label="التصنيف" required defaultValue={row?.category_id??''}><option value="">اختر التصنيف</option>{categories.data?.map(c=><option key={c.id} value={c.id}>{c.name_ar}{!c.active?' (غير نشط)':''}</option>)}</Select></label>}
 <label>المنطقة<Select name="region" aria-label="المنطقة" defaultValue={row?.region_id??''}><option value="">كل المناطق</option>{regions.data?.map(r=><option key={r.id} value={r.id}>{r.name_ar}{!r.active?' (غير نشطة)':''}</option>)}</Select></label>
 <label>المنتجات<Select name="stock" aria-label="المنتجات" defaultValue={String(row?.in_stock_only??true)}><option value="true">المتوفر فقط</option><option value="false">كل المنتجات المؤهلة</option></Select></label>
 <label>حالة النشر<Select name="active" aria-label="حالة النشر" defaultValue={String(row?.active??false)}><option value="false">غير منشور</option><option value="true">مفعّل</option></Select></label>
 <label>بدء النشر بتوقيت اليمن<Input name="starts" type="datetime-local" defaultValue={local(row?.starts_at)}/></label>
 <label>انتهاء النشر بتوقيت اليمن<Input name="ends" type="datetime-local" defaultValue={local(row?.ends_at)}/></label>
 <label><Checkbox name="confirmed" value="yes" required/> أؤكد إعدادات القسم وحالة النشر.</label><Button type="submit">حفظ القسم</Button></form>
 {row&&<RemoveRecord label="حذف القسم" record={row.title} description="إزالة إعداد القسم من الصفحة الرئيسية دون حذف المنتجات." blocked={row.active?"أوقف نشر القسم أولاً.":undefined} action={saveHomeSection} fields={{slot:String(slot),revision:row.revision,action:"remove"}}/>}
 </Card>}
 </>;
}
