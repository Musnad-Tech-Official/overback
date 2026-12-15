import {Checkbox} from '../../../components/ui/checkbox';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {EmptyState} from '../../../components/ui/empty-state';
import {OperationDialog} from '../../../components/operation-dialog';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {ArrowRight} from 'lucide-react';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import Link from '../../../components/ui/pending-link';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadFailedPrepaidRefunds,loadTransferQueue} from '@overback/api';
import {FinanceNavigation} from '../../../components/workspace-navigation';
import {recordRefund,cancelPaidOrder} from './actions';
import {returnFailureMessage} from '../../../lib/return-feedback';
import {idSchema} from '@overback/validation';
export const dynamic='force-dynamic';
export default async function FailedRefunds({searchParams}:{searchParams:Promise<{page?:string;result?:string;order?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED!=='true')redirect('/payments');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 return <AdminShell title="استرداد الطلبات غير المسلمة" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='accountant'} inventory={access.role!=='accountant'} orders={access.role!=='accountant'} payments active="payments">
 <FinanceNavigation active="refunds"/><PageToolbar title="استرداد الطلبات غير المسلمة" description="متابعة رد المبالغ المدفوعة من الحساب الأصلي."><Button asChild variant="outline" size="sm"><Link href="/payments"><ArrowRight aria-hidden="true"/>المدفوعات</Link></Button></PageToolbar>
 <Notice>يظهر الطلب المدفوع بالتحويل بعد فشل توصيله واستلامه في المخزن أو إلغائه قبل الشحن. ادفع كامل المبلغ فعلياً من الحساب الأصلي ثم سجل العملية؛ لا ينفذ النظام حوالة تلقائية.</Notice>
 {p.result&&<Notice error={!['saved','cancelled'].includes(p.result)}>{p.result==='saved'?'تم تسجيل الاسترداد.':p.result==='cancelled'?'تم إلغاء الطلب وتحرير الحجز. المبلغ بانتظار الاسترداد.':returnFailureMessage(p.result)}</Notice>}
 <Card className="grid gap-3"><CardHeader><CardTitle className="text-base">إلغاء طلب محوّل قبل الشحن</CardTitle><CardDescription>إجراء مستقل عن دفع الاسترداد.</CardDescription></CardHeader><CardContent><Notice>يمنع الإلغاء خروج الشحنة ويحرر حجز البضاعة. لا تسجل الاسترداد إلا بعد دفع المبلغ فعلياً.</Notice><Suspense key={p.order??'none'} fallback={<ModuleLoading/>}><Cancellation client={client} order={p.order}/></Suspense></CardContent></Card>
 <Suspense key={page+':'+(p.result??'')} fallback={<ModuleLoading/>}><RefundQueue client={client} page={page}/></Suspense></AdminShell>
}
async function RefundQueue({client,page}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number}){
 const data=await loadFailedPrepaidRefunds(client,page).catch(()=>null);
 return <>{!data?<Notice error>تعذر تحميل قائمة الاسترداد.</Notice>:!data.rows.length?<EmptyState title="لا توجد طلبات مؤهلة." description="تظهر هنا الطلبات المحولة المؤهلة للاسترداد."/>:data.rows.map(r=><Card key={r.order_id} className="grid gap-3"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">طلب {r.order_id.slice(0,8)}</CardTitle><Badge tone={r.status==='refunded'?'success':'warning'}>{r.status==='refunded'?'تم الاسترداد':'بانتظار الاسترداد'}</Badge></div><CardDescription>الحساب الأصلي: {r.account_label}</CardDescription></CardHeader><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">مبلغ الاسترداد</span><bdi className="text-xl font-bold tabular-nums">{r.amount} {r.currency_code}</bdi></CardContent>{r.status==='refunded'?<Notice>تم الاسترداد — {r.reference}</Notice>:<OperationDialog label="تسجيل الاسترداد المدفوع"><form action={recordRefund} className="grid gap-3"><input type="hidden" name="order" value={r.order_id}/><input type="hidden" name="account" value={r.account_id}/><label>مرجع رد الأموال<Input name="reference" required minLength={3} maxLength={120}/></label><label>الملاحظات<Input name="note" required minLength={3} maxLength={500}/></label><label><Checkbox name="confirmed" value="yes" required/> دفعت كامل المبلغ فعلياً للعميل.</label><Button type="submit" pendingLabel="جارٍ تسجيل الاسترداد…">تسجيل الاسترداد</Button></form></OperationDialog>}</Card>)}
 <PagePagination page={page} previousHref={page>0?'/payments/failed-refunds?page='+(page-1):undefined} nextHref={data?.more&&page<10000?'/payments/failed-refunds?page='+(page+1):undefined}/></>;
}

async function Cancellation({client,order}:{client:Awaited<ReturnType<typeof serverAuth>>;order?:string}){
 const id=idSchema.safeParse(order);
 const back=<Button asChild variant="outline"><Link href="/payments?tab=review&status=verified">اختيار تحويل معتمد</Link></Button>;
 if(!id.success)return <div className="grid gap-2"><p className="text-sm text-muted-foreground">اختر الطلب من قائمة الحوالات المعتمدة بدل كتابة معرفه. يتحقق النظام من أهلية الإلغاء قبل تسجيله.</p>{back}</div>;
 const queue=await loadTransferQueue(client,0,'verified',id.data).catch(()=>null);
 const t=queue?.rows.find(row=>row.order_id===id.data);
 if(!t)return <div className="grid gap-2"><Notice error>تعذر التحقق من حوالة معتمدة للطلب المحدد.</Notice>{back}</div>;
 return <div className="grid gap-3"><Card><CardHeader><CardTitle className="text-base">طلب {t.order_id.slice(0,8)}</CardTitle><CardDescription>{t.destination_snapshot.provider} · {t.verified_amount} {t.currency_code}</CardDescription></CardHeader><p className="text-sm">مرجع التحويل: <bdi>{t.verified_reference}</bdi></p></Card><Notice>اعتماد الحوالة لا يعني أن الطلب مؤهل للإلغاء. تحقق من عدم شحنه؛ يرفض الخادم أي طلب غير مؤهل.</Notice><div className="flex flex-wrap gap-2">{back}<OperationDialog label="مراجعة إلغاء الطلب المحدد"><form action={cancelPaidOrder} className="grid gap-3"><input type="hidden" name="order" value={t.order_id}/><label>سبب الإلغاء<Input name="note" required minLength={3} maxLength={500}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> أؤكد إلغاء الطلب بالتنسيق مع العميل والمخزن.</label><Button type="submit" variant="danger" pendingLabel="جارٍ الإلغاء…">تأكيد إلغاء الطلب</Button></form></OperationDialog></div></div>;
}
