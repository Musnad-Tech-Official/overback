import {FinanceNavigation} from '../../../components/workspace-navigation';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {PageToolbar} from '../../../components/page-toolbar';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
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
 return <AdminShell title="ميزان المراجعة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <FinanceNavigation active="trial"/><PageToolbar title="ميزان المراجعة" description="عرض القيود المحاسبية المرحلة بالريال اليمني."/><Suspense fallback={<ModuleLoading/>}><Balance client={client}/></Suspense></AdminShell>;
}
async function Balance({client}:{client:Awaited<ReturnType<typeof serverAuth>>}){
 let data:Awaited<ReturnType<typeof loadTrialBalance>>|null=null;
 try{data=await loadTrialBalance(client)}catch{}
 const debit=data?.accounts.reduce((sum,a)=>sum+ledgerMicros(a.debit_yer),BigInt(0))??BigInt(0);
 const credit=data?.accounts.reduce((sum,a)=>sum+ledgerMicros(a.credit_yer),BigInt(0))??BigInt(0);
 const revenue=data?.accounts.filter(a=>a.class==='revenue').reduce((sum,a)=>sum+ledgerMicros(a.credit_yer)-ledgerMicros(a.debit_yer),BigInt(0))??BigInt(0);
 const expense=data?.accounts.filter(a=>a.class==='expense').reduce((sum,a)=>sum+ledgerMicros(a.debit_yer)-ledgerMicros(a.credit_yer),BigInt(0))??BigInt(0);
 return <>
 <Notice>تقرير تراكمي بالريال اليمني للقيود المرحلة فقط. الأرصدة الافتتاحية والربط التلقائي بالعمليات لم تكتمل؛ لا يمثل التقرير المركز المالي الفعلي.</Notice>
 {!data?<Notice error>تعذر تحميل ميزان المراجعة. تحقق من الصلاحيات وتطبيق ترحيل المحاسبة.</Notice>:<>
 {data.journal_count==='0'&&<Notice>لا توجد قيود محاسبية مرحلة بعد. الأصفار لا تعني عدم وجود مخزون أو التزامات.</Notice>}
 <div className="grid gap-3 sm:grid-cols-3">
 <Card><CardHeader><CardDescription>إجمالي المدين (ر.ي)</CardDescription><CardTitle className="text-xl tabular-nums"><bdi>{ledgerDisplay(debit)}</bdi></CardTitle></CardHeader></Card>
 <Card><CardHeader><CardDescription>إجمالي الدائن (ر.ي)</CardDescription><CardTitle className="text-xl tabular-nums"><bdi>{ledgerDisplay(credit)}</bdi></CardTitle></CardHeader></Card>
 <Card><CardHeader><CardDescription>عدد القيود</CardDescription><CardTitle className="text-xl tabular-nums"><bdi>{data.journal_count}</bdi></CardTitle></CardHeader></Card>
 </div>
 {debit!==credit?<Notice error>خلل في توازن القيود. لا تعتمد التقرير قبل المراجعة.</Notice>:data.journal_count!=='0'?<Notice>إجمالي المدين يساوي إجمالي الدائن.</Notice>:null}
 {data.journal_count!=='0'&&debit===credit&&<Card><h2 className="font-bold">ملخص الإيرادات والمصروفات المرحلة</h2><p>تراكمي بالريال اليمني، وليس صافي أرباح معتمداً أو تقريراً لفترة محددة. يشمل فقط القيود المرحلة، بما فيها قيود العكس والإقفال إن وجدت.</p><div className="grid gap-3 sm:grid-cols-3">{[['صافي الإيرادات',revenue],['صافي المصروفات',expense],['الفرق المحاسبي',revenue-expense]].map(([label,value])=><div key={String(label)} className="staff-mobile-record"><span>{String(label)}</span><strong className="text-xl tabular-nums"><bdi>{ledgerDisplay(value as bigint)} ر.ي</bdi></strong></div>)}</div></Card>}
 <Card><CardHeader><CardTitle>حركات الحسابات</CardTitle><CardDescription>جميع القيم بالريال اليمني.</CardDescription></CardHeader><ResponsiveRecords label="ميزان المراجعة" titleLabel="الحساب" columns={['النوع','مدين','دائن','صافي مدين / دائن (−)']} rows={data.accounts.map(a=>({id:a.code,title:a.name_ar,subtitle:<bdi>{a.code}</bdi>,fields:[{label:'النوع',value:classes[a.class]},{label:'مدين',value:<bdi>{ledgerDisplay(ledgerMicros(a.debit_yer))}</bdi>},{label:'دائن',value:<bdi>{ledgerDisplay(ledgerMicros(a.credit_yer))}</bdi>},{label:'صافي مدين / دائن (−)',value:<bdi>{ledgerDisplay(ledgerMicros(a.balance_yer))}</bdi>}]}))}/><div className="flex flex-wrap justify-between gap-2 border-t pt-3"><span>فرق المدين والدائن</span><bdi className="font-bold">{ledgerDisplay(debit-credit)} ر.ي</bdi></div></Card>
 </>}
 </>;
}
