import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import type {Metadata} from 'next';
import {Brand} from '../../components/brand';
import {ThemeSwitch} from '../../components/theme-switch';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Input} from '../../components/ui/input';
import {Notice} from '../../components/ui/notice';
import {SubmitButton} from '../../components/ui/submit-button';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {courierView,courierRows,courierPhone,courierCustody,type CourierView} from '../../lib/courier-workspace';
import {loadCourierQueue,loadCourierWorkspaceQueue,loadCourierWorkspaceSummary,orderStatusLabels} from '@overback/api';
import {updateDelivery} from './actions';
import {logout} from '../actions';
import {InstallDashboard} from '../../components/dashboard-pwa';
import {CourierRefresh} from './refresh';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'أوفر باك | المندوب',manifest:'/dashboard.webmanifest'};
const tabs:ReadonlyArray<[CourierView,string]>=[['all','الكل'],['tasks','مهامي'],['history','السجل'],['cash','العهدة']];
export default async function CourierPage({searchParams}:{searchParams:Promise<{page?:string;result?:string;view?:string}>}){
 if(!hasAuthConfig())redirect('/');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||access.role!=='courier')redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0,enabled=process.env.OVERBACK_DISPATCH_TEST_ENABLED==='true',view=courierView(p.view??(process.env.OVERBACK_COURIER_WORKSPACE_ENABLED==='true'?'tasks':'all'));
 const href=(v:CourierView,n=0)=>'/courier?view='+v+'&page='+n;
 return <div className="courier-shell"><header className="courier-header"><Brand compact/><div className="flex items-center gap-2"><ThemeSwitch compact/><form action={logout}><SubmitButton variant="outline">خروج</SubmitButton></form></div></header>
 <main className="courier-main"><div className="courier-intro"><div><h1>مهام التوصيل</h1></div><CourierRefresh/></div>
 <details className="courier-install-settings"><summary>إعدادات التطبيق وتثبيته</summary><InstallDashboard label="تثبيت تطبيق المندوب"/></details>
 {!enabled&&<Notice>وضع المعاينة — تسجيل نتائج التسليم والتحصيل غير متاح بعد.</Notice>}
 {p.result==='saved'?<Notice>تم تسجيل نتيجة التوصيل.</Notice>:p.result==='disabled'?<Notice>عملية التسليم غير مفعلة حالياً.</Notice>:p.result==='amount-mismatch'?<Notice error>المبلغ المستلم لا يطابق المبلغ المطلوب. تحقق منه قبل التسليم.</Notice>:p.result==='state-changed'?<Notice error>تغيرت حالة الطلب أو سُجلت نتيجة مختلفة. حدّث المهام وراجع السجل.</Notice>:p.result==='payment-pending'?<Notice error>لم يُعتمد التحويل بعد. تواصل مع الإدارة.</Notice>:p.result==='journal-required'?<Notice error>لم يكتمل القيد المالي للطلب. راجع الإدارة.</Notice>:p.result?<Notice error>تعذر تأكيد حفظ العملية. حدّث المهام وراجع السجل قبل المحاولة.</Notice>:null}
 <nav className="courier-tabs courier-desktop-tabs" aria-label="عرض مهام المندوب">{tabs.map(([id,label])=><Link key={id} href={href(id,0)} aria-current={view===id?'page':undefined}>{label}</Link>)}</nav>
 <Suspense key={view+':'+page} fallback={<ModuleLoading/>}><CourierBody client={client} view={view} page={page} enabled={enabled}/></Suspense>
 </main><nav className="admin-mobile-bar courier-bottom-bar" aria-label="التنقل السريع">{tabs.map(([id,label])=><Link key={id} href={href(id,0)} aria-current={view===id?'page':undefined}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={id==='all'?'M4 5h16v14H4z M4 10h16 M9 5v14':id==='tasks'?'M3 5h12v13H3z M15 10h4l3 4v4h-7 M7 18v2 M19 18v2':id==='history'?'M12 8v5l3 2 M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18':'M3 6h18v12H3z M3 10h18 M7 15h4'}/></svg><span>{label}</span></Link>)}</nav></div>
}

