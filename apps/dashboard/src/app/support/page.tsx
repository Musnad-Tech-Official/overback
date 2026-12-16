import {PagePagination} from '../../components/page-pagination';
import {EmptyState} from '../../components/ui/empty-state';
import {PageToolbar} from '../../components/page-toolbar';
import {Checkbox} from '../../components/ui/checkbox';
import {Textarea} from '../../components/ui/textarea';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../components/ui/card';
import {Badge} from '../../components/ui/badge';
import {MarketingNavigation} from '../../components/workspace-navigation';
import {OperationDialog} from '../../components/operation-dialog';
import {ArrowRight,Image,MessageCircle,Send} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {SubmitButton} from '../../components/ui/submit-button';
import {Notice} from '../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {idSchema,supportStateSchema} from '@overback/validation';
import {loadSupportImageIds,loadSupportTickets,loadSupportThread} from '@overback/api';
import {supportAction} from './actions';
export const dynamic='force-dynamic';
const labels={open:'مفتوحة',closed:'مغلقة'} as const;
export default async function SupportPage({searchParams}:{searchParams:Promise<{ticket?:string;state?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_SUPPORT_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='support'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'))redirect('/');
 return <AdminShell title="خدمة العملاء" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='support'} inventory={access.role!=='support'} orders={access.role!=='support'} active="content"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams} admin={access.role!=='support'}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams,admin}:{admin:boolean;client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof SupportPage>[0]['searchParams']}){
 const p=await searchParams,ticket=idSchema.safeParse(p.ticket),s=supportStateSchema.safeParse(p.state),state=s.success?s.data:'open',page=/^\d{1,5}$/.test(p.page??'')?Math.min(Number(p.page),10000):0;
 const list=ticket.success?null:await loadSupportTickets(client,true,state,page).catch(()=>null),thread=ticket.success?await loadSupportThread(client,ticket.data,true).catch(()=>null):null;
 const images=thread&&process.env.OVERBACK_SUPPORT_IMAGES_ENABLED==='true'?await loadSupportImageIds(client,thread.id).catch(()=>null):[];
 const href=(n:number)=>'/support?state='+state+'&page='+n;
 return <>
 {admin&&<MarketingNavigation active="support"/>}<PageToolbar title={ticket.success?"المحادثة":"صندوق تذاكر الدعم"}  >{ticket.success&&<Button asChild size="sm" variant="outline"><Link href={href(page)}><ArrowRight aria-hidden="true"/>التذاكر</Link></Button>}</PageToolbar>
 {!ticket.success&&<nav className="module-tabs" aria-label="حالة التذكرة"><Button asChild variant={state==='open'&&!ticket.success?'default':'outline'}><Link href="/support?state=open">مفتوحة</Link></Button><Button asChild variant={state==='closed'&&!ticket.success?'default':'outline'}><Link href="/support?state=closed">مغلقة</Link></Button></nav>}
 <Notice>التذاكر خاصة. لا تطلب كلمة المرور أو رموز التحقق أو بيانات الدفع الحساسة.</Notice>
 {p.result==='saved'?<Notice>تم حفظ العملية.</Notice>:p.result?<Notice error>تعذر تنفيذ العملية.</Notice>:null}
 {ticket.success?thread?<Card className="grid gap-3"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="break-words">{thread.subject}</CardTitle><Badge tone={thread.state==='open'?'warning':'neutral'}>{labels[thread.state]}</Badge></div><CardDescription>محادثة خاصة بين العميل والدعم</CardDescription></CardHeader>{thread.order_id&&(admin?<Button asChild variant="outline"><Link href={'/orders?order='+thread.order_id}>عرض الطلب المرتبط</Link></Button>:<p>طلب مرتبط: {thread.order_id.slice(0,8)}</p>)}<CardContent className="grid gap-3 px-0">{thread.messages.map(m=><div key={m.id} className={'grid max-w-[90%] gap-2 rounded-lg border p-3 '+(m.sender==='staff'?'ms-auto bg-muted/40':'me-auto bg-background')}><strong>{m.sender==='staff'?'الدعم':'العميل'}</strong><p className="whitespace-pre-wrap break-words">{m.body}</p>{images?.includes(m.id)&&<a href={'/support/image/'+thread.id+'/'+m.id} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary"><Image className="size-4" aria-hidden="true"/>عرض الصورة المرفقة</a>}<small>{new Date(m.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</small></div>)}</CardContent>
 {images===null&&<Notice error>تعذر تحميل المرفقات.</Notice>}{thread.state==='open'&&<><form action={supportAction} className="grid gap-2"><input type="hidden" name="ticket" value={thread.id}/><input type="hidden" name="return_state" value={state}/><input type="hidden" name="return_page" value={page}/><input type="hidden" name="action" value="reply"/><input type="hidden" name="id" value={randomUUID()}/><label>الرد<Textarea className="w-full rounded-md border bg-transparent p-3" name="body" required minLength={3} maxLength={2000} rows={4}/></label><SubmitButton><Send aria-hidden="true"/>إرسال الرد</SubmitButton></form><OperationDialog label="إغلاق التذكرة"><form action={supportAction} className="grid gap-3"><input type="hidden" name="ticket" value={thread.id}/><input type="hidden" name="return_state" value={state}/><input type="hidden" name="return_page" value={page}/><input type="hidden" name="action" value="close"/><label><Checkbox name="confirmed" value="yes" required/> تأكيد إغلاق التذكرة</label><SubmitButton variant="outline">إغلاق التذكرة</SubmitButton></form></OperationDialog></>}
 </Card>:<Notice error>تعذر تحميل التذكرة.</Notice>:!list?<Notice error>تعذر تحميل قائمة الدعم.</Notice>:!list.rows.length?<EmptyState title="لا توجد تذاكر في هذه الحالة." description="ستظهر محادثات العملاء هنا عند توفرها."/>:<Card className="!p-0 !gap-0 divide-y divide-border">{list.rows.map(t=><Link key={t.id} href={href(page)+'&ticket='+t.id} className="flex min-h-16 min-w-0 items-center gap-3 px-3 py-2.5 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><MessageCircle aria-hidden="true" className="size-5 shrink-0 text-primary"/><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{t.subject}</h2><p className="text-xs text-muted-foreground">{new Date(t.updated_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p></div><Badge tone={t.state==='open'?'warning':'neutral'}>{labels[t.state]}</Badge></Link>)}</Card>}
 {!ticket.success&&<PagePagination page={page} previousHref={page>0?href(page-1):undefined} nextHref={list?.more&&page<10000?href(page+1):undefined}/>}
 </>;
}
