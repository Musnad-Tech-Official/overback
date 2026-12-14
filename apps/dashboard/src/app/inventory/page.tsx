import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../components/ui/disclosure';
import {Checkbox} from '../../components/ui/checkbox';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import {randomUUID} from 'node:crypto';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Card} from '../../components/ui/card';
import {RouteDialog} from '../../components/route-dialog';
import {SubmitButton} from '../../components/ui/submit-button';
import {Notice} from '../../components/ui/notice';
import {Table} from '../../components/ui/table';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {canManageInventory,inventoryTabs,inventoryTab,type InventoryTab} from '../../lib/inventory-admin';
import {saveSupplier,postCount,changeSupplierState} from './actions';
import {RemoveRecord} from '../../components/remove-record';
import {ReceiptForm} from './receipt-form';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
const isRow=(v:unknown):v is Row=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const s=(r:Row,k:string)=>String(r[k]??'');
const titles:Record<InventoryTab,string>={balances:'أرصدة المخزون',suppliers:'الموردون',receipts:'استلام المشتريات',lots:'الدفعات والجرد والتالف',movements:'سجل الحركات'};
const tables:Record<InventoryTab,string>={balances:'inventory_balances',suppliers:'inventory_suppliers',receipts:'purchase_receipts',lots:'inventory_lots',movements:'inventory_movements'};
const messages:Record<string,string>={saved:'تم حفظ العملية بنجاح.','supplier-state-saved':'تم تحديث حالة المورد.','supplier-state-stale':'تغيرت حالة المورد. حدّث القائمة قبل المحاولة.',invalid:'تحقق من الحقول المطلوبة والكميات والتكلفة.',failed:'تعذر تأكيد حفظ العملية. راجع سجل الحركات أو الاستلامات قبل إعادة المحاولة.',unchanged:'الكمية الفعلية مطابقة للرصيد؛ لم تسجل حركة مخزنية.','request-conflict':'سبق استخدام رقم العملية ببيانات مختلفة. راجع السجل قبل إنشاء عملية جديدة.','record-unavailable':'المورد أو المتغير غير متاح. حدّث البيانات قبل الاستلام.','invalid-damage':'كمية التالف يجب أن تنقص الرصيد الفعلي.','stock-conflict':'تعارضت بيانات الدفعة أو الرصيد؛ راجع المطابقة قبل التعديل.',duplicate:'رقم فاتورة المورد مسجل مسبقاً.',stale:'تغير رصيد الدفعة. أعد مراجعة الكمية قبل الحفظ.'};
const date=(value:string)=>value?new Intl.DateTimeFormat('ar-YE',{dateStyle:'short',timeZone:'Asia/Aden'}).format(new Date(value)):'—';
const number=(value:unknown)=>value==null?'—':String(value);
function SupplierForm({row}:{row?:Row}){
 return <form action={saveSupplier} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={row?s(row,'id'):''}/><label>اسم المورد<Input name="name_ar" required maxLength={160} defaultValue={row?s(row,'name_ar'):''}/></label><label>الهاتف<Input name="phone" maxLength={40} defaultValue={row?s(row,'phone'):''} dir="ltr"/></label><label>الملاحظات<Input name="notes" maxLength={2000} defaultValue={row?s(row,'notes'):''}/></label><label>الحالة<Select name="active" defaultValue={String(row?row.active===true:true)}><option value="true">نشط</option><option value="false">معطل</option></Select></label><SubmitButton className="sm:col-span-2">حفظ المورد</SubmitButton></form>;
}
export default async function InventoryPage({searchParams}:{searchParams:Promise<{tab?:string;page?:string;status?:string;new?:string;edit?:string;q?:string;active?:string;visibility?:string;variant?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 return <AdminShell title="المخزون والمشتريات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={['owner','admin'].includes(access.role)} inventory orders={["owner","admin"].includes(access.role)} active="inventory" activeSection={inventoryTab((await searchParams).tab)}><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams}:{client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof InventoryPage>[0]['searchParams']}){
 const params=await searchParams,tab=inventoryTab(params.tab),page=/^\d{1,5}$/.test(params.page??'')?Math.min(Number(params.page),10000):0;
 const sortKey=tab==='balances'?'variant_id':tab==='movements'?'id':tab==='receipts'||tab==='lots'?'received_at':'name_ar';
 const term=typeof params.q==='string'?params.q.trim().slice(0,100):'',stateFilter=params.active==='true'||params.active==='false'?params.active:'';
 const scoped=['balances','lots','movements'].includes(tab),receiptScope=tab==='receipts'&&params.new==='1';
 const requestedVariant=(scoped||receiptScope)&&params.variant!==undefined;
 const variantId=requestedVariant&&typeof params.variant==='string'&&idSchema.safeParse(params.variant).success?params.variant:'';
 const selectedResult=variantId?await client.from('catalog_variants').select('id,name_ar,sku,catalog_products!inner(name_ar)').eq('id',variantId).maybeSingle():null;
 const selectedRow=selectedResult?.data;
 const selectedProduct=selectedRow?.catalog_products;
 const selectedVariant=selectedRow&&isRow(selectedProduct)&&typeof selectedProduct.name_ar==='string'&&typeof selectedRow.name_ar==='string'&&typeof selectedRow.sku==='string'&&selectedRow.id===variantId?{id:variantId,name:selectedProduct.name_ar+' / '+selectedRow.name_ar+' · '+selectedRow.sku}:null;
 const invalidScope=requestedVariant&&(!selectedVariant||!!selectedResult?.error);
 const listHref='/inventory?tab='+tab+(term?'&q='+encodeURIComponent(term):'')+(stateFilter?'&active='+stateFilter:'')+(scoped&&variantId?'&variant='+encodeURIComponent(variantId):''),pageHref=(n:number)=>listHref+'&page='+n;
 let listing=client.from(tables[tab]).select('*').order(sortKey,{ascending:tab==='balances'||tab==='suppliers'});
 if(scoped&&variantId)listing=listing.eq('variant_id',variantId);
 if(sortKey!=='id'&&sortKey!=='variant_id')listing=listing.order('id',{ascending:true});
 if(tab==='suppliers'&&term)listing=listing.ilike('name_ar','%'+term.replace(/[%_\\]/g,'')+'%');
 if(tab==='suppliers'&&stateFilter)listing=listing.eq('active',stateFilter==='true');
 if(tab==='receipts'&&term)listing=listing.ilike('supplier_reference','%'+term.replace(/[%_\\]/g,'')+'%');
 // Resolve only IDs in the current page. Receipt selectors load on demand.
 const empty={data:[],error:null};
 const list=invalidScope?empty:await listing.range(page*50,page*50+50);
 const rows=(list.data??[]).filter(isRow).slice(0,50);
 const variantIds=[...new Set(rows.map(r=>s(r,'variant_id')).filter(Boolean))];
 const supplierIds=[...new Set(rows.map(r=>s(r,'supplier_id')).filter(Boolean))];
 const [supplierResult,variantResult]=await Promise.all([
  !list.error&&tab==='receipts'&&supplierIds.length?client.from('inventory_suppliers').select('id,name_ar,active').in('id',supplierIds):Promise.resolve(empty),
  !list.error&&['balances','lots','movements'].includes(tab)&&variantIds.length?client.from('catalog_variants').select('id,name_ar,sku,product_id,catalog_products(name_ar)').in('id',variantIds):Promise.resolve(empty)]);
 const fail=!!(list.error||supplierResult.error||variantResult.error);
 const variantRows=new Map((variantResult.data??[]).filter(isRow).map(r=>[s(r,'id'),r]));
 const supplierRows=new Map((supplierResult.data??[]).filter(isRow).map(r=>[s(r,'id'),r]));
 const variantName=(id:string)=>{const v=variantRows.get(id);if(!v)return id;return (isRow(v.catalog_products)?s(v.catalog_products,'name_ar')+' / ':'')+s(v,'name_ar')+' · '+s(v,'sku')};
 const supplierName=(id:string)=>{const r=supplierRows.get(id);return r?s(r,'name_ar'):id};
 const cells=(row:Row):string[]=>tab==='balances'?[variantName(s(row,'variant_id')),number(row.quantity),number(row.stock_value_yer),date(s(row,'updated_at'))]:tab==='receipts'?[s(row,'supplier_reference'),supplierName(s(row,'supplier_id')),number(row.total_yer),date(s(row,'received_at'))]:tab==='movements'?[variantName(s(row,'variant_id')),({receipt:'استلام',stocktake:'جرد',damage:'تالف',order_issue:'صرف طلب',order_return:'إرجاع طلب'} as Record<string,string>)[s(row,'kind')]??s(row,'kind'),number(row.quantity_delta),number(row.value_delta_yer),s(row,'reason'),date(s(row,'created_at'))]:[variantName(s(row,'variant_id')),s(row,'lot_code'),number(row.quantity),s(row,'expires_on')||'—'];
 const lotRequests=new Map(tab==='lots'?rows.map(r=>[s(r,'id'),randomUUID()]):[]);
 const lotCount=(r:Row,requestId:string)=><Disclosure className="inventory-count"><DisclosureTrigger className="cursor-pointer">تعديل بالجرد</DisclosureTrigger><DisclosureContent><form action={postCount} className="mt-3 grid gap-2"><input type="hidden" name="request_id" value={requestId}/><input type="hidden" name="lot_id" value={s(r,'id')}/><input type="hidden" name="expected_quantity" value={s(r,'quantity')}/><label>العملية<Select name="operation"><option value="stocktake">جرد فعلي</option><option value="damage">تالف</option></Select></label><label>الكمية الفعلية المتبقية<Input name="counted_quantity" defaultValue={s(r,'quantity')} inputMode="numeric" required maxLength={10}/></label><label>السبب<Input name="reason" required maxLength={500}/></label><Button type="submit">تأكيد الحركة</Button></form></DisclosureContent></Disclosure>;
 const creating=params.new==='1',editing=tab==='suppliers'&&typeof params.edit==='string'?rows.find(r=>r.id===params.edit):undefined,showForm=(tab==='suppliers'||tab==='receipts')&&(creating||!!editing);
 const stateTarget=tab==='suppliers'&&typeof params.visibility==='string'?rows.find(r=>r.id===params.visibility&&typeof r.active==='boolean'):undefined;
 const stateAction=(r:Row)=><RemoveRecord label={r.active===true?'إيقاف المورد':'إعادة التفعيل'} title={r.active===true?'إيقاف المورد':'إعادة تفعيل المورد'} kind={r.active===true?'disable':'enable'} record={s(r,'name_ar')} description={r.active===true?'سيتم إيقاف المورد عن الاستلام الجديد. تبقى فواتيره وأرصدته وحركاته السابقة محفوظة.':'سيصبح المورد متاحاً للعمليات الجديدة وفق صلاحيات النظام.'} action={changeSupplierState} fields={{id:s(r,'id'),expected:String(r.active)}} confirmationLabel="أؤكد تغيير حالة المورد." confirmLabel={r.active===true?'تأكيد الإيقاف':'تأكيد إعادة التفعيل'}/>;
 const headers=tab==='balances'?['المتغير','الكمية الفعلية','قيمة المخزون (ر.ي)','آخر تحديث']:tab==='receipts'?['المرجع','المورد','التكلفة (ر.ي)','الاستلام']:tab==='movements'?['المتغير','الحركة','الكمية','القيمة (ر.ي)','السبب','التاريخ']:['المتغير','الدفعة','الكمية','الصلاحية'];

 return <>
 <nav aria-label="أقسام المخزون" className="module-tabs">{inventoryTabs.map(t=><Button asChild key={t} variant={t===tab?'default':'outline'}><Link href={'/inventory?tab='+t} aria-current={t===tab?'page':undefined}>{titles[t]}</Link></Button>)}<Button asChild variant="outline"><Link href="/inventory/dispatch">تسليم واستلام الطلبات</Link></Button>{process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/inventory/alerts">تنبيهات المخزون</Link></Button>}{process.env.OVERBACK_INVENTORY_RECONCILIATION_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/inventory/reconciliation">مطابقة الأرصدة</Link></Button>}{process.env.OVERBACK_PURCHASE_PLANS_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/inventory/purchase-plans">أوامر الشراء</Link></Button>}{process.env.OVERBACK_RETURNS_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/returns">استلام المرتجعات</Link></Button>}</nav>
 {typeof params.status==='string'&&Object.hasOwn(messages,params.status)&&<Notice error={!['saved','supplier-state-saved','unchanged'].includes(params.status)}>{messages[params.status]}</Notice>}
 {invalidScope?<Notice error>الخيار المحدد غير متاح أو تعذر التحقق منه. <Link href={'/inventory?tab='+tab}>العودة إلى القائمة</Link></Notice>:fail?<Notice error>تعذر تحميل بيانات المخزون. تحقق من تفعيل الترحيل والاتصال.</Notice>:<>
 {scoped&&selectedVariant&&<Card className="flex flex-wrap gap-2"><strong>{selectedVariant.name}</strong><div className="flex flex-wrap gap-2">{(['balances','lots','movements'] as const).map(t=><Button key={t} asChild variant={tab===t?'default':'outline'}><Link href={'/inventory?tab='+t+'&variant='+selectedVariant.id}>{titles[t]}</Link></Button>)}<Button asChild variant="ghost"><Link href={'/inventory?tab='+tab}>إزالة تصفية الخيار</Link></Button></div></Card>}
 {tab==='suppliers'&&params.visibility&&!stateTarget&&<Notice error>المورد غير متاح في هذه الصفحة. حدّث القائمة.</Notice>}
 {stateTarget&&!showForm&&<RouteDialog title={stateTarget.active?'إيقاف المورد':'إعادة تفعيل المورد'} closeHref={pageHref(page)}><form action={changeSupplierState} className="grid gap-3"><input type="hidden" name="id" value={s(stateTarget,'id')}/><input type="hidden" name="expected" value={String(stateTarget.active)}/><p className="font-bold">{s(stateTarget,'name_ar')}</p><Notice>{stateTarget.active?'لن يكون المورد متاحاً للاستلام الجديد. تبقى فواتيره وأرصدته وحركاته السابقة محفوظة.':'سيصبح المورد متاحاً للاختيار في العمليات الجديدة حسب صلاحيات وحالة النظام.'}</Notice><label className="flex items-center gap-2"><Checkbox name="confirmed" value="yes" required/>أؤكد تغيير حالة المورد.</label><SubmitButton>{stateTarget.active?'تأكيد الإيقاف':'تأكيد إعادة التفعيل'}</SubmitButton></form></RouteDialog>}
 {tab==='suppliers'&&showForm&&<RouteDialog title={editing?'تعديل مورد':'إضافة مورد'} closeHref={pageHref(page)}><SupplierForm row={editing}/></RouteDialog>}
 {tab==='receipts'&&showForm&&<Card className="grid gap-4"><div className="flex justify-between items-center gap-3"><h2 className="text-lg font-bold">استلام جديد</h2><Button asChild variant="outline"><Link href="/inventory?tab=receipts">العودة للقائمة</Link></Button></div><ReceiptForm requestId={randomUUID()} initialVariant={selectedVariant}/></Card>}
 {(!showForm||tab==='suppliers')&&<Card className="grid gap-4"><div className="flex flex-wrap justify-between items-center gap-3"><h2 className="text-lg font-bold">{titles[tab]}</h2>{tab==='movements'&&<Button asChild variant="outline"><Link href="/inventory/movement-report">تقرير حركات المخزون</Link></Button>}{(tab==='suppliers'||tab==='receipts')&&<Button asChild><Link href={'/inventory?tab='+tab+'&new=1'}>{tab==='suppliers'?'+ إضافة مورد':'+ استلام جديد'}</Link></Button>}</div>
 {(tab==='suppliers'||tab==='receipts')&&<form action="/inventory" method="get" className="flex flex-wrap items-end gap-2"><input type="hidden" name="tab" value={tab}/><label className="min-w-36 flex-1 text-sm">{tab==='suppliers'?'اسم المورد':'مرجع الفاتورة'}<Input name="q" defaultValue={term} placeholder="بحث…" maxLength={100}/></label>{tab==='suppliers'&&<label className="text-sm">الحالة<Select name="active" defaultValue={stateFilter}><option value="">كل الحالات</option><option value="true">نشط</option><option value="false">غير نشط</option></Select></label>}<Button type="submit" variant="outline">بحث</Button>{(term||stateFilter)&&<Button asChild variant="ghost"><Link href={'/inventory?tab='+tab}>مسح البحث</Link></Button>}</form>}
 <div className="staff-mobile-records" aria-label={titles[tab]}>{rows.map(r=>{const supplier=tab==='suppliers',values=supplier?[s(r,'name_ar'),s(r,'phone')||'—',r.active===true?'نشط':'غير نشط']:cells(r),labels=supplier?['المورد','الهاتف','الحالة']:headers;return <article key={s(r,tab==='balances'?'variant_id':'id')} className="staff-mobile-record"><strong>{values[0]}</strong><dl>{values.slice(1).map((v,i)=><div className="inventory-record-field" key={i}><dt>{labels[i+1]}</dt><dd>{v||'—'}</dd></div>)}</dl>{supplier&&<div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href={pageHref(page)+'&edit='+encodeURIComponent(s(r,'id'))}>تعديل المورد</Link></Button>{stateAction(r)}</div>}{tab==='receipts'&&process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'&&<Button asChild variant="outline"><Link href={'/inventory/receipts/'+encodeURIComponent(s(r,'id'))}>عرض التفاصيل</Link></Button>}{tab==='lots'&&lotCount(r,lotRequests.get(s(r,'id'))!)}</article>})}</div>
 <div className="staff-wide-table">{tab==='suppliers'?<Table label="الموردون"><thead><tr><th>المورد</th><th>الهاتف</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{rows.map(r=><tr key={s(r,'id')}><td className="font-bold">{s(r,'name_ar')}</td><td>{s(r,'phone')||'—'}</td><td>{r.active===true?'نشط':'غير نشط'}</td><td><div className="flex flex-wrap gap-1"><Button asChild variant="outline"><Link href={pageHref(page)+'&edit='+encodeURIComponent(s(r,'id'))}>تعديل</Link></Button>{stateAction(r)}</div></td></tr>)}</tbody></Table>:<Table label={titles[tab]}><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}{tab==='receipts'&&process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'&&<th>التفاصيل</th>}{tab==='lots'&&<th>جرد / تالف</th>}</tr></thead><tbody>{rows.map(r=><tr key={s(r,tab==='balances'?'variant_id':'id')}>{cells(r).map((v,i)=><td key={i}>{v}</td>)}{tab==='receipts'&&process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'&&<td><Button asChild variant="outline"><Link href={'/inventory/receipts/'+encodeURIComponent(s(r,'id'))}>عرض التفاصيل</Link></Button></td>}{tab==='lots'&&<td>{lotCount(r,lotRequests.get(s(r,'id'))!)}</td>}</tr>)}</tbody></Table>}</div>
 {!rows.length&&<p>{term||stateFilter?'لا توجد سجلات تطابق البحث والفلاتر.':'لا توجد سجلات محفوظة حتى الآن.'}</p>}<div className="flex flex-wrap gap-2">{page>0&&<Button asChild variant="outline"><Link href={pageHref(page-1)}>السابق</Link></Button>}{(list.data?.length??0)>50&&<Button asChild variant="outline"><Link href={pageHref(page+1)}>التالي</Link></Button>}</div></Card>}
 </>}</>;
}
