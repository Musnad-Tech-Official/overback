import {FinanceNavigation} from '../../../components/workspace-navigation';
import {Checkbox} from '../../../components/ui/checkbox';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {OperationDialog} from '../../../components/operation-dialog';
import {EmptyState} from '../../../components/ui/empty-state';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {Select} from '../../../components/ui/select';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {SubmitButton} from '../../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadCollectionQueue,loadSettlementCashOptions} from '@overback/api';
import {receiveCollection} from './actions';
export const dynamic='force-dynamic';
export default async function CollectionsPage({searchParams}:{searchParams:Promise<{settled?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,settled=p.settled==='1',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,flagsEnabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true'&&process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true';
 return <AdminShell title="تسوية تحصيل المندوبين" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <FinanceNavigation active="collections"/><PageToolbar title="تحصيل المندوبين" description="راجع العهدة وسجل النقد المستلم فعليًا."/><nav className="flex flex-wrap gap-2" aria-label="حالة التحصيل"><Button asChild variant={!settled?'secondary':'outline'}><Link href="/payments/collections" aria-current={!settled?'page':undefined}>بعهدة المندوب</Link></Button><Button asChild variant={settled?'secondary':'outline'}><Link href="/payments/collections?settled=1" aria-current={settled?'page':undefined}>تم الاستلام</Link></Button></nav>
 <Suspense key={String(settled)+':'+page+':'+(p.result??'')} fallback={<ModuleLoading/>}><Queue client={client} settled={settled} page={page} flagsEnabled={flagsEnabled} result={p.result}/></Suspense></AdminShell>;
}
async function Queue({client,settled,page,flagsEnabled,result}:{client:Awaited<ReturnType<typeof serverAuth>>;settled:boolean;page:number;flagsEnabled:boolean;result?:string}){
 const [data,options]=await Promise.all([loadCollectionQueue(client,settled,page).catch(()=>null),!settled&&flagsEnabled?loadSettlementCashOptions(client).catch(()=>null):Promise.resolve(null)]);
 const enabled=flagsEnabled&&options?.enabled===true&&!options.truncated;
 const href=(n:number)=>'/payments/collections?settled='+(settled?'1':'0')+'&page='+n;
 return <>
 {!settled&&!flagsEnabled&&<Notice>التسوية الفعلية غير مفعلة حتى اكتمال المحاسبة.</Notice>}{!settled&&flagsEnabled&&!options&&<Notice error>تعذر التحقق من الصناديق المالية. حدّث الصفحة قبل تسجيل الاستلام.</Notice>}{!settled&&flagsEnabled&&options&&!options.enabled&&<Notice>المحاسبة غير مفعلة بعد.</Notice>}{options?.truncated&&<Notice error>تجاوز عدد الصناديق حد الاختيار الآمن.</Notice>}
 {result==='saved'?<Notice>تم تسجيل الاستلام. يمكنك مراجعة سجل العمليات المستلمة.</Notice>:result==='amount-mismatch'?<Notice error>المبلغ لا يطابق التحصيل المسجل. راجع العهدة ولا تسجل مبلغاً غير مطابق.</Notice>:result==='settlement-conflict'?<Notice error>سُجلت تسوية مختلفة لهذا الطلب. راجع سجل الاستلام قبل إعادة المحاولة.</Notice>:result==='account-unavailable'?<Notice error>الصندوق غير نشط أو لا يطابق العملة. اختر صندوقاً صالحاً.</Notice>:result==='journal-required'?<Notice error>قيد التسليم المالي غير مكتمل. راجع المحاسبة قبل الاستلام.</Notice>:result==='disabled'?<Notice error>التسوية غير مفعلة.</Notice>:result?<Notice error>تعذر تأكيد تسجيل الاستلام. راجع السجل قبل إعادة المحاولة.</Notice>:null}
 {!data?<Notice error>تعذر تحميل التحصيلات.</Notice>:!data.rows.length?<EmptyState title="لا توجد تحصيلات في هذه الحالة." description="تظهر هنا تحصيلات المندوبين حسب حالة الاستلام."/>:data.rows.map(o=><Card key={o.order_id} className="operation-card grid gap-3"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">طلب {o.order_id.slice(0,8)}</CardTitle><Badge tone={o.received_at?'success':'warning'}>{o.received_at?'تم الاستلام':'بعهدة المندوب'}</Badge></div><CardDescription>{o.courier_label}</CardDescription></CardHeader><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">المبلغ المحصل</span><bdi className="text-xl font-bold tabular-nums">{o.amount} {o.currency_code}</bdi><p className="text-xs text-muted-foreground">القيمة الأساسية المسجلة: {o.amount_yer} ر.ي</p></CardContent><p>وقت التحصيل: {new Date(o.collected_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p>{o.received_at?<p>وقت الاستلام: {new Date(o.received_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})} · تم استلام {o.received_amount} {o.currency_code} · {o.note} · {o.receiving_account_label??'استلام سابق بلا حساب مرتبط'}</p>:<OperationDialog label="تسجيل استلام التحصيل"><form action={receiveCollection} className="grid gap-3"><input type="hidden" name="order_id" value={o.order_id}/>{enabled&&!options?.accounts.some(a=>a.currency_code===o.currency_code)&&<Notice error>لا يوجد صندوق نشط بالعملة المطلوبة. أضف أو فعّل صندوقاً مطابقاً من الحسابات المالية.</Notice>}<label>الصندوق المستلم<Select name="subaccount_id" required defaultValue={options?.accounts.filter(a=>a.currency_code===o.currency_code).length===1?options.accounts.find(a=>a.currency_code===o.currency_code)?.id??'':''} disabled={!enabled||!options?.accounts.some(a=>a.currency_code===o.currency_code)}><option value="">اختر صندوقاً بنفس العملة</option>{options?.accounts.filter(a=>a.currency_code===o.currency_code).map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</Select></label><label>المبلغ المستلم فعلياً ({o.currency_code})<Input name="amount" inputMode="decimal" required disabled={!enabled}/></label><label>ملاحظة الاستلام<Input name="note" minLength={3} maxLength={500} required disabled={!enabled}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required disabled={!enabled}/> استلمت فعلياً كامل المبلغ من المندوب بنفس العملة.</label><SubmitButton disabled={!enabled||!options?.accounts.some(a=>a.currency_code===o.currency_code)}>تسجيل الاستلام</SubmitButton></form></OperationDialog>}</Card>)}
 <PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={data?.more&&page<10000?href(page+1):undefined}/>
 </>
}
