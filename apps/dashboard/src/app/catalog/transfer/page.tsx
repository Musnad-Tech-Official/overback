import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../../components/ui/disclosure';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {ArrowRight,Download,Upload} from 'lucide-react';
import {Button} from '../../../components/ui/button';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {ImportForm} from './import-form';
export const dynamic='force-dynamic';
export default async function CatalogTransfer({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,4}$/.test(p.page??'')?Number(p.page):0;
 const [categories,products]=await Promise.all([client.from('catalog_categories').select('id,name_ar,active').order('name_ar').limit(1000),client.from('catalog_products').select('id').order('id').range(page*30,page*30+30)]);
 const href=(n:number)=>'/catalog/transfer?page='+n;
 return <AdminShell title="استيراد وتصدير الكتالوج" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="catalog" activeSection="products">
 <PageToolbar title="استيراد وتصدير المنتجات" description="إدارة ملفات الكتالوج دون تعديل البيانات التاريخية."><Button asChild size="sm" variant="outline"><Link href="/catalog?section=products"><ArrowRight aria-hidden="true"/>المنتجات</Link></Button></PageToolbar>
 <Card><CardHeader><CardTitle className="flex items-center gap-2"><Download className="size-5" aria-hidden="true"/>تصدير الكتالوج</CardTitle><CardDescription>تنزيل نسخة من سجلات الصفحة المحددة.</CardDescription></CardHeader><Notice>لقطة JSON للمنتجات والمتغيرات والأسعار الموجودة (30 منتجاً لكل صفحة). ليست نسخة احتياطية مالية أو ملف استيراد مباشر.</Notice>{products.error?<Notice error>تعذر تحميل الصفحة.</Notice>:<><p>الصفحة {page+1} · {Math.min(products.data?.length??0,30)} منتج</p><Button asChild><a href={'/catalog/transfer/export?page='+page} download><Download aria-hidden="true"/>تنزيل JSON</a></Button><PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={(products.data?.length??0)>30&&page<9999?href(page+1):undefined}/></>}</Card>
 <Card><CardHeader><CardTitle className="flex items-center gap-2"><Upload className="size-5" aria-hidden="true"/>استيراد منتجات جديدة</CardTitle><CardDescription>معاينة البيانات والتحقق منها قبل إنشاء المسودات.</CardDescription></CardHeader><Notice>حتى 30 منتجاً و100 متغير في الدفعة. جميع المنتجات والمتغيرات الجديدة غير نشطة. لا أسعار أو مخزون أو استبدال للبيانات الحالية. تكرار SKU أو الباركود يرفض الدفعة بالكامل.</Notice>
 {process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED==='true'&&<Disclosure><DisclosureTrigger>مثال منتج بخصائص مخصصة</DisclosureTrigger><DisclosureContent><p>أسماء الخيارات مشتقة من الخصائص بالترتيب نفسه. لا تخلط الخصائص الثابتة والمخصصة داخل منتج واحد. حتى 50 خياراً مخصصاً للمنتج.</p><pre dir="ltr" className="overflow-x-auto whitespace-pre-wrap">{JSON.stringify([{category_id:'<category-id>',name_ar:'منتج',description:'',variants:[{name_ar:'النكهة: فراولة',sku:'CUSTOM-NEW-1',barcode:null,custom_attributes:[{name:'النكهة',value:'فراولة'}]}]}],null,2)}</pre></DisclosureContent></Disclosure>}
 <Disclosure><DisclosureTrigger>تنسيق الملف ومعرفات التصنيفات</DisclosureTrigger><DisclosureContent><pre className="overflow-x-auto whitespace-pre-wrap" dir="ltr">{JSON.stringify([{category_id:'<category-id>',name_ar:'<name>',description:'',variants:[{name_ar:'<variant-name>',sku:'<unique-sku>',barcode:null,...(process.env.OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true'?{color_ar:null,size_ar:null,capacity_ar:null,material_ar:null}:{})}]}],null,2)}</pre>{categories.error?<Notice error>تعذر تحميل التصنيفات.</Notice>:(categories.data??[]).map(c=><p key={c.id}>{c.name_ar} {c.active?'':' (غير نشط)'}: <bdi>{c.id}</bdi></p>)}</DisclosureContent></Disclosure>
 {p.result==='saved'?<Notice>تم إنشاء المسودات.</Notice>:p.result?<Notice error>تعذر الاستيراد. راجع الرموز والبيانات قبل إعادة المحاولة.</Notice>:null}{process.env.OVERBACK_CATALOG_IMPORT_ENABLED==='true'?<ImportForm custom={process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED==='true'}/>:<Notice>الاستيراد غير مفعّل حتى تأهيل ترحيل قاعدة البيانات.</Notice>}</Card>
 </AdminShell>;
}