async function CourierBody({client,view,page,enabled}:{client:Awaited<ReturnType<typeof serverAuth>>;view:CourierView;page:number;enabled:boolean}){
 const href=(v:CourierView,n=0)=>'/courier?view='+v+'&page='+n;
 const global=process.env.OVERBACK_COURIER_WORKSPACE_ENABLED==='true';
 const [data,summary]=await Promise.all([
 (global?loadCourierWorkspaceQueue(client,view,page):loadCourierQueue(client,page)).catch(()=>null),
 global?loadCourierWorkspaceSummary(client).catch(()=>null):Promise.resolve(null)
 ]);
 const rows=data?courierRows(data.rows,view):[],custody=global?summary?.custody??null:data?courierCustody(data.rows):null;
 return <> {(summary||(!global&&data))&&<div className="courier-summary"><div><small>{global?'قيد التوصيل':'مهام الصفحة الحالية'}</small><strong>{summary?.tasks??data?.rows.filter(r=>r.status==='out_for_delivery').length}</strong></div><div><small>{global?'تم التسليم':'تم التسليم في الصفحة'}</small><strong>{summary?.delivered??data?.rows.filter(r=>r.status==='delivered').length}</strong></div></div>}

 {data&&(!global||page>0||data.more)&&<p className="text-sm">الصفحة {page+1}{!global?' · النتائج والأعداد لهذه الصفحة فقط.':''}</p>}
 {global&&!summary&&<Notice error>تعذر تحميل ملخص المهام والعهدة. يمكنك تحديث البيانات.</Notice>}
 {view==='cash'&&(data||summary)&&<Card className="grid gap-2"><h2 className="font-bold">{global?'إجمالي عهدتك غير المسوّاة':'المبالغ غير المسوّاة في هذه الصفحة'}</h2>{custody===null?<Notice error>تعذر حساب الإجمالي من البيانات الحالية.</Notice>:custody.length?custody.map(c=><div key={c.currency} className="courier-amount"><bdi>{c.amount} {c.currency}</bdi></div>):<p>{global?'لا توجد مبالغ غير مسوّاة.':'لا توجد مبالغ غير مسوّاة في الصفحة.'}</p>}<p className="text-sm">لا تجمع العملات معاً. التسوية تتم بواسطة المحاسب فقط.</p></Card>}
 {!data?<Notice error>تعذر تحميل مهام التوصيل. تحقق من الاتصال واضغط تحديث.</Notice>:!rows.length?<Card className="courier-empty"><div className="courier-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 5h12v13H3z M15 10h4l3 4v4h-7"/><circle cx="7" cy="19" r="2"/><circle cx="19" cy="19" r="2"/></svg></div><h2>{page>0?'لا توجد نتائج في هذه الصفحة':view==='tasks'?'لا توجد مهام توصيل حالياً':view==='history'?'لا توجد عمليات سابقة':view==='cash'?'لا توجد مبالغ بانتظار التسوية':'لا توجد طلبات مسندة إليك'}</h2><p>{view==='tasks'?'ستظهر طلباتك هنا بعد إسنادها إليك من الإدارة.':'ستظهر العمليات هنا عند توفرها.'}</p>{view!=='all'&&<Button asChild variant="ghost"><Link href={href('all')}>عرض الكل</Link></Button>}</Card>:rows.map(o=><Card key={o.order_id} className="courier-order grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">طلب <bdi>{o.order_id.slice(0,8)}</bdi></h2><span className={'courier-status '+(o.status==='out_for_delivery'?'courier-active':o.status==='delivered'?'courier-delivered':'')}>{orderStatusLabels[o.status]}</span></div><p>{o.area_name}</p>
 {o.status==='out_for_delivery'&&<><div className="courier-address"><strong>{o.recipient}</strong><p>{o.details}</p><bdi>{o.phone}</bdi>{courierPhone(o.phone)&&<Button asChild variant="outline"><a href={courierPhone(o.phone)!}>اتصال بالعميل</a></Button>}</div>
 <div className="courier-amount">{o.payment_method==='cash_on_delivery'?<><small>المبلغ المطلوب عند الاستلام</small><strong><bdi>{o.due_at_delivery} {o.currency_code}</bdi></strong></>:<strong>مدفوع بالتحويل — لا تستلم مبلغاً إضافياً</strong>}</div>
 {enabled&&<><details className="courier-action"><summary>تأكيد التسليم</summary><form action={updateDelivery} className="grid gap-3 mt-3"><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="outcome" value="delivered"/>{o.payment_method==='cash_on_delivery'?<label>المبلغ المستلم فعلياً ({o.currency_code})<Input name="amount" inputMode="decimal" required/></label>:<input type="hidden" name="amount" value="0"/>}<label>ملاحظة التسليم<Input name="note" required minLength={3} maxLength={500}/></label><label className="courier-check"><input type="checkbox" name="confirmed" value="yes" required/> سلمت كامل الطلب وتحققت من المبلغ المطلوب.</label><SubmitButton>تأكيد التسليم</SubmitButton></form></details>
 <details className="courier-action"><summary>تعذر التوصيل</summary><form action={updateDelivery} className="grid gap-3 mt-3"><input type="hidden" name="order_id" value={o.order_id}/><input type="hidden" name="outcome" value="delivery_failed"/><input type="hidden" name="amount" value="0"/><label>سبب التعذر<Input name="note" minLength={3} maxLength={500} required/></label><label className="courier-check"><input type="checkbox" name="confirmed" value="yes" required/> لم أستلم أي مبلغ وسأعيد البضاعة للمخزن.</label><SubmitButton variant="outline">تسجيل تعذر التوصيل</SubmitButton></form></details></>}</>}
 {o.collected_amount!==null&&<div className="courier-amount"><small>{o.settled_at?'تم التسليم للمحاسب':'بعهدتك حتى التسوية'}</small><strong><bdi>{o.collected_amount} {o.currency_code}</bdi></strong></div>}{o.outcome_note&&<p>{o.outcome_note}</p>}
 </Card>)}
 <div className="courier-pagination">{page>0&&<Button asChild variant="outline"><Link href={href(view,page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(view,page+1)}>التالي</Link></Button>}</div>
</>;
}
