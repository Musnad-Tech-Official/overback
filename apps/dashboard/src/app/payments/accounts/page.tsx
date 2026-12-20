import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {FinanceNavigation} from '../../../components/workspace-navigation';
import {Checkbox} from '../../../components/ui/checkbox';
import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {PagePagination} from '../../../components/page-pagination';
import {PageToolbar} from '../../../components/page-toolbar';
import {EmptyState} from '../../../components/ui/empty-state';
import {Notice} from '../../../components/ui/notice';
import {RouteDialog} from '../../../components/route-dialog';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadFinanceSubaccounts,loadOpeningPreview,searchFinanceSuppliers} from '@overback/api';
import {idSchema,financeKindSchema,currencyOptionSchema,ledgerMicros,ledgerDisplay} from '@overback/validation';
import {createFinanceAccount,prepareDraftAccounts} from './actions';
export const dynamic='force-dynamic';
const labels={cash:'صندوق نقدي',bank:'بنك',wallet:'محفظة إلكترونية',supplier:'مورد'} as const;
const root='/payments/accounts';
export default async function FinanceAccounts({searchParams}:{searchParams:Promise<{page?:string;kind?:string;q?:string;result?:string;currency?:string;link?:string;dest?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const params=await searchParams;
 return <AdminShell title="الحسابات المالية" role={access.role} active="payments">
 <FinanceNavigation active="accounts"/><PageToolbar title="الحسابات المالية" pageHeading description="إدارة هويات الصناديق والبنوك والمحافظ والموردين."/>
 <Suspense key={JSON.stringify(params)} fallback={<ModuleLoading/>}><AccountsBody client={client} role={access.role} p={params}/></Suspense></AdminShell>;
}
async function AccountsBody({client,role,p}:{client:Awaited<ReturnType<typeof serverAuth>>;role:keyof typeof staffRoleLabels;p:Awaited<Parameters<typeof FinanceAccounts>[0]['searchParams']>}){
 const kind=financeKindSchema.safeParse(p.kind),page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,q=typeof p.q==='string'?p.q.trim().slice(0,100):'';
 const enabled=process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true';
 const [accounts,preview,currencies,suppliers]=await Promise.all([
 loadFinanceSubaccounts(client,page).catch(()=>null),loadOpeningPreview(client).catch(()=>null),
 enabled?client.from('currencies').select('code,name_ar').eq('enabled',true).order('code'):Promise.resolve({data:[],error:null}),
 enabled&&kind.success&&kind.data==='supplier'?searchFinanceSuppliers(client,q).catch(()=>null):Promise.resolve(null)]);
 const currenciesParsed=currencyOptionSchema.array().safeParse(currencies.data);
 const destination=idSchema.safeParse(p.link);
 const matching=destination.success&&(kind.data==='bank'||kind.data==='wallet');
 const options=currenciesParsed.success&&!currencies.error?currenciesParsed.data:[];
 return <>
 {!enabled&&<Notice>إعداد الحسابات غير مفعّل في هذه النسخة حتى اعتماد المسار. المعاينة للقراءة فقط.</Notice>}
 {p.result==='drafted'?<Notice>تم تجهيز هويات الحسابات الناقصة دون تسجيل أرصدة.</Notice>:p.result==='nothing_missing'?<Notice>لا توجد هويات صندوق أو مورد ناقصة.</Notice>:p.result==='saved'?<Notice>تم تسجيل هوية الحساب دون أي رصيد.</Notice>:p.result?<Notice error>تعذر تسجيل الحساب. تحقق من الهوية والعملة والصلاحيات وحالة التفعيل.</Notice>:null}
 <Card className="grid gap-3"><CardHeader><CardTitle>معاينة التسوية الافتتاحية</CardTitle><CardDescription>بيانات دفترية للتحضير، وليست أرصدة معتمدة.</CardDescription></CardHeader>
 {preview?<><div className="grid gap-3 sm:grid-cols-3"><div><p>قيمة المخزون المسجلة</p><strong><bdi>{ledgerDisplay(ledgerMicros(preview.inventory_value_yer))}</bdi> ر.ي</strong></div><div><p>إيصالات الشراء</p><strong>{preview.purchase_receipt_count}</strong></div><div><p>الحسابات الفرعية المسجلة</p><strong>{preview.subaccount_count}</strong></div><div><p>أرصدة المخزون</p><strong>{preview.inventory_rows}</strong></div><div><p>القيود المرحلة</p><strong>{preview.journal_count}</strong></div><div><p>حالة الافتتاح</p><strong>{preview.opening_posted?'تم تسجيل قيد افتتاحي':'لم يتم تسجيل افتتاح'}</strong></div></div><Notice>القيمة الدفترية للمخزون ليست إثباتاً لمديونية المورد أو رصيد الصندوق. يلزم تسوية موثقة واعتماد قبل التسجيل.</Notice></>:<Notice error>تعذر تحميل بيانات التسوية. لا يمكن اعتماد أرصدة من بيانات ناقصة.</Notice>}
 </Card>
 <Card className="grid gap-3"><CardHeader><CardTitle>الحسابات الفرعية</CardTitle><CardDescription>إنشاء هوية حساب لا يسجل رصيدًا ماليًا.</CardDescription></CardHeader>
 {enabled&&process.env.OVERBACK_FINANCE_DRAFT_SETUP_ENABLED==='true'&&role==='owner'&&preview&&!preview.opening_posted&&<form action={prepareDraftAccounts} className="grid gap-2"><Notice>جهز صندوقاً لكل عملة مفعلة وحساباً لكل مورد نشط من البيانات المسجلة، دون أرصدة أو قيود أو ربط البنك أو تفعيل المحاسبة.</Notice><label><Checkbox name="confirmed" value="yes" required/> أؤكد تجهيز هويات الحسابات الناقصة فقط.</label><SubmitButton>تجهيز الحسابات الناقصة</SubmitButton></form>}
 {enabled&&accounts&&options.length>0&&<div className="flex flex-wrap gap-2">{Object.entries(labels).map(([k,label])=><Button key={k} asChild variant="outline"><Link href={root+'?kind='+k}>إضافة {label}</Link></Button>)}</div>}
 {!accounts?<Notice error>تعذر تحميل الحسابات المالية. تحقق من تطبيق الترحيل.</Notice>:!accounts.rows.length?<EmptyState title="لا توجد حسابات في هذه الصفحة." description="أضف حسابًا عند تفعيل إعداد الحسابات."/>:<ResponsiveRecords label="الحسابات الفرعية" titleLabel="الاسم" columns={['النوع','الرمز الداخلي','العملة','الحساب الرقابي']} rows={accounts.rows.map(a=>({id:a.id,title:a.label,fields:[{label:'النوع',value:labels[a.kind]},{label:'الرمز الداخلي',value:<bdi>{a.identity_key}</bdi>},{label:'العملة',value:a.currency_code},{label:'الحساب الرقابي',value:a.control_code}]}))}/>}
 <PagePagination page={page} previousHref={page>0?root+'?page='+(page-1):undefined} nextHref={accounts?.more&&page<10000?root+'?page='+(page+1):undefined}/></Card>
 {enabled&&accounts&&options.length>0&&kind.success&&<RouteDialog title={'إضافة '+labels[kind.data]} closeHref={root}>
 {kind.data==='supplier'&&<form action={root} method="get" className="grid gap-2"><input type="hidden" name="kind" value="supplier"/><label>البحث عن المورد<Input name="q" defaultValue={q} maxLength={100}/></label><Button type="submit" variant="outline">بحث</Button></form>}
 <form action={createFinanceAccount} className="grid gap-3">
 {matching&&destination.success&&<><input type="hidden" name="link" value={destination.data}/><input type="hidden" name="dest" value={p.dest??'0'}/></>}<input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="kind" value={kind.data}/>
 {kind.data==='supplier'&&<><label>المورد<Select name="supplier_id" required><option value="">اختر المورد</option>{suppliers?.rows.map(s=><option key={s.id} value={s.id}>{s.name_ar}</option>)}</Select></label>{suppliers?.more&&<Notice>توجد نتائج إضافية؛ ابحث باسم المورد.</Notice>}{!suppliers&&<Notice error>تعذر تحميل الموردين.</Notice>}</>}
 <label>اسم الحساب<Input name="label" required maxLength={160}/></label><p className="text-sm text-[var(--muted)]">يُنشأ الرمز الداخلي للحساب تلقائياً عند الحفظ.</p><label>العملة<Select name="currency_code" required defaultValue={matching?p.currency:undefined}>{matching&&<option disabled value="">اختر العملة المطابقة</option>}{options.filter(c=>!matching||c.code===p.currency).map(c=><option key={c.code} value={c.code}>{c.name_ar}</option>)}</Select></label><Notice>إنشاء هوية الحساب لا يضيف رصيداً ولا يفعّل التحويلات. لا تدخل كلمات مرور أو مفاتيح أو بيانات سرية في الرمز.</Notice><SubmitButton disabled={(kind.data==='supplier'&&!suppliers?.rows.length)||(matching&&!options.some(c=>c.code===p.currency))}>تسجيل الحساب</SubmitButton>{matching&&!options.some(c=>c.code===p.currency)&&<Notice error>عملة وجهة التحويل غير متاحة. راجع إعدادات العملات أولاً.</Notice>}</form></RouteDialog>}
 </>
}
