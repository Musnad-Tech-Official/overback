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
import {Card} from '../../components/ui/card';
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
 <PageToolbar title="صندوق تذاكر الدعم" description="تابع محادثات العملاء والطلبات المرتبطة بها."/>
 <nav className="module-tabs" aria-label="حالة التذكرة">{admin&&<Button asChild variant="outline"><Link href="/content">المحتوى</Link></Button>}<Button asChild variant={state==='open'&&!ticket.success?'default':'outline'}><Link href="/support?state=open">مفتوحة</Link></Button><Button asChild variant={state==='closed'&&!ticket.success?'default':'outline'}><Link href="/support?state=closed">مغلقة</Link></Button></nav>
 <Notice>التذاكر خاصة. لا تطلب كلمة المرور أو رموز التحقق أو بيانات الدفع الحساسة.</Notice>
 {p.result==='saved'?<Notice>تم حفظ العملية.</Notice>:p.result?<Notice error>تعذر تنفيذ العملية.</Notice>:null}
 {ticket.success?thread?<Card className="grid gap-3"><h2 className="font-bold">{thread.subject} · {labels[thread.state]}</h2>{thread.order_id&&(admin?<Button asChild variant="outline"><Link href={'/orders?order='+thread.order_id}>عرض الطلب المرتبط</Link></Button>:<p>طلب مرتبط: {thread.order_id.slice(0,8)}</p>)}{thread.messages.map(m=><div key={m.id} className="border rounded-lg p-3 grid gap-2"><strong>{m.sender==='staff'?'الدعم':'العميل'}</strong><p className="whitespace-pre-wrap break-words">{m.body}</p>{images?.includes(m.id)&&<a href={'/support/image/'+thread.id+'/'+m.id} target="_blank" rel="noopener noreferrer" className="font-medium text-[var(--brand)]">عرض الصورة المرفقة</a>}<small>{new Date(m.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</small></div>)}
 {images===null&&<Notice error>تعذر تحميل المرفقات.</Notice>}{thread.state==='open'&&<><form action={supportAction} className="grid gap-2"><input type="hidden" name="ticket" value={thread.id}/><input type="hidden" name="action" value="reply"/><input type="hidden" name="id" value={randomUUID()}/><label>الرد<Textarea className="w-full rounded-md border bg-transparent p-3" name="body" required minLength={3} maxLength={2000} rows={4}/></label><SubmitButton>إرسال الرد</SubmitButton></form><form action={supportAction} className="grid gap-2"><input type="hidden" name="ticket" value={thread.id}/><input type="hidden" name="action" value="close"/><label><Checkbox name="confirmed" value="yes" required/> تأكيد إغلاق التذكرة</label><SubmitButton variant="outline">إغلاق التذكرة</SubmitButton></form></>}
 </Card>:<Notice error>تعذر تحميل التذكرة.</Notice>:!list?<Notice error>تعذر تحميل قائمة الدعم.</Notice>:!list.rows.length?<EmptyState title="لا توجد تذاكر في هذه الحالة." description="ستظهر محادثات العملاء هنا عند توفرها."/>:list.rows.map(t=><Card key={t.id} className="grid gap-2"><h2 className="font-bold">{t.subject}</h2><p>{labels[t.state]} · {new Date(t.updated_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</p><Button asChild><Link href={'/support?ticket='+t.id}>عرض المحادثة</Link></Button></Card>)}
 {!ticket.success&&<div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{list?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>}
 </>;
}
