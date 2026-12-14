import {EmptyState} from '../../components/ui/empty-state';
import {PageToolbar} from '../../components/page-toolbar';
import {Checkbox} from '../../components/ui/checkbox';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AdminShell} from '../../components/admin-shell';
import {Card} from '../../components/ui/card';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {SubmitButton} from '../../components/ui/submit-button';
import {Notice} from '../../components/ui/notice';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {reviewStatusSchema} from '@overback/validation';
import {loadReviewModeration,loadReviewModerationV2} from '@overback/api';
import {reviewDecision} from './actions';
export const dynamic='force-dynamic';
const labels={pending:'بانتظار المراجعة',approved:'منشورة',rejected:'غير منشورة'} as const;
export default async function ReviewsPage({searchParams}:{searchParams:Promise<{status?:string;page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_REVIEWS_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 return <AdminShell title="تقييمات المنتجات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="content"><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams}:{client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof ReviewsPage>[0]['searchParams']}){
 const p=await searchParams,parsed=reviewStatusSchema.safeParse(p.status),status=parsed.success?parsed.data:'pending',page=/^[0-9]{1,4}$/.test(p.page??'')?Math.min(Number(p.page),1000):0;
 const versioned=process.env.OVERBACK_REVIEW_CONTROLS_ENABLED==='true';
 const data=await (versioned?loadReviewModerationV2(client,status,page):loadReviewModeration(client,status,page).then(d=>({...d,rows:d.rows.map(r=>({...r,revision:null}))}))).catch(()=>null);
 const href=(n:number)=>'/reviews?status='+status+'&page='+n;
 return <>
 <PageToolbar title="مراجعة آراء المشترين" description="راجع التقييمات وتابع حالة نشرها."><Button asChild size="sm" variant="outline"><Link href="/content">المحتوى التسويقي</Link></Button></PageToolbar>
 <Notice>تقييمات مشترين استلموا منتجاتهم. انشر الآراء الإيجابية والسلبية وفق سياسة واحدة؛ لا تنشر بيانات شخصية أو إساءة.</Notice>
 <nav className="module-tabs" aria-label="حالة التقييم">{reviewStatusSchema.options.map(s=><Button asChild key={s} variant={s===status?'default':'outline'}><Link href={'/reviews?status='+s} aria-current={s===status?'page':undefined}>{labels[s]}</Link></Button>)}</nav>
 {p.result==='saved'?<Notice>تم تسجيل القرار.</Notice>:p.result?<Notice error>تعذر حفظ القرار. قد يكون العميل عدّل التقييم؛ حدّث القائمة وراجع النص الحالي.</Notice>:null}
 {!data?<Notice error>تعذر تحميل التقييمات. تحقق من الترحيل والاتصال.</Notice>:!data.rows.length?<EmptyState title="لا توجد تقييمات في هذه الحالة." description="ستظهر تقييمات المشترين هنا عند توفرها."/>:data.rows.map(r=><Card key={r.id} className="operation-card grid gap-3"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">{r.product_name}</h2><strong><bdi>{r.rating}/5</bdi></strong></div><p className="whitespace-pre-wrap">{r.body}</p><p>{labels[r.status]} · {new Date(r.created_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})}</p><form action={reviewDecision} className="grid gap-2"><input type="hidden" name="id" value={r.id}/>{r.revision&&<input type="hidden" name="revision" value={r.revision}/>}<label>سبب القرار<Input name="note" required minLength={3} maxLength={500}/></label><label className="operation-check"><Checkbox name="confirmed" value="yes" required/> راجعت التقييم وفق سياسة النشر.</label><div className="operation-actions">{r.status!=='approved'&&<SubmitButton name="decision" value="approved">نشر</SubmitButton>}{r.status!=='rejected'&&<SubmitButton name="decision" value="rejected" variant="outline">إخفاء</SubmitButton>}</div></form></Card>)}
 <div className="operation-pagination">{page>0&&<Button asChild variant="outline"><Link href={href(page-1)}>السابق</Link></Button>}{data?.more&&<Button asChild variant="outline"><Link href={href(page+1)}>التالي</Link></Button>}</div>
 </>;
}
