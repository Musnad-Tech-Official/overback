import {Checkbox} from '../../../components/ui/checkbox';
import Form from 'next/form';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {Card} from '../../../components/ui/card';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {SubmitButton} from '../../../components/ui/submit-button';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {idSchema,wholeYER} from '@overback/validation';
import {saveBulkPrices} from './actions';
export const dynamic='force-dynamic';
export default async function BulkPricesPage({searchParams}:{searchParams:Promise<{region?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_BULK_PRICES_ENABLED!=='true')redirect('/catalog?section=prices');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const p=await searchParams,region=idSchema.safeParse(p.region),page=/^\d{1,4}$/.test(p.page??'')?Number(p.page):0;
 const [regions,prices]=await Promise.all([client.from('pricing_regions').select('id,name_ar,active').order('name_ar'),region.success?client.from('catalog_prices').select('variant_id,price_yer:price_yer::text,active,catalog_variants(name_ar,sku,catalog_products(name_ar))').eq('region_id',region.data).order('variant_id').range(page*50,page*50+50):Promise.resolve({data:[],error:null})]);
 const selected=region.success&&regions.data?.some(r=>r.id===region.data);
 const failed=!!regions.error||!!prices.error,rows=(prices.data??[]).slice(0,50);
 const valid=rows.every(r=>idSchema.safeParse(r.variant_id).success&&wholeYER.safeParse(String(r.price_yer)).success);
 const href=(n:number)=>'/catalog/bulk-prices?region='+(region.success?region.data:'')+'&page='+n;
 return <AdminShell title="تعديل أسعار المنطقة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="catalog" activeSection="prices">
 <Button asChild variant="outline"><Link href="/catalog?section=prices">أسعار البيع</Link></Button>
 <Card><Notice>تعديل الأسعار الموجودة فقط بالريال اليمني. لا يغير سعر الصرف أو حالة النشاط أو أسعار المناطق الأخرى. تحفظ التغييرات دفعة واحدة، وترفض إذا تغير أي سعر منذ تحميل الصفحة.</Notice>
 <Form action="/catalog/bulk-prices" prefetch={false} className="grid gap-3"><label>منطقة التسعير<Select name="region" defaultValue={region.success?region.data:''} required><option value="" disabled>اختر منطقة</option>{(regions.data??[]).map(r=><option key={r.id} value={r.id}>{r.name_ar}{r.active?'':' (غير نشطة)'}</option>)}</Select></label><Button type="submit">عرض الأسعار</Button></Form></Card>
 {p.result==='saved'?<Notice>تم حفظ الأسعار المعدلة.</Notice>:p.result?<Notice error>لم يتم الحفظ. تحقق من الأسعار أو أعد تحميل الصفحة عند وجود تعديل متزامن.</Notice>:null}
 {failed||!valid?<Notice error>تعذر تحميل الأسعار الصحيحة.</Notice>:selected?<Card className="grid gap-3">{!rows.length?<p>لا توجد أسعار في هذه الصفحة.</p>:<form action={saveBulkPrices} className="grid gap-3"><input type="hidden" name="region" value={region.success?region.data:''}/><input type="hidden" name="page" value={page}/>{rows.map(r=>{const one=(x:unknown):Record<string,unknown>|null=>{const y=Array.isArray(x)?x[0]:x;return y&&typeof y==='object'?y as Record<string,unknown>:null};const v=one(r.catalog_variants),product=one(v?.catalog_products);return <div key={r.variant_id} className="staff-mobile-record"><strong>{String(product?.name_ar??'')} — {String(v?.name_ar??r.variant_id)}</strong><p><bdi>{String(v?.sku??r.variant_id)}</bdi> · {r.active?'نشط':'غير نشط'}</p><input type="hidden" name="variant_id" value={r.variant_id}/><input type="hidden" name={'expected_'+r.variant_id} value={String(r.price_yer)}/><label>السعر بالريال اليمني<Input name={'price_'+r.variant_id} defaultValue={String(r.price_yer)} inputMode="numeric" maxLength={12} required dir="ltr"/></label></div>})}<label className="operation-check"><Checkbox name="confirmed" value="yes" required/> راجعت أسعار هذه المنطقة.</label><SubmitButton>حفظ التغييرات</SubmitButton></form>}<div className="operation-pagination">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{(prices.data?.length??0)>50&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div></Card>:<Notice>اختر المنطقة لعرض أسعارها.</Notice>}
 </AdminShell>;
}
