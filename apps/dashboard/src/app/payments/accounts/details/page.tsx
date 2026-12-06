import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {Input} from '../../../../components/ui/input';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../../components/admin-shell';
import {Card} from '../../../../components/ui/card';
import {Button} from '../../../../components/ui/button';
import {Select} from '../../../../components/ui/select';
import {Notice} from '../../../../components/ui/notice';
import {RouteDialog} from '../../../../components/route-dialog';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../../lib/staff-access';
import {loadFinanceAccountDetails,loadFinanceDestinationLinks} from '@overback/api';
import {ledgerMicros,ledgerDisplay,idSchema} from '@overback/validation';
import {saveDestinationLink,transitionFinanceAccount} from './actions';
export const dynamic='force-dynamic';
const root='/payments/accounts/details';
const states={pending:'بانتظار التفعيل',active:'نشط',closed:'مغلق'} as const;
const kinds={cash:'صندوق نقدي',bank:'بنك',wallet:'محفظة',supplier:'مورد'} as const;
const money=(v:string)=>ledgerDisplay(ledgerMicros(v));
const pageNumber=(v?:string)=>/^\d{1,5}$/.test(v??'')?Math.min(Number(v),10000):0;
export default async function FinanceDetails({searchParams}:{searchParams:Promise<{page?:string;dest?:string;link?:string;account?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,ap=pageNumber(p.page),dp=pageNumber(p.dest),selected=idSchema.safeParse(p.link);
 const enabled=process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true',lifecycleEnabled=enabled&&process.env.OVERBACK_FINANCE_POSTING_ENABLED==='true'&&access.role==='owner';
 const [accounts,destinations]=await Promise.all([loadFinanceAccountDetails(client,ap).catch(()=>null),loadFinanceDestinationLinks(client,dp).catch(()=>null)]);
 const accountKey=idSchema.safeParse(p.account),account=accountKey.success?accounts?.rows.find(a=>a.id===accountKey.data&&a.state!=='closed'):undefined;
 const target=selected.success?destinations?.rows.find(d=>d.id===selected.data&&d.subaccount_id===null):undefined;
 let options:Awaited<ReturnType<typeof loadFinanceAccountDetails>>['rows']|null=null;
 if(enabled&&target){try{const all:Awaited<ReturnType<typeof loadFinanceAccountDetails>>['rows']=[];let more=true;for(let i=0;i<3&&more;i++){const data=await loadFinanceAccountDetails(client,i);all.push(...data.rows);more=data.more}if(!more)options=all.filter(a=>a.kind===target.kind&&a.currency_code===target.currency_code&&a.state!=='closed')}catch{}}
 const href=(a:number,d:number)=>root+'?page='+a+'&dest='+d;
 return <AdminShell title="الأرصدة وربط الدفع" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <nav className="module-tabs"><Button asChild variant="outline"><Link href="/payments/accounts">الحسابات المالية</Link></Button><Button asChild variant="outline"><Link href="/payments/opening">التسويات الافتتاحية</Link></Button><Button asChild><Link href={root}>الأرصدة وربط الدفع</Link></Button></nav>
 <Notice>الأرصدة التالية من القيود المرحلة فقط. قبل الافتتاح لا تمثل الأرقام رصيداً فعلياً. الرصيد المدين موجب والدائن سالب. التفعيل والإغلاق من صلاحية المالك فقط. الإغلاق نهائي ويشترط صفراً وعدم وجود التزامات مرتبطة.</Notice>
 {!enabled&&<Notice>ربط وجهات الدفع معطل حتى اعتماد الإعدادات.</Notice>}
 {p.result==='transitioned'?<Notice>تم تحديث حالة الحساب.</Notice>:p.result==='linked'?<Notice>تم حفظ الربط دون تسجيل حركة مالية.</Notice>:p.result?<Notice error>تعذر حفظ الربط. تحقق من التوافق والصلاحيات.</Notice>:null}
 <Card className="grid gap-3"><h2 className="font-bold">الحسابات والأرصدة</h2>{!accounts?<Notice error>تعذر تحميل الحسابات وأرصدتها.</Notice>:!accounts.rows.length?<p>لا توجد حسابات في هذه الصفحة.</p>:<div className="overflow-x-auto"><table className="w-full text-sm text-start"><thead><tr>{['الحساب','النوع','الحالة','العملة','الرصيد الأصلي','الرصيد بالريال','الإجراء'].map(h=><th key={h} scope="col" className="p-2 text-start">{h}</th>)}</tr></thead><tbody>{accounts.rows.map(a=><tr key={a.id} className="border-t"><th scope="row" className="p-2 text-start">{a.label}</th><td>{kinds[a.kind]}</td><td>{states[a.state]}</td><td>{a.currency_code}</td><td>{a.opening_posted?<bdi>{money(a.original_balance)}</bdi>:'غير مرحل'}</td><td>{a.opening_posted?<bdi>{money(a.balance_yer)}</bdi>:'غير مرحل'}</td><td>{lifecycleEnabled&&a.opening_posted&&a.state!=='closed'?<Button asChild variant="outline"><Link href={href(ap,dp)+'&account='+a.id}>إدارة الحالة</Link></Button>:'—'}</td></tr>)}</tbody></table></div>}
 <div className="flex gap-2">{ap>0&&<Button asChild variant="outline"><Link href={href(ap-1,dp)}>السابق</Link></Button>}{accounts?.more&&<Button asChild variant="outline"><Link href={href(ap+1,dp)}>التالي</Link></Button>}</div></Card>
 <Card className="grid gap-3"><h2 className="font-bold">وجهات الدفع</h2>{!destinations?<Notice error>تعذر تحميل وجهات الدفع.</Notice>:!destinations.rows.length?<p>لا توجد وجهات في هذه الصفحة.</p>:<div className="overflow-x-auto"><table className="w-full text-sm text-start"><thead><tr>{['المزود','آخر الأحرف','العملة','المنطقة','حالة الوجهة','الحساب المالي','الربط'].map(h=><th key={h} scope="col" className="p-2 text-start">{h}</th>)}</tr></thead><tbody>{destinations.rows.map(d=><tr key={d.id} className="border-t"><th scope="row" className="p-2 text-start">{d.provider}</th><td><bdi>…{d.account_suffix}</bdi></td><td>{d.currency_code}</td><td>{d.region_name??'كل المناطق'}</td><td>{d.active?'نشطة':'معطلة'}</td><td>{d.account_label??'غير مرتبطة'}{d.account_state&&' — '+states[d.account_state]}</td><td>{enabled&&!d.subaccount_id?<Button asChild variant="outline"><Link href={href(ap,dp)+'&link='+d.id}>ربط</Link></Button>:'—'}</td></tr>)}</tbody></table></div>}
 <div className="flex gap-2">{dp>0&&<Button asChild variant="outline"><Link href={href(ap,dp-1)}>السابق</Link></Button>}{destinations?.more&&<Button asChild variant="outline"><Link href={href(ap,dp+1)}>التالي</Link></Button>}</div></Card>
 {lifecycleEnabled&&account?.opening_posted&&<RouteDialog title="إدارة حالة الحساب" closeHref={href(ap,dp)}><form action={transitionFinanceAccount} className="grid gap-3"><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="subaccount_id" value={account.id}/><input type="hidden" name="state" value={account.state==='pending'?'active':'closed'}/><p>{account.label} — {account.currency_code}</p><p>الرصيد: {money(account.original_balance)} {account.currency_code}</p><Notice>{account.state==='pending'?'تفعيل الحساب يسمح باستخدامه في العمليات المالية بعد بدء المحاسبة.':'إغلاق الحساب نهائي. يجب تصفية الرصيد وإيقاف الوجهات وتسوية الالتزامات.'}</Notice><label>السبب<Input name="note" required minLength={3} maxLength={500}/></label><label><input type="checkbox" name="confirmed" value="yes" required/> أؤكد تغيير حالة هذا الحساب.</label><SubmitButton disabled={account.state==='active'&&(ledgerMicros(account.original_balance)!==BigInt(0)||ledgerMicros(account.balance_yer)!==BigInt(0))}>{account.state==='pending'?'تفعيل الحساب':'إغلاق الحساب'}</SubmitButton></form></RouteDialog>}
 {enabled&&target&&<RouteDialog title="ربط وجهة دفع" closeHref={href(ap,dp)}>{!options?<Notice error>تعذر تحميل الحسابات كاملة أو تجاوز عددها الحد الحالي.</Notice>:<form action={saveDestinationLink} className="grid gap-3"><input type="hidden" name="destination_id" value={target.id}/><p>{target.provider} — {target.currency_code} — <bdi>…{target.account_suffix}</bdi></p><label>الحساب المالي المطابق<Select name="subaccount_id" required><option value="">اختر الحساب</option>{options.map(a=><option key={a.id} value={a.id}>{a.label} — {states[a.state]}</option>)}</Select></label><Notice>الربط دائم ويجب أن يطابق الحساب الفعلي نفسه في جميع المناطق. لا يسجل أي مبلغ.</Notice><label><input type="checkbox" name="confirmed" value="yes" required/> تأكدت من تطابق الحساب الفعلي.</label><SubmitButton disabled={!options.length}>حفظ الربط</SubmitButton></form>}</RouteDialog>}
 </AdminShell>
}
