import {PagePagination} from '../../components/page-pagination';
import {PageToolbar} from '../../components/page-toolbar';
import {PageSummary} from '../../components/page-summary';
import {InventoryNavigation} from '../../components/workspace-navigation';
import {OperationDialog} from '../../components/operation-dialog';
import {CountForm} from './count-form';
import {ReceiptLookup} from './receipt-lookup';
import {displayDecimal} from '../../lib/display-decimal';
import {balanceSnapshot,loadInventoryAvailability} from '../../lib/inventory-availability';
import {CompactInfo} from '../../components/inventory-workspace';
import {Textarea} from '../../components/ui/textarea';
import {Badge} from '../../components/ui/badge';
import {EmptyState} from '../../components/ui/empty-state';
import {Search,Plus,Filter,Boxes,History,PackagePlus} from 'lucide-react';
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
import {ResponsiveRecords} from '../../components/responsive-records';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {canManageInventory,inventoryTab,receiptDateRange,receiptNamePattern,type InventoryTab} from '../../lib/inventory-admin';
import {saveSupplier,changeSupplierState,deleteSupplier} from './actions';
import {RemoveRecord} from '../../components/remove-record';
import {ReceiptForm} from './receipt-form';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
const isRow=(v:unknown):v is Row=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const s=(r:Row,k:string)=>String(r[k]??'');
const titles:Record<InventoryTab,string>={balances:'أرصدة المخزون',suppliers:'الموردون',receipts:'استلام المشتريات',lots:'الدفعات والجرد والتالف',movements:'سجل الحركات'};
const tables:Record<InventoryTab,string>={balances:'inventory_balances',suppliers:'inventory_suppliers',receipts:'purchase_receipts',lots:'inventory_lots',movements:'inventory_movements'};
const messages:Record<string,string>={saved:'تم حفظ العملية بنجاح.','supplier-state-saved':'تم تحديث حالة المورد.','supplier-state-stale':'تغيرت حالة المورد. حدّث القائمة قبل المحاولة.','supplier-duplicate':'اسم المورد مستخدم مسبقًا. راجع المورد الموجود.','supplier-deleted':'تم حذف المورد غير المستخدم.','supplier-dependencies':'لا يمكن حذف المورد المرتبط بمشتريات أو سجلات مالية. أوقفه بدل الحذف.',invalid:'تحقق من الحقول المطلوبة والكميات والتكلفة.',failed:'تعذر تأكيد حفظ العملية. راجع سجل الحركات أو الاستلامات قبل إعادة المحاولة.',unchanged:'الكمية الفعلية مطابقة للرصيد؛ لم تسجل حركة مخزنية.','request-conflict':'سبق استخدام رقم العملية ببيانات مختلفة. راجع السجل قبل إنشاء عملية جديدة.','record-unavailable':'المورد أو المتغير غير متاح. حدّث البيانات قبل الاستلام.','invalid-damage':'كمية التالف يجب أن تنقص الرصيد الفعلي.','stock-conflict':'تعارضت بيانات الدفعة أو الرصيد؛ راجع المطابقة قبل التعديل.',duplicate:'رقم فاتورة المورد مسجل مسبقاً.',stale:'تغير رصيد الدفعة. أعد مراجعة الكمية قبل الحفظ.'};
const date=(value:string)=>value?new Intl.DateTimeFormat('ar-YE',{dateStyle:'short',timeZone:'Asia/Aden'}).format(new Date(value)):'—';
const number=displayDecimal;
function SupplierForm({row}:{row?:Row}){
 return <form action={saveSupplier} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="id" value={row?s(row,'id'):''}/><label>اسم المورد<Input name="name_ar" required maxLength={160} defaultValue={row?s(row,'name_ar'):''}/></label><label>الهاتف<Input name="phone" maxLength={40} defaultValue={row?s(row,'phone'):''} dir="ltr"/></label><label className="sm:col-span-2">الملاحظات (اختياري)<Textarea name="notes" rows={2} maxLength={2000} defaultValue={row?s(row,'notes'):''}/></label><label>الحالة<Select name="active" defaultValue={String(row?row.active===true:true)}><option value="true">نشط</option><option value="false">معطل</option></Select></label><SubmitButton className="sm:col-span-2">حفظ المورد</SubmitButton></form>;
}
export default async function InventoryPage({searchParams}:{searchParams:Promise<{tab?:string;page?:string;status?:string;new?:string;edit?:string;q?:string;active?:string;visibility?:string;variant?:string;supplier?:string;from?:string;to?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');
 const activeTab=inventoryTab((await searchParams).tab);
 return <AdminShell title={titles[activeTab]===titles.lots?"الدفعات والجرد":titles[activeTab]} role={access.role} active="inventory" activeSection={activeTab}><InventoryNavigation active={activeTab}/><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} allowDelete={['owner','admin'].includes(access.role)&&process.env.OVERBACK_WORKSPACE_CONTRACTS_ENABLED==='true'}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,allowDelete}:{client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof InventoryPage>[0]['searchParams'];allowDelete:boolean}){
 const params=await searchParams,tab=inventoryTab(params.tab),page=/^\d{1,5}$/.test(params.page??'')?Math.min(Number(params.page),10000):0;
 const sortKey=tab==='balances'?'variant_id':tab==='movements'?'id':tab==='receipts'||tab==='lots'?'received_at':'name_ar';
 const term=typeof params.q==='string'?params.q.trim().slice(0,100):'',stateFilter=params.active==='true'||params.active==='false'?params.active:'';
 const scoped=['balances','lots','movements'].includes(tab),receiptScope=tab==='receipts'&&params.new==='1';
 const requestedVariant=(scoped||receiptScope)&&params.variant!==undefined&&params.variant!=='';
 const variantId=requestedVariant&&typeof params.variant==='string'&&idSchema.safeParse(params.variant).success?params.variant:'';
 const supplierId=tab==='receipts'&&!receiptScope&&typeof params.supplier==='string'&&idSchema.safeParse(params.supplier).success?params.supplier:'';
 const from=tab==='receipts'&&!receiptScope&&typeof params.from==='string'?params.from:'',to=tab==='receipts'&&!receiptScope&&typeof params.to==='string'?params.to:'',range=receiptDateRange(from,to);
 const [selectedResult,selectedSupplierResult]=await Promise.all([variantId?client.from('catalog_variants').select('id,name_ar,sku,catalog_products!inner(name_ar)').eq('id',variantId).maybeSingle():Promise.resolve(null),supplierId?client.from('inventory_suppliers').select('id,name_ar').eq('id',supplierId).maybeSingle():Promise.resolve(null)]);
 const selectedSupplier=selectedSupplierResult?.data&&typeof selectedSupplierResult.data.name_ar==='string'?{id:supplierId,name:selectedSupplierResult.data.name_ar}:null;
 const invalidReceiptFilter=tab==='receipts'&&!receiptScope&&(!range||!!params.supplier&&(!supplierId||!selectedSupplier||!!selectedSupplierResult?.error));
 const selectedRow=selectedResult?.data;
 const selectedProduct=selectedRow?.catalog_products;
 const selectedVariant=selectedRow&&isRow(selectedProduct)&&typeof selectedProduct.name_ar==='string'&&typeof selectedRow.name_ar==='string'&&typeof selectedRow.sku==='string'&&selectedRow.id===variantId?{id:variantId,name:selectedProduct.name_ar+' / '+selectedRow.name_ar+' · '+selectedRow.sku}:null;
 const invalidScope=requestedVariant&&(!selectedVariant||!!selectedResult?.error);
 const listHref='/inventory?tab='+tab+(term?'&q='+encodeURIComponent(term):'')+(stateFilter?'&active='+stateFilter:'')+(scoped&&variantId?'&variant='+encodeURIComponent(variantId):'')+(supplierId?'&supplier='+encodeURIComponent(supplierId):'')+(from?'&from='+encodeURIComponent(from):'')+(to?'&to='+encodeURIComponent(to):''),pageHref=(n:number)=>listHref+'&page='+n;
 const projection:string=tab==='balances'?'variant_id,quantity,stock_value_yer::text,updated_at':tab==='receipts'?'id,supplier_id,supplier_reference,total_yer::text,received_at':tab==='movements'?'id,variant_id,kind,quantity_delta,value_delta_yer::text,reason,created_at':tab==='lots'?'id,variant_id,lot_code,quantity,expires_on':'id,name_ar,phone,active';
 let listing=client.from(tables[tab]).select(projection).order(sortKey,{ascending:tab==='balances'||tab==='suppliers'});
 if(scoped&&variantId)listing=listing.eq('variant_id',variantId);
 if(sortKey!=='id'&&sortKey!=='variant_id')listing=listing.order('id',{ascending:true});
 if(tab==='suppliers'&&term)listing=listing.ilike('name_ar','%'+term.replace(/[%_\\]/g,'')+'%');
 if(tab==='suppliers'&&stateFilter)listing=listing.eq('active',stateFilter==='true');
 if(tab==='receipts'&&term)listing=listing.ilike('supplier_reference',receiptNamePattern(term));
 if(tab==='receipts'&&supplierId)listing=listing.eq('supplier_id',supplierId);
 if(tab==='receipts'&&range?.start)listing=listing.gte('received_at',range.start);
 if(tab==='receipts'&&range?.end)listing=listing.lt('received_at',range.end);
 // Resolve only IDs in the current page. Receipt selectors load on demand.
 const empty={data:[],error:null};
 const supplierEditId=tab==='suppliers'&&typeof params.edit==='string'&&idSchema.safeParse(params.edit).success?params.edit:'';
 const [list,supplierEditResult]=await Promise.all([invalidScope||invalidReceiptFilter||receiptScope?Promise.resolve(empty):listing.range(page*50,page*50+50),supplierEditId?client.from('inventory_suppliers').select('id,name_ar,phone,notes,active').eq('id',supplierEditId).maybeSingle():Promise.resolve(null)]);
 const rows=((list.data??[]) as unknown[]).filter(isRow).slice(0,50);
 const variantIds=[...new Set(rows.map(r=>s(r,'variant_id')).filter(Boolean))];
 const supplierIds=[...new Set(rows.map(r=>s(r,'supplier_id')).filter(Boolean))];
 const availabilityEnabled=tab==='balances'&&process.env.OVERBACK_WORKSPACE_CONTRACTS_ENABLED==='true';
 const [supplierResult,variantResult,availability]=await Promise.all([
  !list.error&&tab==='receipts'&&!selectedSupplier&&supplierIds.length?client.from('inventory_suppliers').select('id,name_ar').in('id',supplierIds):Promise.resolve(empty),
  !list.error&&['balances','lots','movements'].includes(tab)&&!selectedVariant&&variantIds.length?client.from('catalog_variants').select('id,name_ar,sku,catalog_products(name_ar)').in('id',variantIds):Promise.resolve(empty),availabilityEnabled&&!list.error?loadInventoryAvailability(client,variantIds).catch(()=>null):Promise.resolve(null)]);
 const fail=!!(list.error||supplierResult.error||variantResult.error||supplierEditResult?.error);
 const variantRows=new Map((variantResult.data??[]).filter(isRow).map(r=>[s(r,'id'),r]));
 const supplierRows=new Map((supplierResult.data??[]).filter(isRow).map(r=>[s(r,'id'),r]));
 const variantName=(id:string)=>{if(selectedVariant?.id===id)return selectedVariant.name;const v=variantRows.get(id);if(!v)return id;return (isRow(v.catalog_products)?s(v.catalog_products,'name_ar')+' / ':'')+s(v,'name_ar')+' · '+s(v,'sku')};
 const supplierName=(id:string)=>{if(selectedSupplier?.id===id)return selectedSupplier.name;const r=supplierRows.get(id);return r?s(r,'name_ar'):id};
 const balance=(row:Row)=>balanceSnapshot(row,availability?.get(s(row,'variant_id')));
 const balanceCells=(row:Row)=>{const a=availability?.get(s(row,'variant_id')),snapshot=balance(row);return [variantName(s(row,'variant_id')),number(snapshot.quantity),...(availabilityEnabled?[number(a?.reserved),number(a?.available),number(a?.expired)]:[]),number(snapshot.value),date(snapshot.updatedAt)]};
 const cells=(row:Row):string[]=>tab==='balances'?balanceCells(row):tab==='receipts'?[s(row,'supplier_reference'),supplierName(s(row,'supplier_id')),number(row.total_yer),date(s(row,'received_at'))]:tab==='movements'?[variantName(s(row,'variant_id')),({receipt:'استلام',stocktake:'جرد',damage:'تالف',order_issue:'صرف طلب',order_return:'إرجاع طلب'} as Record<string,string>)[s(row,'kind')]??s(row,'kind'),number(row.quantity_delta),number(row.value_delta_yer),s(row,'reason'),date(s(row,'created_at'))]:[variantName(s(row,'variant_id')),s(row,'lot_code'),number(row.quantity),s(row,'expires_on')||'—'];
 const lotRequests=new Map(tab==='lots'?rows.map(r=>[s(r,'id'),randomUUID()]):[]);
 const lotCount=(r:Row,requestId:string)=><OperationDialog label="تعديل بالجرد" title="جرد الدفعة أو تسجيل تالف"><CountForm lotId={s(r,'id')} requestId={requestId} expected={s(r,'quantity')} record={variantName(s(r,'variant_id'))+' · '+s(r,'lot_code')}/></OperationDialog>;
 const creating=params.new==='1',editing=tab==='suppliers'&&isRow(supplierEditResult?.data)?supplierEditResult.data:undefined,showForm=(tab==='suppliers'||tab==='receipts')&&(creating||!!editing);
 const stateTarget=tab==='suppliers'&&typeof params.visibility==='string'?rows.find(r=>r.id===params.visibility&&typeof r.active==='boolean'):undefined;
 const stateAction=(r:Row)=><RemoveRecord label={r.active===true?'إيقاف المورد':'إعادة التفعيل'} title={r.active===true?'إيقاف المورد':'إعادة تفعيل المورد'} kind={r.active===true?'disable':'enable'} record={s(r,'name_ar')} description={r.active===true?'سيتم إيقاف المورد عن الاستلام الجديد. تبقى فواتيره وأرصدته وحركاته السابقة محفوظة.':'سيصبح المورد متاحاً للعمليات الجديدة وفق صلاحيات النظام.'} action={changeSupplierState} fields={{id:s(r,'id'),expected:String(r.active)}} confirmationLabel="أؤكد تغيير حالة المورد." confirmLabel={r.active===true?'تأكيد الإيقاف':'تأكيد إعادة التفعيل'}/>;
 const supplierDelete=(r:Row)=>allowDelete&&r.active===false?<RemoveRecord label="حذف المورد" record={s(r,'name_ar')} description="يحذف المورد غير النشط إذا لم يرتبط بأي مشتريات أو أوامر شراء أو مرتجعات أو حسابات مالية. وإلا تبقى بياناته محفوظة." action={deleteSupplier} fields={{id:s(r,'id'),name:s(r,'name_ar')}}/>:null;
 const headers=tab==='balances'?['المتغير','الكمية الفعلية',...(availabilityEnabled?['المحجوز','متاح مخزنيًا للبيع','منتهي الصلاحية']:[]),'قيمة المخزون (ر.ي)','آخر تحديث']:tab==='receipts'?['المرجع','المورد','التكلفة (ر.ي)','الاستلام']:tab==='movements'?['المتغير','الحركة','الكمية','القيمة (ر.ي)','السبب','التاريخ']:['المتغير','الدفعة','الكمية','الصلاحية'];

 return <>
 {typeof params.status==='string'&&Object.hasOwn(messages,params.status)&&<Notice error={!['saved','supplier-state-saved','supplier-deleted','unchanged'].includes(params.status)}>{messages[params.status]}</Notice>}
 {invalidScope?<Notice error>الخيار المحدد غير متاح أو تعذر التحقق منه. <Link href={'/inventory?tab='+tab}>العودة إلى القائمة</Link></Notice>:invalidReceiptFilter?<Notice error>تحقق من المورد والفترة المحددة. <Link href="/inventory?tab=receipts">مسح الفلاتر</Link></Notice>:fail?<Notice error>تعذر تحميل بيانات المخزون. تحقق من تفعيل الترحيل والاتصال.</Notice>:<>
 {scoped&&selectedVariant&&<Card className="flex flex-wrap gap-2"><strong>{selectedVariant.name}</strong><div className="flex flex-wrap gap-2">{(['balances','lots','movements'] as const).map(t=><Button key={t} asChild variant={tab===t?'default':'outline'}><Link href={'/inventory?tab='+t+'&variant='+selectedVariant.id}>{titles[t]}</Link></Button>)}<Button asChild variant="ghost"><Link href={'/inventory?tab='+tab}>إزالة تصفية الخيار</Link></Button></div></Card>}
 {tab==='suppliers'&&params.edit&&!editing&&<Notice error>المورد المطلوب للتعديل غير متاح. <Link href={pageHref(page)}>العودة للقائمة</Link></Notice>}
 {tab==='suppliers'&&params.visibility&&!stateTarget&&<Notice error>المورد غير متاح في هذه الصفحة. حدّث القائمة.</Notice>}
 {stateTarget&&!showForm&&<RouteDialog title={stateTarget.active?'إيقاف المورد':'إعادة تفعيل المورد'} closeHref={pageHref(page)}><form action={changeSupplierState} className="grid gap-3"><input type="hidden" name="id" value={s(stateTarget,'id')}/><input type="hidden" name="expected" value={String(stateTarget.active)}/><p className="font-bold">{s(stateTarget,'name_ar')}</p><Notice>{stateTarget.active?'لن يكون المورد متاحاً للاستلام الجديد. تبقى فواتيره وأرصدته وحركاته السابقة محفوظة.':'سيصبح المورد متاحاً للاختيار في العمليات الجديدة حسب صلاحيات وحالة النظام.'}</Notice><label className="flex items-center gap-2"><Checkbox name="confirmed" value="yes" required/>أؤكد تغيير حالة المورد.</label><SubmitButton>{stateTarget.active?'تأكيد الإيقاف':'تأكيد إعادة التفعيل'}</SubmitButton></form></RouteDialog>}
 {tab==='suppliers'&&showForm&&<RouteDialog title={editing?'تعديل مورد':'إضافة مورد'} closeHref={pageHref(page)}><SupplierForm row={editing}/></RouteDialog>}
 {tab==='receipts'&&showForm&&<Card className="grid gap-4"><PageToolbar title="استلام جديد" description="حدد المورد والبنود والكميات والتكلفة الفعلية."><Button asChild size="sm" variant="outline"><Link href="/inventory?tab=receipts">العودة للقائمة</Link></Button></PageToolbar><ReceiptForm requestId={randomUUID()} initialVariant={selectedVariant}/></Card>}
 {(!showForm||tab==='suppliers')&&<section className="ob-inventory-list grid min-w-0 gap-3">{(tab==='movements'||tab==='suppliers'||tab==='receipts')&&<PageToolbar title={titles[tab]} pageHeading>{tab==='movements'&&<Button asChild variant="outline"><Link href="/inventory/movement-report">تقرير حركات المخزون</Link></Button>}{(tab==='suppliers'||tab==='receipts')&&<Button asChild><Link href={'/inventory?tab='+tab+'&new=1'}><Plus aria-hidden="true"/>{tab==='suppliers'?'إضافة مورد':'استلام جديد'}</Link></Button>}</PageToolbar>}
 {(tab==='suppliers'||tab==='receipts')&&<form action="/inventory" method="get" className="ob-inventory-search"><input type="hidden" name="tab" value={tab}/><label className="min-w-36 flex-1 text-sm">{tab==='suppliers'?'اسم المورد':'مرجع الفاتورة'}<Input name="q" defaultValue={term} placeholder="بحث…" maxLength={100}/></label>{tab==='receipts'&&<><input type="hidden" name="supplier" value={supplierId}/><input type="hidden" name="from" value={from}/><input type="hidden" name="to" value={to}/></>}{tab==='suppliers'&&<label className="text-sm">الحالة<Select name="active" defaultValue={stateFilter}><option value="">كل الحالات</option><option value="true">نشط</option><option value="false">غير نشط</option></Select></label>}<Button type="submit" variant="outline"><Search aria-hidden="true"/>بحث</Button>{(term||stateFilter||supplierId||from||to)&&<Button asChild variant="ghost"><Link href={'/inventory?tab='+tab}>مسح البحث</Link></Button>}</form>}
 {tab==='receipts'&&<><div className="flex flex-wrap gap-2 items-center">{selectedSupplier&&<Badge variant="outline">{selectedSupplier.name}</Badge>}{(from||to)&&<Badge variant="outline">{from||'البداية'} — {to||'الآن'}</Badge>}<OperationDialog label="تصفية المورد والتاريخ"><form action="/inventory" method="get" className="grid gap-3"><input type="hidden" name="tab" value="receipts"/><input type="hidden" name="q" value={term}/><ReceiptLookup kind="supplier" name="supplier" label="المورد" history required={false} initial={selectedSupplier}/><label>من تاريخ<Input name="from" type="date" defaultValue={from}/></label><label>إلى تاريخ<Input name="to" type="date" defaultValue={to}/></label><Button type="submit">تطبيق التصفية</Button><Button asChild variant="outline"><Link href={'/inventory?tab=receipts'+(term?'&q='+encodeURIComponent(term):'')}>إزالة التصفية</Link></Button></form></OperationDialog></div></>}
 {tab==='balances'&&rows.length>0&&<PageSummary items={[{label:'أصناف الصفحة',value:rows.length},{label:'نافدة فعليًا',value:rows.filter(r=>balance(r).depleted).length},{label:'متاحة مخزنيًا',value:availabilityEnabled&&availability&&rows.every(r=>availability.get(s(r,'variant_id'))?.available!=null)?rows.filter(r=>balance(r).saleable).length:'—'}]}/>}
 {availabilityEnabled&&(availability===null?<Notice error>تعذر قراءة المحجوز والمتاح. لم تُستبدل القيم بأصفار.</Notice>:<details className="text-xs text-muted-foreground"><summary className="cursor-pointer py-2">كيف يُحسب المتاح للبيع؟</summary><CompactInfo>المتاح مخزنيًا يستبعد الحجوزات والدفعات المنتهية والمنتجات غير المنشورة، ولا يضمن وجود سعر لمنطقة العميل.</CompactInfo></details>)}
 {tab==='balances'&&<div className="flex flex-wrap gap-2">
 <Button asChild size="sm"><Link href={'/inventory?tab=receipts&new=1'+(selectedVariant?'&variant='+encodeURIComponent(selectedVariant.id):'')}><Plus/>استلام بضاعة</Link></Button>
 <Button asChild size="sm" variant="outline"><Link href={'/inventory?tab=lots'+(selectedVariant?'&variant='+encodeURIComponent(selectedVariant.id):'')}><Boxes/>جرد المخزون</Link></Button>
 </div>}
 {scoped&&<OperationDialog label="بحث وتصفية حسب المنتج" title="تصفية سجلات المخزون"><form action="/inventory" method="get" className="grid gap-2"><input type="hidden" name="tab" value={tab}/><ReceiptLookup kind="variant" name="variant" label="متغير المنتج" initial={selectedVariant}/><Button type="submit"><Filter aria-hidden="true"/>عرض سجلات المتغير</Button></form></OperationDialog>}
 {rows.length>0&&<ResponsiveRecords label={titles[tab]} titleLabel={tab==='suppliers'?'المورد':headers[0]} columns={tab==='suppliers'?['الهاتف','الحالة']:headers.slice(1)} rows={rows.map(r=>{
 const supplier=tab==='suppliers',values=supplier?[s(r,'name_ar'),s(r,'phone')||'—',r.active===true?'نشط':'غير نشط']:cells(r),labels=supplier?['المورد','الهاتف','الحالة']:headers;
 const id=s(r,tab==='balances'?'variant_id':'id');
 const detailHref=supplier?'/inventory/suppliers/'+encodeURIComponent(id):tab==='receipts'&&process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true'?'/inventory/receipts/'+encodeURIComponent(id):undefined;
 return {id,title:values[0]||'—',subtitle:tab==='balances'&&balance(r).depleted?'نافد فعليًا':undefined,fields:values.slice(1).map((v,i)=>({label:labels[i+1],value:supplier&&i===1?<Badge tone={r.active===true?'success':'neutral'}>{v}</Badge>:<bdi>{v||'—'}</bdi>})),detailHref,detailLabel:supplier?'عرض المورد':'عرض التفاصيل',footerActions:supplier?<><Button asChild size="sm" variant="outline"><Link href={pageHref(page)+'&edit='+encodeURIComponent(id)}>تعديل المورد</Link></Button>{stateAction(r)}{supplierDelete(r)}</>:tab==='lots'?lotCount(r,lotRequests.get(id)!):tab==='balances'?<><Button asChild size="sm" variant="outline"><Link href={'/inventory?tab=lots&variant='+encodeURIComponent(id)}><Boxes aria-hidden="true"/>الدفعات والجرد</Link></Button><Button asChild size="sm" variant="ghost"><Link href={'/inventory?tab=movements&variant='+encodeURIComponent(id)}><History aria-hidden="true"/>الحركات</Link></Button><Button asChild size="sm" variant="ghost"><Link href={'/inventory?tab=receipts&new=1&variant='+encodeURIComponent(id)}><PackagePlus aria-hidden="true"/>استلام</Link></Button></>:undefined};
 })}/>}
 {!rows.length&&<EmptyState title={term||stateFilter||supplierId||from||to||variantId?'لا توجد سجلات تطابق البحث والفلاتر.':'لا توجد سجلات محفوظة حتى الآن.'} description="يمكنك تغيير التصفية أو الرجوع إلى القسم."/>}<PagePagination page={page} previousHref={page>0?pageHref(page-1):undefined} nextHref={(list.data?.length??0)>50&&page<10000?pageHref(page+1):undefined}/></section>}
 </>}</>;
}
