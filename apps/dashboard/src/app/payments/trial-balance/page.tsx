import {Table} from '../../../components/ui/table';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Card} from '../../../components/ui/card';
import {Button} from '../../../components/ui/button';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadTrialBalance} from '@overback/api';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';
export const dynamic='force-dynamic';
const classes={asset:'الأصول',liability:'الالتزامات',equity:'حقوق الملكية',revenue:'الإيرادات',expense:'المصروفات'} as const;
export default async function TrialBalancePage(){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 let data:Awaited<ReturnType<typeof loadTrialBalance>>|null=null;
 try{data=await loadTrialBalance(client)}catch{}
 const debit=data?.accounts.reduce((sum,a)=>sum+ledgerMicros(a.debit_yer),BigInt(0))??BigInt(0);
 const credit=data?.accounts.reduce((sum,a)=>sum+ledgerMicros(a.credit_yer),BigInt(0))??BigInt(0);
 const revenue=data?.accounts.filter(a=>a.class==='revenue').reduce((sum,a)=>sum+ledgerMicros(a.credit_yer)-ledgerMicros(a.debit_yer),BigInt(0))??BigInt(0);
 const expense=data?.accounts.filter(a=>a.class==='expense').reduce((sum,a)=>sum+ledgerMicros(a.debit_yer)-ledgerMicros(a.credit_yer),BigInt(0))??BigInt(0);
 return <AdminShell title="ميزان المراجعة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <nav className="module-tabs"><Button asChild variant="outline"><Link href="/payments">المدفوعات</Link></Button><Button asChild variant="outline"><Link href="/payments/collections">تحصيل المندوبين</Link></Button><Button asChild><Link href="/payments/trial-balance">ميزان المراجعة</Link></Button></nav>
 <Notice>تقرير تراكمي بالريال اليمني للقيود المرحلة فقط. الأرصدة الافتتاحية والربط التلقائي بالعمليات لم تكتمل؛ لا يمثل التقرير المركز المالي الفعلي.</Notice>
 {!data?<Notice error>تعذر تحميل ميزان المراجعة. تحقق من الصلاحيات وتطبيق ترحيل المحاسبة.</Notice>:<>
 {data.journal_count==='0'&&<Notice>لا توجد قيود محاسبية مرحلة بعد. الأصفار لا تعني عدم وجود مخزون أو التزامات.</Notice>}
 <div className="grid gap-3 sm:grid-cols-3">
 <Card><p>إجمالي المدين</p><strong dir="ltr" className="text-xl tabular-nums">{ledgerDisplay(debit)}</strong></Card>
 <Card><p>إجمالي الدائن</p><strong dir="ltr" className="text-xl tabular-nums">{ledgerDisplay(credit)}</strong></Card>
 <Card><p>عدد القيود</p><strong dir="ltr" className="text-xl tabular-nums">{data.journal_count}</strong></Card>
 </div>
 {debit!==credit?<Notice error>خلل في توازن القيود. لا تعتمد التقرير قبل المراجعة.</Notice>:data.journal_count!=='0'?<Notice>إجمالي المدين يساوي إجمالي الدائن.</Notice>:null}
 {data.journal_count!=='0'&&debit===credit&&<Card><h2 className="font-bold">ملخص الإيرادات والمصروفات المرحلة</h2><p>تراكمي بالريال اليمني، وليس صافي أرباح معتمداً أو تقريراً لفترة محددة. يشمل فقط القيود المرحلة، بما فيها قيود العكس والإقفال إن وجدت.</p><div className="grid gap-3 sm:grid-cols-3">{[['صافي الإيرادات',revenue],['صافي المصروفات',expense],['الفرق المحاسبي',revenue-expense]].map(([label,value])=><div key={String(label)} className="staff-mobile-record"><span>{String(label)}</span><strong className="text-xl tabular-nums"><bdi>{ledgerDisplay(value as bigint)} ر.ي</bdi></strong></div>)}</div></Card>}
 <Card><div className="staff-mobile-records" aria-label="حركات الحسابات">{data.accounts.map(a=><article key={a.code} className="staff-mobile-record"><strong>{a.name_ar} · <bdi>{a.code}</bdi></strong><p>{classes[a.class]}</p><dl>{[['مدين',a.debit_yer],['دائن',a.credit_yer],['الصافي',a.balance_yer]].map(([label,value])=><div className="inventory-record-field" key={label}><dt>{label}</dt><dd><bdi>{ledgerDisplay(ledgerMicros(value))}</bdi></dd></div>)}</dl></article>)}</div><div className="staff-wide-table overflow-x-auto"><Table label="ميزان المراجعة" className="w-full text-sm text-start"><caption className="text-start font-bold mb-3">حركات الحسابات — YER</caption><thead><tr className="border-b"><th scope="col" className="p-2 text-start">الرمز</th><th scope="col" className="p-2 text-start">الحساب</th><th scope="col" className="p-2 text-start">النوع</th><th scope="col" className="p-2 text-start">مدين</th><th scope="col" className="p-2 text-start">دائن</th><th scope="col" className="p-2 text-start">صافي مدين / دائن (−)</th></tr></thead><tbody>{data.accounts.map(a=><tr key={a.code} className="border-b"><td className="p-2"><bdi>{a.code}</bdi></td><th scope="row" className="p-2 text-start font-medium">{a.name_ar}</th><td className="p-2">{classes[a.class]}</td>{[a.debit_yer,a.credit_yer,a.balance_yer].map((v,i)=><td key={i} className="p-2 whitespace-nowrap tabular-nums"><bdi>{ledgerDisplay(ledgerMicros(v))}</bdi></td>)}</tr>)}</tbody><tfoot><tr className="font-bold"><th colSpan={3} className="p-2 text-start">الإجمالي</th>{[debit,credit,debit-credit].map((v,i)=><td key={i} className="p-2 whitespace-nowrap"><bdi>{ledgerDisplay(v)}</bdi></td>)}</tr></tfoot></Table></div></Card>
 </>}
 </AdminShell>
}
