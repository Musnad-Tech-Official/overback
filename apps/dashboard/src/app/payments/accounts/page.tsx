import {Checkbox} from '../../../components/ui/checkbox';
import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Card} from '../../../components/ui/card';
import {Button} from '../../../components/ui/button';
import {Input} from '../../../components/ui/input';
import {Select} from '../../../components/ui/select';
import {Table} from '../../../components/ui/table';
import {Notice} from '../../../components/ui/notice';
import {RouteDialog} from '../../../components/route-dialog';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadFinanceSubaccounts,loadOpeningPreview,searchFinanceSuppliers} from '@overback/api';
import {financeKindSchema,currencyOptionSchema,ledgerMicros,ledgerDisplay} from '@overback/validation';
import {createFinanceAccount,prepareDraftAccounts} from './actions';
export const dynamic='force-dynamic';
const labels={cash:'صندوق نقدي',bank:'بنك',wallet:'محفظة إلكترونية',supplier:'مورد'} as const;
const root='/payments/accounts';
export default async function FinanceAccounts({searchParams}:{searchParams:Promise<{page?:string;kind?:string;q?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,kind=financeKindSchema.safeParse(p.kind),page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,q=typeof p.q==='string'?p.q.trim().slice(0,100):'';
 const enabled=process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true';
 const [accounts,preview,currencies,suppliers]=await Promise.all([
 loadFinanceSubaccounts(client,page).catch(()=>null),loadOpeningPreview(client).catch(()=>null),
 client.from('currencies').select('code,name_ar').eq('enabled',true).order('code'),
 kind.success&&kind.data==='supplier'?searchFinanceSuppliers(client,q).catch(()=>null):Promise.resolve(null)]);
 const currenciesParsed=currencyOptionSchema.array().safeParse(currencies.data);
 const options=currenciesParsed.success&&!currencies.error?currenciesParsed.data:[];
 return <AdminShell title="الحسابات المالية" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <nav className="module-tabs"><Button asChild variant="outline"><Link href="/payments">المدفوعات</Link></Button><Button asChild variant="outline"><Link href="/payments/trial-balance">ميزان المراجعة</Link></Button><Button asChild variant="outline"><Link href="/payments/opening">التسويات الافتتاحية</Link></Button><Button asChild><Link href={root}>الحسابات المالية</Link></Button><Button asChild variant="outline"><Link href="/payments/accounts/details">الأرصدة وربط الدفع</Link></Button></nav>
 {!enabled&&<Notice>إعداد الحسابات غير مفعّل في هذه النسخة حتى اعتماد المسار. المعاينة للقراءة فقط.</Notice>}
 {p.result==='drafted'?<Notice>تم تجهيز هويات الحسابات الناقصة دون تسجيل أرصدة.</Notice>:p.result==='nothing_missing'?<Notice>لا توجد هويات صندوق أو مورد ناقصة.</Notice>:p.result==='saved'?<Notice>تم تسجيل هوية الحساب دون أي رصيد.</Notice>:p.result?<Notice error>تعذر تسجيل الحساب. تحقق من الهوية والعملة والصلاحيات وحالة التفعيل.</Notice>:null}
 <Card className="grid gap-3"><h2 className="font-bold">معاينة التسوية الافتتاحية</h2>
 {preview?<><div className="grid gap-3 sm:grid-cols-3"><div><p>قيمة المخزون المسجلة</p><strong><bdi>{ledgerDisplay(ledgerMicros(preview.inventory_value_yer))}</bdi> ر.ي</strong></div><div><p>إيصالات الشراء</p><strong>{preview.purchase_receipt_count}</strong></div><div><p>الحسابات الفرعية المسجلة</p><strong>{preview.subaccount_count}</strong></div><div><p>أرصدة المخزون</p><strong>{preview.inventory_rows}</strong></div><div><p>القيود المرحلة</p><strong>{preview.journal_count}</strong></div><div><p>حالة الافتتاح</p><strong>{preview.opening_posted?'تم تسجيل قيد افتتاحي':'لم يتم تسجيل افتتاح'}</strong></div></div><Notice>القيمة الدفترية للمخزون ليست إثباتاً لمديونية المورد أو رصيد الصندوق. يلزم تسوية موثقة واعتماد قبل التسجيل.</Notice></>:<Notice error>تعذر تحميل بيانات التسوية. لا يمكن اعتماد أرصدة من بيانات ناقصة.</Notice>}
 </Card>
 <Card className="grid gap-3"><h2 className="font-bold">الحسابات الفرعية</h2>
 {enabled&&process.env.OVERBACK_FINANCE_DRAFT_SETUP_ENABLED==='true'&&access.role==='owner'&&preview&&!preview.opening_posted&&<form action={prepareDraftAccounts} className="grid gap-2"><Notice>جهز صندوقاً لكل عملة مفعلة وحساباً لكل مورد نشط من البيانات المسجلة، دون أرصدة أو قيود أو ربط البنك أو تفعيل المحاسبة.</Notice><label><Checkbox name="confirmed" value="yes" required/> أؤكد تجهيز هويات الحسابات الناقصة فقط.</label><SubmitButton>تجهيز الحسابات الناقصة</SubmitButton></form>}
 {enabled&&accounts&&options.length>0&&<div className="flex flex-wrap gap-2">{Object.entries(labels).map(([k,label])=><Button key={k} asChild variant="outline"><Link href={root+'?kind='+k}>إضافة {label}</Link></Button>)}</div>}
 {!accounts?<Notice error>تعذر تحميل الحسابات المالية. تحقق من تطبيق الترحيل.</Notice>:!accounts.rows.length?<p>لا توجد حسابات مالية مسجلة في هذه الصفحة.</p>:<Table label="الحسابات الفرعية"><thead><tr className="border-b">{['الاسم','النوع','الرمز الداخلي','العملة','الحساب الرقابي'].map(h=><th key={h} className="text-start p-2" scope="col">{h}</th>)}</tr></thead><tbody>{accounts.rows.map(a=><tr key={a.id} className="border-b"><th scope="row" className="p-2 text-start">{a.label}</th><td className="p-2">{labels[a.kind]}</td><td className="p-2"><bdi>{a.identity_key}</bdi></td><td className="p-2">{a.currency_code}</td><td className="p-2">{a.control_code}</td></tr>)}</tbody></Table>}
 <div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={root+'?page='+(page-1)}>السابق</Link></Button>}{accounts?.more&&<Button asChild variant="outline"><Link href={root+'?page='+(page+1)}>التالي</Link></Button>}</div></Card>
 {enabled&&accounts&&options.length>0&&kind.success&&<RouteDialog title={'إضافة '+labels[kind.data]} closeHref={root}>
 {kind.data==='supplier'&&<form action={root} method="get" className="grid gap-2"><input type="hidden" name="kind" value="supplier"/><label>البحث عن المورد<Input name="q" defaultValue={q} maxLength={100}/></label><Button type="submit" variant="outline">بحث</Button></form>}
 <form action={createFinanceAccount} className="grid gap-3"><input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="kind" value={kind.data}/>
 {kind.data==='supplier'&&<><label>المورد<Select name="supplier_id" required><option value="">اختر المورد</option>{suppliers?.rows.map(s=><option key={s.id} value={s.id}>{s.name_ar}</option>)}</Select></label>{suppliers?.more&&<Notice>توجد نتائج إضافية؛ ابحث باسم المورد.</Notice>}{!suppliers&&<Notice error>تعذر تحميل الموردين.</Notice>}</>}
 <label>اسم الحساب<Input name="label" required maxLength={160}/></label><p className="text-sm text-[var(--muted)]">يُنشأ الرمز الداخلي للحساب تلقائياً عند الحفظ.</p><label>العملة<Select name="currency_code" required>{options.map(c=><option key={c.code} value={c.code}>{c.name_ar}</option>)}</Select></label><Notice>إنشاء هوية الحساب لا يضيف رصيداً ولا يفعّل التحويلات. لا تدخل كلمات مرور أو مفاتيح أو بيانات سرية في الرمز.</Notice><SubmitButton disabled={kind.data==='supplier'&&!suppliers?.rows.length}>تسجيل الحساب</SubmitButton></form></RouteDialog>}
 </AdminShell>
}
