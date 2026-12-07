import {Suspense} from 'react';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {ModuleLoading} from '../../../components/module-loading';
import {Card} from '../../../components/ui/card';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {loadPurchasePlans} from '@overback/api';
import {PlanForm} from './plan-form';
import {decidePlan} from './actions';
export const dynamic='force-dynamic';
const path='/inventory/purchase-plans';
const labels={draft:'مسودة',approved:'معتمد للتخطيط',cancelled:'ملغى'} as const;
export default async function PurchasePlans({searchParams}:{searchParams:Promise<{new?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_PURCHASE_PLANS_ENABLED!=='true')redirect('/inventory');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 return <AdminShell title="أوامر الشراء" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} inventory active="inventory"><nav className="module-tabs"><Button asChild variant="outline"><Link href="/inventory">المخزون</Link></Button><Button asChild><Link href={p.new==='1'?path:path+'?new=1'}>{p.new==='1'?'عرض الأوامر':'أمر شراء جديد'}</Link></Button></nav><Notice>أمر الشراء هنا للتخطيط والموافقة الداخلية فقط. لا يتم إرساله إلى المورد أو ترحيل المخزون أو الحسابات تلقائيًا.</Notice>{p.result&&<Notice error={p.result!=='saved'}>{p.result==='saved'?'تم الحفظ.':p.result==='stale'?'تغيرت حالة الأمر.':'تعذر الحفظ. تحقق من المدخلات والصلاحيات.'}</Notice>}<Suspense key={String(p.new)+':'+page} fallback={<ModuleLoading/>}>{p.new==='1'?<NewPlan client={client}/>:<List client={client} page={page} approve={access.role==='owner'||access.role==='admin'}/>}</Suspense></AdminShell>;
}
async function NewPlan({client}:{client:Awaited<ReturnType<typeof serverAuth>>}){
 const [s,v]=await Promise.all([client.from('inventory_suppliers').select('id,name_ar').eq('active',true).order('name_ar').limit(1000),client.from('catalog_variants').select('id,name_ar,sku').order('sku').limit(1000)]);
 if(s.error||v.error)return <Notice error>تعذر تحميل الموردين والمنتجات.</Notice>;
 if(!s.data?.length||!v.data?.length)return <Notice>أضف موردًا نشطًا ومتغيرًا أولًا.</Notice>;
 return <Card><PlanForm id={randomUUID()} suppliers={s.data.map(r=>({id:r.id,name:r.name_ar}))} variants={v.data.map(r=>({id:r.id,name:r.name_ar+' · '+r.sku}))}/></Card>;
}
async function List({client,page,approve}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number;approve:boolean}){
 const data=await loadPurchasePlans(client,page).catch(()=>null);if(!data)return <Notice error>تعذر تحميل الأوامر.</Notice>;
 return <><div className="grid gap-3">{data.rows.map(r=><Card key={r.id} className="grid gap-2"><h2 className="font-bold">{r.supplier_name} · {labels[r.status]}</h2><p>{r.note}</p><p>التكلفة المتوقعة: <bdi>{r.total_yer}</bdi> ر.ي</p>{r.lines.map(l=><p key={l.variant_id}>{l.name_ar} · <bdi>{l.sku}</bdi> · <bdi>{l.quantity} × {l.unit_cost_yer}</bdi></p>)}{approve&&r.status==='draft'&&<form action={decidePlan} className="grid gap-2"><input type="hidden" name="id" value={r.id}/><label>ملاحظة القرار<Input name="note" required minLength={3} maxLength={500}/></label><div className="flex flex-wrap gap-2"><Button type="submit" name="decision" value="approved" pendingLabel="جارٍ الاعتماد…">اعتماد</Button><Button type="submit" name="decision" value="cancelled" variant="outline" pendingLabel="جارٍ الإلغاء…">إلغاء</Button></div></form>}</Card>)}</div>{!data.rows.length&&<Card>لا توجد أوامر شراء في هذه الصفحة.</Card>}<div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={path+'?page='+(page-1)}>السابق</Link></Button>}{data.more&&<Button asChild variant="outline"><Link href={path+'?page='+(page+1)}>التالي</Link></Button>}</div></>;
}
