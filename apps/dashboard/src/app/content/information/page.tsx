import {PageToolbar} from '../../../components/page-toolbar';
import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../../components/ui/disclosure';
import {Checkbox} from '../../../components/ui/checkbox';
import {Textarea} from '../../../components/ui/textarea';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {MarketingNavigation} from '../../../components/workspace-navigation';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {ArrowUp,ArrowDown} from 'lucide-react';
import {Input} from '../../../components/ui/input';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadStorePublicPreferences,manageStorePages} from '@overback/api';
import {storePageSlugSchema} from '@overback/validation';
import {saveStoreInformation,updateStorePublicPreferences} from './actions';
export const dynamic='force-dynamic';
const labels={about:'عن المتجر',privacy:'الخصوصية',terms:'شروط الاستخدام',returns:'سياسة الإرجاع والاستبدال',delivery:'سياسة التوصيل'};
export default async function StoreInformationPage({searchParams}:{searchParams:Promise<{slug?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_STORE_INFORMATION_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const p=await searchParams,parsed=storePageSlugSchema.safeParse(p.slug),slug=parsed.success?parsed.data:'about';
 const prefsEnabled=process.env.OVERBACK_STORE_PUBLIC_PREFERENCES_ENABLED==='true';
 return <AdminShell title="صفحات المتجر والسياسات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="content">
 <MarketingNavigation active="information"/><PageToolbar title="صفحات المتجر" description="إدارة المعلومات والسياسات المنشورة للعملاء."/><Suspense key={slug+':'+(p.result??'')} fallback={<ModuleLoading/>}><Information client={client} userId={access.userId} slug={slug} result={p.result} prefsEnabled={prefsEnabled}/></Suspense></AdminShell>;
}
async function Information({client,userId,slug,result,prefsEnabled}:{client:Awaited<ReturnType<typeof serverAuth>>;userId:string;slug:keyof typeof labels;result?:string;prefsEnabled:boolean}){
 const [rows,prefs]=await Promise.all([manageStorePages(client,userId,{action:'list'}).catch(()=>null),prefsEnabled?loadStorePublicPreferences(client).catch(()=>null):Promise.resolve(null)]);
 const row=rows?.find(r=>r.slug===slug);
 const versions=<><input type="hidden" name="slug" value={slug}/><input type="hidden" name="draft" value={row?.draft_revision??''}/><input type="hidden" name="published" value={row?.published_revision??''}/></>;
 return <>
 <nav className="module-tabs" aria-label="صفحات المتجر">{Object.entries(labels).map(([key,label])=><Button asChild key={key} variant={slug===key?'default':'outline'}><Link href={'/content/information?slug='+key} aria-current={slug===key?'page':undefined}>{label}</Link></Button>)}</nav>
 {result==='saved'?<Notice>تم تأكيد حفظ العملية.</Notice>:result?<Notice error>تعذر تنفيذ العملية. قد تكون النسخة تغيرت؛ راجع المحتوى قبل المحاولة.</Notice>:null}
 {prefsEnabled&&(prefs?<Card className="grid gap-3"><CardHeader><CardTitle>ترتيب الصفحات في التطبيق</CardTitle><CardDescription>تظهر الصفحات المنشورة فقط، حسب الترتيب التالي.</CardDescription></CardHeader>{prefs.page_order.map((key,i)=><form key={key} action={updateStorePublicPreferences} className="flex items-center justify-between gap-2 border-b pb-2"><input type="hidden" name="revision" value={prefs.revision}/><input type="hidden" name="page" value={key}/><span>{i+1}. {labels[key]}</span><div className="flex gap-1"><Button name="action" value="up" type="submit" variant="outline" size="icon" aria-label={'رفع '+labels[key]} disabled={i===0}><ArrowUp aria-hidden="true"/></Button><Button name="action" value="down" type="submit" variant="outline" size="icon" aria-label={'خفض '+labels[key]} disabled={i===prefs.page_order.length-1}><ArrowDown aria-hidden="true"/></Button></div></form>)}<form action={updateStorePublicPreferences} className="grid gap-3"><input type="hidden" name="revision" value={prefs.revision}/><input type="hidden" name="action" value="contacts"/><h2 className="font-bold">التواصل الرسمي</h2><label>البريد الإلكتروني العام<Input name="email" type="email" maxLength={254} defaultValue={prefs.contact_email??''}/></label><label>رقم الهاتف الدولي<Input name="phone" type="tel" placeholder="+967…" maxLength={16} defaultValue={prefs.contact_phone??''}/></label><label><Checkbox name="confirmed" value="yes" required/> أوافق على إظهار بيانات التواصل هذه للزوار.</label><Button type="submit" pendingLabel="جارٍ الحفظ…">حفظ بيانات التواصل</Button></form></Card>:<Notice error>تعذر تحميل إعدادات العرض والتواصل.</Notice>)}
 {rows===null?<Notice error>تعذر تحميل صفحات المتجر.</Notice>:<Card className="grid gap-4">
 <CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>{labels[slug]}</CardTitle><Badge tone={row?.published_revision&&row.published_revision===row.draft_revision?'success':'neutral'}>{row?.published_revision?row.published_revision===row.draft_revision?'منشورة':'تعديلات غير منشورة':'مسودة'}</Badge></div><CardDescription>الحفظ والنشر عمليتان منفصلتان.</CardDescription></CardHeader><Notice>{!row?'لم تُنشأ مسودة بعد.':!row.published_revision?'غير منشورة':row.published_revision===row.draft_revision?'النسخة الحالية منشورة':'توجد تعديلات غير منشورة؛ النسخة السابقة ما زالت معروضة.'}</Notice>
 <form action={saveStoreInformation} key={slug+':'+(row?.draft_revision??'new')} className="grid gap-3">{versions}<input type="hidden" name="action" value="save"/><label>عنوان الصفحة<Input name="title" required maxLength={100} defaultValue={row?.title??''}/></label><label>محتوى الصفحة<Textarea name="body" className="w-full min-h-48 rounded-xl border border-[var(--border)] bg-transparent p-3" rows={12} required maxLength={12000} defaultValue={row?.body??''}/></label><Notice>الحفظ كمسودة فقط. لا تُعرض النصوص للعميل حتى اعتماد النشر.</Notice><Button type="submit" pendingLabel="جارٍ حفظ المسودة…">حفظ المسودة</Button></form>
 {row&&<Disclosure className="rounded-xl border border-[var(--border)] p-4"><DisclosureTrigger className="cursor-pointer font-semibold">معاينة المسودة المحفوظة قبل النشر</DisclosureTrigger><DisclosureContent><div dir="rtl" className="mx-auto mt-4 grid max-w-md gap-3 rounded-xl border border-[var(--border)] p-4"><h3 className="text-lg font-bold">{row.title}</h3><p className="whitespace-pre-wrap break-words leading-7">{row.body}</p></div></DisclosureContent></Disclosure>}
 {row&&<form action={saveStoreInformation} className="grid gap-2">{versions}<Notice>النشر يعرض المسودة المحفوظة للزوار. إيقاف النشر يخفي الصفحة ويحفظ سجل النسخ.</Notice><label><Checkbox name="confirmed" value="yes" required/> أؤكد مراجعة محتوى الصفحة وتغيير حالة نشرها.</label><div className="flex flex-wrap gap-2">{row.draft_revision!==row.published_revision&&<Button name="action" value="publish" type="submit">نشر المسودة</Button>}{row.published_revision&&<Button name="action" value="unpublish" type="submit" variant="outline">إيقاف النشر</Button>}</div></form>}
 </Card>}
 </>;
}
