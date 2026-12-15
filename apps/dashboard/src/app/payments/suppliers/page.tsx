import {FinanceNavigation} from '../../../components/workspace-navigation';
import {NativeSelect} from '../../../components/ui/native-select';

import {Suspense} from 'react';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {ModuleLoading} from '../../../components/module-loading';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {EmptyState} from '../../../components/ui/empty-state';
import {ArrowRight,Search} from 'lucide-react';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {loadSupplierFinanceOptions,loadSupplierStatement} from '@overback/api';
import {settleSupplier} from './actions';
export const dynamic='force-dynamic';
type Params={account?:string;page?:string;search?:string;fundingSearch?:string;fundingPage?:string;result?:string};
const path='/payments/suppliers';
const readPage=(s?:string)=>/^\d{1,5}$/.test(s??'')?Math.min(Number(s),10000):0;
const stateLabels={pending:'قيد الإعداد',active:'نشط',closed:'مغلق'} as const;
const kindLabels={cash:'صندوق',bank:'بنك',wallet:'محفظة',supplier:'مورد'} as const;
const sources:Record<string,string>={opening_balance:'رصيد افتتاحي',inventory_receipt:'استلام مشتريات',supplier_return:'مرتجع مشتريات',supplier_settlement:'سداد مورد'};
function debtLabel(value:string){return value.startsWith('-')?value.slice(1):value;}
export default async function Suppliers({searchParams}:{searchParams:Promise<Params>}){
 if(!hasAuthConfig()||process.env.OVERBACK_SUPPLIER_SETTLEMENTS_ENABLED!=='true')redirect('/payments');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,account=idSchema.safeParse(p.account);
 return <AdminShell title="حسابات الموردين" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} payments active="payments"><FinanceNavigation active="suppliers"/><Suspense key={JSON.stringify(p)} fallback={<ModuleLoading/>}>{account.success?<Statement client={client} account={account.data} p={p} owner={access.role==='owner'}/>:<SuppliersList client={client} p={p}/>}</Suspense></AdminShell>;
}
async function SuppliersList({client,p}:{client:Awaited<ReturnType<typeof serverAuth>>;p:Params}){
 const page=readPage(p.page),search=(p.search??'').slice(0,120),data=await loadSupplierFinanceOptions(client,'supplier',search,page).catch(()=>null);
 const href=(n:number)=>path+'?search='+encodeURIComponent(search)+'&page='+n;
 return <><PageToolbar title="حسابات الموردين" description="راجع الذمم وكشوف الحركات المحاسبية."/><form action={path} className="flex flex-wrap gap-2"><Input aria-label="البحث باسم حساب المورد" name="search" defaultValue={search} placeholder="البحث باسم الحساب" maxLength={120}/><Button type="submit" variant="outline"><Search aria-hidden="true"/>بحث</Button></form>{!data?<Notice error>تعذر تحميل حسابات الموردين.</Notice>:<><ResponsiveRecords label="حسابات الموردين" titleLabel="المورد" columns={['الحالة','الرصيد (ر.ي)']} rows={data.rows.map(a=>({id:a.id,title:a.label,fields:[{label:'الحالة',value:<Badge tone={a.state==='active'?'success':a.state==='closed'?'neutral':'warning'}>{stateLabels[a.state]}</Badge>},{label:'الرصيد (ر.ي)',value:<span className="grid gap-1"><bdi className="font-bold">{debtLabel(a.balance_yer)}</bdi><small className="text-muted-foreground">{a.balance_yer.startsWith('-')?'مستحق للمورد':'مدين أو صفر'}</small></span>}],detailHref:path+'?account='+a.id,detailLabel:'كشف الحساب'}))}/>{!data.rows.length&&<EmptyState title="لا توجد حسابات مطابقة." description="غيّر البحث أو راجع إعداد الحسابات المالية."/>}<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/></>}</>;
}
async function Statement({client,account,p,owner}:{client:Awaited<ReturnType<typeof serverAuth>>;account:string;p:Params;owner:boolean}){
 const page=readPage(p.page),fundingPage=readPage(p.fundingPage),fundingSearch=(p.fundingSearch??'').slice(0,120);
 const [data,funding]=await Promise.all([loadSupplierStatement(client,account,page).catch(()=>null),owner?loadSupplierFinanceOptions(client,'funding',fundingSearch,fundingPage).catch(()=>null):Promise.resolve(null)]);
 if(!data)return <Notice error>تعذر تحميل كشف الحساب.</Notice>;
 const href=(n:number,fp=fundingPage)=>path+'?account='+account+'&page='+n+'&fundingSearch='+encodeURIComponent(fundingSearch)+'&fundingPage='+fp;
 return <><PageToolbar title="كشف حساب المورد"><Button asChild size="sm" variant="outline"><Link href={path}><ArrowRight aria-hidden="true"/>الموردون</Link></Button></PageToolbar><Card className="grid gap-2"><CardHeader><div className="flex flex-wrap justify-between gap-2"><CardTitle>{data.label}</CardTitle><Badge tone={data.state==='active'?'success':data.state==='closed'?'neutral':'warning'}>{stateLabels[data.state]}</Badge></div><CardDescription>{data.balance_yer.startsWith('-')?'إجمالي المستحق للمورد':'رصيد مدين أو صفر'}</CardDescription></CardHeader><bdi className="text-2xl font-bold tabular-nums">{debtLabel(data.balance_yer)} ر.ي</bdi></Card>{p.result&&<Notice error={p.result!=='posted'}>{p.result==='posted'?'تم تسجيل السداد المؤكد.':p.result==='duplicate'?'مرجع الدفع مستخدم مسبقًا.':p.result==='exceeds-payable'?'المبلغ يتجاوز المستحق للمورد. راجع كشف الحساب.':p.result==='insufficient-funds'?'رصيد الحساب الدافع غير كافٍ.':p.result==='account-unavailable'?'الحساب غير نشط أو غير صالح للسداد.':p.result==='request-conflict'?'سبق استخدام رقم العملية ببيانات مختلفة. راجع كشف الحساب.':p.result==='disabled'?'المحاسبة غير مفعلة.':'تعذر تأكيد السداد. راجع كشف الحساب قبل إعادة المحاولة.'}</Notice>}{!data.enabled&&<Notice>المحاسبة لم تُفعّل؛ لا يمكن تسجيل سداد.</Notice>}{owner&&data.enabled&&data.state==='active'&&data.balance_yer.startsWith('-')&&<Card className="grid gap-3"><h2 className="font-bold">تسجيل سداد فعلي للمورد</h2><Notice>سجّل دفعة تم تنفيذها والتحقق منها فقط. هذه العملية لا ترسل أموالًا أو تنفذ حوالة.</Notice><form action={path} className="flex flex-wrap gap-2"><input type="hidden" name="account" value={account}/><Input name="fundingSearch" maxLength={120} defaultValue={fundingSearch} placeholder="ابحث عن صندوق أو بنك أو محفظة"/><Button type="submit" variant="outline">بحث في الحسابات</Button></form>{!funding?<Notice error>تعذر تحميل حسابات الدفع.</Notice>:<><PagePagination page={fundingPage} label="صفحات حسابات الدفع" previousHref={fundingPage>0?href(page,fundingPage-1):undefined} nextHref={funding.more&&fundingPage<10000?href(page,fundingPage+1):undefined}/>{funding.rows.length>0?<form action={settleSupplier} className="grid gap-3"><input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="supplier" value={account}/><label>الحساب الدافع<NativeSelect name="funding" required className="w-full rounded-lg border bg-background p-2"><option value="">اختر الحساب</option>{funding.rows.map(a=><option key={a.id} value={a.id}>{a.label} · {kindLabels[a.kind]} · {a.balance_yer} ر.ي</option>)}</NativeSelect></label><label>المبلغ المدفوع (ر.ي)<Input name="amount" inputMode="decimal" required maxLength={23}/></label><label>مرجع سند الدفع<Input name="reference" required maxLength={120}/></label><label>ملاحظة الإثبات<Input name="note" required minLength={3} maxLength={500}/></label><Button type="submit" pendingLabel="جارٍ تسجيل السداد…">تأكيد تسجيل الدفع الفعلي</Button></form>:<Notice>لا توجد حسابات دفع نشطة مطابقة.</Notice>}</>}</Card>}<Card className="grid gap-3"><h2 className="font-bold">كشف الحركات المحاسبية</h2><Notice>المدين يخفض ذمة المورد، والدائن يزيدها. الرصيد أعلاه يشمل كل القيود، وليس الصفحة الحالية فقط.</Notice>{data.rows.length?<ResponsiveRecords label="كشف الحركات المحاسبية" titleLabel="الحركة" columns={['التاريخ','المرجع','مدين (ر.ي)','دائن (ر.ي)']} rows={data.rows.map(r=>({id:r.journal_id+':'+r.line_no,title:sources[r.source_type]??r.description,fields:[{label:'التاريخ',value:<bdi>{r.business_date}</bdi>},{label:'المرجع',value:r.reference??'بدون مرجع'},{label:'مدين (ر.ي)',value:<bdi>{r.debit_yer}</bdi>},{label:'دائن (ر.ي)',value:<bdi>{r.credit_yer}</bdi>}]}))}/>:<EmptyState title="لا توجد حركات." description="تظهر القيود المرحلة هنا."/>}<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data.more&&page<10000?href(page+1):undefined}/></Card></>;
}
