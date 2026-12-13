import {redirect} from 'next/navigation';
import Link from '../../../../components/ui/pending-link';
import {AdminShell} from '../../../../components/admin-shell';
import {Button} from '../../../../components/ui/button';
import {Card} from '../../../../components/ui/card';
import {Badge} from '../../../../components/ui/badge';
import {Notice} from '../../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../lib/staff-access';
import {canManageCatalog,validId} from '../../../../lib/catalog-admin';
import {PriceMatrix} from './price-matrix';
export const dynamic='force-dynamic';
const list='/catalog?section=products';
const value=(v:unknown)=>String(v??'');
export default async function ProductWorkspace({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string;status?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_PRODUCT_LIFECYCLE_ENABLED!=='true')redirect(list);
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 const {id}=await params,p=await searchParams;if(!validId(id))redirect(list);
 const page=/^\d{1,4}$/.test(p.page??'')?Number(p.page):0,href='/catalog/products/'+id,scope='&workspace='+id;
 const [product,variants]=await Promise.all([client.from('catalog_products').select('*').eq('id',id).maybeSingle(),client.from('catalog_variants').select('*').eq('product_id',id).order('id').range(page*20,page*20+20)]);
 const row=product.data,options=(variants.data??[]).slice(0,20),ids=options.map(v=>v.id);
 const empty={data:[],error:null};
 const [category,prices,stock]=await Promise.all([row?client.from('catalog_categories').select('id,name_ar,active').eq('id',row.category_id).maybeSingle():Promise.resolve({data:null,error:null}),ids.length?client.from('catalog_prices').select('variant_id,region_id,price_yer,active,pricing_regions(name_ar,active)').in('variant_id',ids).order('variant_id').order('region_id').limit(501):Promise.resolve(empty),ids.length?client.from('inventory_balances').select('variant_id,quantity').in('variant_id',ids):Promise.resolve(empty)]);
 const matrixEnabled=process.env.OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED==='true';
 const matrixRegions=matrixEnabled?await client.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar').limit(201):empty;
 const failure=product.error||variants.error||category.error||prices.error||stock.error;
 const archived=!!row?.archived_at,editable=!!row&&!archived&&!failure;
 const statusMessages:Record<string,string>={'prices-saved':'تم حفظ الأسعار دفعة واحدة.','no-price-changes':'لم تتغير الأسعار.','price-conflict':'تغير سعر أو حالة سعر منذ تحميل الصفحة. راجع الأسعار الحالية قبل المحاولة.',saved:'تم الحفظ.',invalid:'تحقق من الحقول المطلوبة.',failed:'تعذر تأكيد الحفظ. راجع البيانات قبل إعادة المحاولة.','duplicate-code':'الرمز مستخدم بالفعل. اختر رمزاً آخر.'};
 const detailUrl=(section:string,query:string)=>'/catalog?section='+section+query+scope;
 return <AdminShell title="إدارة المنتج" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="catalog" activeSection="products">
 <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={list}>كل المنتجات</Link></Button>{editable&&<Button asChild variant="outline"><Link href={detailUrl('products','&edit='+id)}>تعديل معلومات المنتج</Link></Button>}</div>
 {p.status&&Object.hasOwn(statusMessages,p.status)&&<Notice error={!['saved','prices-saved','no-price-changes'].includes(p.status)}>{statusMessages[p.status]}</Notice>}
 {failure?<Notice error>تعذر تحميل معلومات المنتج. <Link href={href}>إعادة المحاولة</Link></Notice>:!row?<Notice error>المنتج غير موجود أو غير متاح.</Notice>:<>
 <Card className="grid gap-3"><div className="flex items-start gap-3"><div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">{value(row.image_url).startsWith('https://')?<img src={value(row.image_url)} alt="" className="size-full object-contain" referrerPolicy="no-referrer"/>:<span>لا توجد صورة</span>}</div><div className="min-w-0 flex-1 grid gap-1"><h2 className="text-xl font-bold break-words">{row.name_ar}</h2><p className="text-sm text-[var(--muted)]">{category.data?.name_ar??'تصنيف غير متاح'}</p><div><Badge tone={row.active?'success':'neutral'}>{archived?'مؤرشف':row.active?'منشور':'غير منشور'}</Badge></div></div></div>{row.description&&<p className="whitespace-pre-wrap text-sm break-words">{row.description}</p>}{archived?<Notice>استعد المنتج من الأرشيف قبل تعديله.</Notice>:!row.active&&<Notice>المنتج غير منشور. جهّز خياراً نشطاً وسعراً في منطقة نشطة، ثم انشره من قائمة المنتجات.</Notice>}</Card>
 <Card className="grid gap-4"><div className="flex flex-wrap justify-between gap-2 items-center"><div><h2 className="font-bold text-lg">الخيارات والأسعار والمخزون</h2><p className="text-sm text-[var(--muted)]">كل خيار وحدة بيع مستقلة. للمنتج البسيط يكفي خيار قياسي واحد.</p></div>{editable&&<Button asChild><Link href={detailUrl('variants','&product='+id+'&new=1')}>إضافة خيار</Link></Button>}</div>
 {!options.length?<Notice>{page?'لا توجد خيارات في هذه الصفحة.':'أضف الخيار الأول، ثم حدد سعره ومخزونه.'}</Notice>:options.map(v=>{const lines=(prices.data??[]).filter(x=>x.variant_id===v.id),balance=stock.data?.find(x=>x.variant_id===v.id);return <section key={v.id} className="grid gap-3 rounded-xl border border-[var(--border)] p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold">{v.name_ar}</h3><p className="text-xs text-[var(--muted)]"><bdi>{v.sku}</bdi>{v.barcode?' · '+v.barcode:''}</p></div><Badge tone={v.active?'success':'neutral'}>{v.active?'نشط':'غير نشط'}</Badge></div><div className="flex items-center justify-between gap-2 text-sm"><span>إجمالي المخزون المسجل (ليس المتاح للبيع)</span><strong>{balance?value(balance.quantity):'0'}</strong></div><div className="grid gap-2"><h4 className="text-sm font-bold">أسعار المناطق</h4>{lines.length?lines.map(pr=>{const region=Array.isArray(pr.pricing_regions)?pr.pricing_regions[0]:pr.pricing_regions;return <div key={pr.region_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg)] p-2"><span>{region?.name_ar??'منطقة'}{!region?.active||!pr.active?' · غير نشط':''}</span><strong><bdi>{Number(pr.price_yer).toLocaleString('en-US')}</bdi> ر.ي</strong>{editable&&<Button asChild variant="ghost"><Link href={detailUrl('prices','&variant='+v.id+'&edit='+v.id+':'+pr.region_id)}>تعديل السعر</Link></Button>}</div>}):<p className="text-sm text-[var(--muted)]">لم يُحدد سعر بعد.</p>}</div>{editable&&<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={detailUrl('variants','&product='+id+'&edit='+v.id)}>تعديل الخيار</Link></Button><Button asChild variant="outline"><Link href={detailUrl('prices','&variant='+v.id+'&new=1')}>إضافة سعر</Link></Button><Button asChild variant="ghost"><Link href={detailUrl('prices','&variant='+v.id)}>كل الأسعار</Link></Button></div>}</section>})}
 {(prices.data?.length??0)>500&&<Notice>بعض الأسعار خارج حد العرض هنا. افتح كل أسعار الخيار لمراجعتها.</Notice>}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href+'?page='+(page-1)}>السابق</Link></Button>}{(variants.data?.length??0)>20&&<Button asChild variant="outline"><Link href={href+'?page='+(page+1)}>التالي</Link></Button>}</div>
 </Card>
 {matrixEnabled&&editable&&options.length>0&&<Card className="grid gap-3"><h2 className="font-bold text-lg">مصفوفة الأسعار</h2>{matrixRegions.error?<Notice error>تعذر تحميل المناطق.</Notice>:!matrixRegions.data?.length?<Notice>أضف منطقة تسعير نشطة أولاً.</Notice>:options.length*matrixRegions.data.length>200||(prices.data?.length??0)>500?<Notice>عدد الخانات يتجاوز حد التعديل الآمن. استخدم إدارة الأسعار الفردية.</Notice>:<PriceMatrix key={JSON.stringify([page,prices.data,matrixRegions.data])} product={id} page={page} variants={options.map(v=>({id:String(v.id),name:String(v.name_ar)}))} regions={matrixRegions.data.map(r=>({id:String(r.id),name:String(r.name_ar)}))} prices={(prices.data??[]).map(pr=>({variant_id:String(pr.variant_id),region_id:String(pr.region_id),price_yer:String(pr.price_yer),active:pr.active===true}))}/>}</Card>}</>}
 </AdminShell>;
}
