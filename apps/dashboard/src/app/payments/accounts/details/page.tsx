import {FinanceNavigation} from '../../../../components/workspace-navigation';
import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../../../components/ui/disclosure';
import {Checkbox} from '../../../../components/ui/checkbox';
import {ResponsiveRecords} from '../../../../components/responsive-records';
import {PagePagination} from '../../../../components/page-pagination';
import {PageToolbar} from '../../../../components/page-toolbar';
import {Badge} from '../../../../components/ui/badge';
import {EmptyState} from '../../../../components/ui/empty-state';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../../components/module-loading';
import Link from '../../../../components/ui/pending-link';
import {randomUUID} from 'node:crypto';
import {Input} from '../../../../components/ui/input';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../../components/ui/card';
import {Button} from '../../../../components/ui/button';
import {Select} from '../../../../components/ui/select';
import {Notice} from '../../../../components/ui/notice';
import {RouteDialog} from '../../../../components/route-dialog';
import {SubmitButton} from '../../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {loadFinanceAccountDetails,loadFinanceDestinationLinks} from '@overback/api';
import {ledgerMicros,ledgerDisplay,idSchema} from '@overback/validation';
import {saveDestinationLink,transitionFinanceAccount} from './actions';
export const dynamic='force-dynamic';
const root='/payments/accounts/details';
const states={pending:'بانتظار التفعيل',active:'نشط',closed:'مغلق'} as const;
const kinds={cash:'صندوق نقدي',bank:'بنك',wallet:'محفظة',supplier:'مورد'} as const;
const money=(v:string)=>ledgerDisplay(ledgerMicros(v));
const pageNumber=(v?:string)=>/^\d{1,5}$/.test(v??'')?Math.min(Number(v),10000):0;
export default async function FinanceDetails({searchParams}:{searchParams:Promise<{page?:string;dest?:string;link?:string;account?:string;result?:string;linked?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 return <AdminShell title="الأرصدة وربط الدفع" role={access.role} active="payments">
 <FinanceNavigation active="details"/><PageToolbar title="الأرصدة وربط الدفع" pageHeading description="راجع حالة الحسابات والأرصدة وربط وجهات التحويل."/><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><Details client={client} owner={access.role==='owner'} searchParams={searchParams}/></Suspense></AdminShell>;
}
async function Details({client,owner,searchParams}:{client:Awaited<ReturnType<typeof serverAuth>>;owner:boolean;searchParams:Parameters<typeof FinanceDetails>[0]['searchParams']}){
 const p=await searchParams,ap=pageNumber(p.page),dp=pageNumber(p.dest),selected=idSchema.safeParse(p.link);
 const enabled=process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true',lifecycleEnabled=enabled&&process.env.OVERBACK_FINANCE_POSTING_ENABLED==='true'&&owner;
 const [accounts,destinations]=await Promise.all([loadFinanceAccountDetails(client,ap).catch(()=>null),loadFinanceDestinationLinks(client,dp).catch(()=>null)]);
 const accountKey=idSchema.safeParse(p.account),account=accountKey.success?accounts?.rows.find(a=>a.id===accountKey.data&&a.state!=='closed'):undefined;
 const selectedDestination=selected.success?destinations?.rows.find(d=>d.id===selected.data):undefined;
 const linked=idSchema.safeParse(p.linked);
 const target=selectedDestination?.subaccount_id===null?selectedDestination:undefined;
 let options:Awaited<ReturnType<typeof loadFinanceAccountDetails>>['rows']|null=null;
 if(enabled&&target){try{const all:Awaited<ReturnType<typeof loadFinanceAccountDetails>>['rows']=[];let more=true;for(let i=0;i<3&&more;i++){const data=i===ap&&accounts?accounts:await loadFinanceAccountDetails(client,i);all.push(...data.rows);more=data.more}if(!more)options=all.filter(a=>a.kind===target.kind&&a.currency_code===target.currency_code&&a.state!=='closed')}catch{}}
 const href=(a:number,d:number)=>root+'?page='+a+'&dest='+d;
 return <>
 <Card className="grid gap-2"><h2 className="font-bold">ربط الحساب وتفعيله</h2><p className="text-sm text-[var(--muted)]">اربط وجهة التحويل بالحساب المالي المطابق، ثم تأكد من أن الحساب المالي نشط قبل تفعيل الوجهة للعملاء.</p><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link href="/payments/accounts">إنشاء حساب مالي</Link></Button><Button asChild variant="outline"><Link href="/payments">العودة إلى حسابات التحويل</Link></Button></div><Disclosure><DisclosureTrigger className="cursor-pointer py-2 text-sm font-bold">ضوابط الأرصدة وإغلاق الحساب</DisclosureTrigger><DisclosureContent><Notice>الأرصدة من القيود المرحلة فقط. قبل الافتتاح لا تمثل رصيداً فعلياً. الرصيد المدين موجب والدائن سالب. التفعيل والإغلاق من صلاحية المالك فقط. الإغلاق نهائي ويشترط صفراً وعدم وجود التزامات مرتبطة.</Notice></DisclosureContent></Disclosure></Card>
 {!enabled&&<Notice>ربط وجهات الدفع معطل حتى اعتماد الإعدادات.</Notice>}
 {p.result==='created'?<Notice>أُنشئ الحساب المالي. لم يتم الربط بعد.</Notice>:p.result==='transitioned'?<Notice>تم تحديث حالة الحساب.</Notice>:p.result==='linked'?<Card className="grid gap-2"><Notice>تم حفظ الربط دون تسجيل حركة مالية.</Notice><p>تحقق من أن الحساب المالي نشط، ثم فعّل وجهة التحويل من صفحة حسابات التحويل.</p><Button asChild><Link href={linked.success?'/payments?page='+dp+'&edit='+linked.data:'/payments'}>متابعة إلى تفعيل وجهة التحويل</Link></Button></Card>:p.result?<Notice error>تعذر حفظ الربط. تحقق من التوافق والصلاحيات.</Notice>:null}
 <Card className="grid gap-3"><CardHeader><CardTitle>الحسابات والأرصدة</CardTitle><CardDescription>الرصيد الأصلي منفصل عن قيمته الدفترية بالريال.</CardDescription></CardHeader>{!accounts?<Notice error>تعذر تحميل الحسابات وأرصدتها.</Notice>:!accounts.rows.length?<EmptyState title="لا توجد حسابات في هذه الصفحة." description="راجع إعداد الحسابات المالية."/>:<ResponsiveRecords label="الحسابات والأرصدة" titleLabel="الحساب" columns={['النوع','الحالة','العملة','الرصيد الأصلي','الرصيد بالريال']} rows={accounts.rows.map(a=>({id:a.id,title:a.label,fields:[{label:'النوع',value:kinds[a.kind]},{label:'الحالة',value:<Badge tone={a.state==='active'?'success':a.state==='closed'?'neutral':'warning'}>{states[a.state]}</Badge>},{label:'العملة',value:a.currency_code},{label:'الرصيد الأصلي',value:a.opening_posted?<bdi>{money(a.original_balance)}</bdi>:'غير مرحل'},{label:'الرصيد بالريال',value:a.opening_posted?<bdi>{money(a.balance_yer)}</bdi>:'غير مرحل'}],footerActions:lifecycleEnabled&&a.opening_posted&&a.state!=='closed'?<Button asChild variant="outline" size="sm"><Link href={href(ap,dp)+'&account='+a.id}>إدارة الحالة</Link></Button>:<span className="text-xs text-muted-foreground">{a.state==='closed'?'مغلق':!lifecycleEnabled?'الإدارة غير متاحة':'بانتظار الافتتاح'}</span>}))}/>}
 <PagePagination page={ap} label="صفحات الحسابات" previousHref={ap>0?href(ap-1,dp):undefined} nextHref={accounts?.more&&ap<10000?href(ap+1,dp):undefined}/></Card>
 <Card className="grid gap-3"><CardHeader><CardTitle>وجهات الدفع</CardTitle><CardDescription>تحقق من حالة الربط قبل التفعيل.</CardDescription></CardHeader>{!destinations?<Notice error>تعذر تحميل وجهات الدفع.</Notice>:!destinations.rows.length?<EmptyState title="لا توجد وجهات في هذه الصفحة." description="أضف وجهة من حسابات التحويل."/>:<ResponsiveRecords label="وجهات الدفع" titleLabel="المزود" columns={['آخر الأحرف','العملة','المنطقة','حالة الوجهة','الحساب المالي']} rows={destinations.rows.map(d=>({id:d.id,title:d.provider,fields:[{label:'آخر الأحرف',value:<bdi>…{d.account_suffix}</bdi>},{label:'العملة',value:d.currency_code},{label:'المنطقة',value:d.region_name??'كل المناطق'},{label:'حالة الوجهة',value:<Badge tone={d.active?'success':'neutral'}>{d.active?'نشط':'غير نشط'}</Badge>},{label:'الحساب المالي',value:(d.account_label??'غير مرتبطة')+(d.account_state?' — '+states[d.account_state]:'')}],footerActions:enabled&&!d.subaccount_id?<Button asChild variant="outline" size="sm"><Link href={href(ap,dp)+'&link='+d.id}>ربط الحساب</Link></Button>:d.subaccount_id?<Button asChild variant="ghost" size="sm"><Link href={'/payments?page='+dp+'&edit='+d.id}>إدارة الوجهة</Link></Button>:<span className="text-xs text-muted-foreground">الربط غير متاح</span>}))}/>}
 <PagePagination page={dp} label="صفحات وجهات الدفع" previousHref={dp>0?href(ap,dp-1):undefined} nextHref={destinations?.more&&dp<10000?href(ap,dp+1):undefined}/></Card>
 {selected.success&&!selectedDestination&&<Notice error>تعذر العثور على الوجهة في هذه الصفحة. حدّث قائمة وجهات الدفع.</Notice>}
 {selectedDestination&&selectedDestination.subaccount_id!==null&&<Card className="grid gap-2"><h2 className="font-bold">حالة ربط الوجهة المحددة</h2><p>{selectedDestination.provider} — {selectedDestination.currency_code}</p><p>{selectedDestination.account_label??'الحساب المالي'} — {selectedDestination.account_state?states[selectedDestination.account_state]:'حالة غير معروفة'}</p><Notice>{selectedDestination.account_state==='active'?'الحساب المالي نشط. يمكنك مراجعة الشعار وحالة الوجهة في صفحة التحويل.':selectedDestination.account_state==='closed'?'الربط دائم والحساب مغلق. أنشئ وجهة جديدة بحساب صالح.':'أكمل تفعيل الحساب المالي قبل تفعيل الوجهة.'}</Notice><Button asChild variant="outline"><Link href={'/payments?page='+dp+'&edit='+selectedDestination.id}>العودة إلى تعديل وجهة التحويل</Link></Button></Card>}
 {lifecycleEnabled&&account?.opening_posted&&<RouteDialog title="إدارة حالة الحساب" closeHref={href(ap,dp)}><form action={transitionFinanceAccount} className="grid gap-3"><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="subaccount_id" value={account.id}/><input type="hidden" name="state" value={account.state==='pending'?'active':'closed'}/><p>{account.label} — {account.currency_code}</p><p>الرصيد: {money(account.original_balance)} {account.currency_code}</p><Notice>{account.state==='pending'?'تفعيل الحساب يسمح باستخدامه في العمليات المالية بعد بدء المحاسبة.':'إغلاق الحساب نهائي. يجب تصفية الرصيد وإيقاف الوجهات وتسوية الالتزامات.'}</Notice><label>السبب<Input name="note" required minLength={3} maxLength={500}/></label><label><Checkbox name="confirmed" value="yes" required/> أؤكد تغيير حالة هذا الحساب.</label><SubmitButton disabled={account.state==='active'&&(ledgerMicros(account.original_balance)!==BigInt(0)||ledgerMicros(account.balance_yer)!==BigInt(0))}>{account.state==='pending'?'تفعيل الحساب':'إغلاق الحساب'}</SubmitButton></form></RouteDialog>}
 {enabled&&target&&<RouteDialog title="ربط وجهة دفع" closeHref={href(ap,dp)}>{!options?<Notice error>تعذر تحميل الحسابات كاملة أو تجاوز عددها الحد الحالي.</Notice>:<form action={saveDestinationLink} className="grid gap-3"><input type="hidden" name="destination_id" value={target.id}/><input type="hidden" name="dest" value={dp}/>{p.result==='created'&&<Notice>تم إنشاء الحساب. راجع الاسم والعملة ثم أكّد الربط.</Notice>}<p>{target.provider} — {target.currency_code} — <bdi>…{target.account_suffix}</bdi></p>{!!options.length&&<label>الحساب المالي المطابق<Select name="subaccount_id" required><option value="">اختر الحساب</option>{options.map(a=><option key={a.id} value={a.id}>{a.label} — {states[a.state]}</option>)}</Select></label>}{!options.length&&<Notice error>لا يوجد حساب مالي مطابق. أنشئ حساباً من النوع والعملة نفسيهما أولاً.</Notice>}{!options.length&&<Button asChild variant="outline"><Link href={'/payments/accounts?kind='+target.kind+'&currency='+target.currency_code+'&dest='+dp+'&link='+target.id}>إضافة حساب مالي مطابق</Link></Button>}{!!options.length&&<><Notice>الربط دائم ويجب أن يطابق الحساب الفعلي نفسه في جميع المناطق. لا يسجل أي مبلغ.</Notice><label><Checkbox name="confirmed" value="yes" required/> تأكدت من تطابق الحساب الفعلي.</label><SubmitButton disabled={!options.length}>حفظ الربط</SubmitButton></>}</form>}</RouteDialog>}
 </>;
}
