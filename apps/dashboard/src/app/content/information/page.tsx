import {PageToolbar} from '../../../components/page-toolbar';
import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../../components/ui/disclosure';
import {Checkbox} from '../../../components/ui/checkbox';
import {Textarea} from '../../../components/ui/textarea';
import {redirect} from 'next/navigation';
import Link from '../../../components/ui/pending-link';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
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
 const [rows,prefs]=await Promise.all([manageStorePages(client,access.userId,{action:'list'}).catch(()=>null),prefsEnabled?loadStorePublicPreferences(client).catch(()=>null):Promise.resolve(null)]);
 const row=rows?.find(r=>r.slug===slug);
 const versions=<><input type="hidden" name="slug" value={slug}/><input type="hidden" name="draft" value={row?.draft_revision??''}/><input type="hidden" name="published" value={row?.published_revision??''}/></>;
 return <AdminShell title="صفحات المتجر والسياسات" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="content">
 <PageToolbar title="صفحات المتجر" description="إدارة المعلومات والسياسات المنشورة للعملاء."><Button asChild size="sm" variant="outline"><Link href="/content">العودة إلى المحتوى</Link></Button></PageToolbar>
 <nav className="module-tabs" aria-label="صفحات المتجر">{Object.entries(labels).map(([key,label])=><Button asChild key={key} variant={slug===key?'default':'outline'}><Link href={'/content/information?slug='+key}>{label}</Link></Button>)}</nav>
 {p.result==='saved'?<Notice>تم تأكيد حفظ العملية.</Notice>:p.result?<Notice error>تعذر تنفيذ العملية. قد تكون النسخة تغيرت؛ راجع المحتوى قبل المحاولة.</Notice>:null}
 {prefsEnabled&&(prefs?<Card className="grid gap-3"><h2 className="font-bold">ترتيب الصفحات في التطبيق</h2><p className="text-sm">تظهر الصفحات المنشورة فقط، حسب الترتيب التالي.</p>{prefs.page_order.map((key,i)=><form key={key} action={updateStorePublicPreferences} className="flex items-center justify-between gap-2 border-b pb-2"><input type="hidden" name="revision" value={prefs.revision}/><input type="hidden" name="page" value={key}/><span>{i+1}. {labels[key]}</span><div className="flex gap-1"><Button name="action" value="up" type="submit" variant="outline" disabled={i===0}>أعلى</Button><Button name="action" value="down" type="submit" variant="outline" disabled={i===prefs.page_order.length-1}>أسفل</Button></div></form>)}<form action={updateStorePublicPreferences} className="grid gap-3"><input type="hidden" name="revision" value={prefs.revision}/><input type="hidden" name="action" value="contacts"/><h2 className="font-bold">التواصل الرسمي</h2><label>البريد الإلكتروني العام<Input name="email" type="email" maxLength={254} defaultValue={prefs.contact_email??''}/></label><label>رقم الهاتف الدولي<Input name="phone" type="tel" placeholder="+967…" maxLength={16} defaultValue={prefs.contact_phone??''}/></label><label><Checkbox name="confirmed" value="yes" required/> أوافق على إظهار بيانات التواصل هذه للزوار.</label><Button type="submit" pendingLabel="جارٍ الحفظ…">حفظ بيانات التواصل</Button></form></Card>:<Notice error>تعذر تحميل إعدادات العرض والتواصل.</Notice>)}
 {rows===null?<Notice error>تعذر تحميل صفحات المتجر.</Notice>:<Card className="grid gap-4">
 <h2 className="font-bold">{labels[slug]}</h2><Notice>{!row?'لم تُنشأ مسودة بعد.':!row.published_revision?'غير منشورة':row.published_revision===row.draft_revision?'النسخة الحالية منشورة':'توجد تعديلات غير منشورة؛ النسخة السابقة ما زالت معروضة.'}</Notice>
 <form action={saveStoreInformation} key={slug+':'+(row?.draft_revision??'new')} className="grid gap-3">{versions}<input type="hidden" name="action" value="save"/><label>عنوان الصفحة<Input name="title" required maxLength={100} defaultValue={row?.title??''}/></label><label>محتوى الصفحة<Textarea name="body" className="w-full min-h-48 rounded-xl border border-[var(--border)] bg-transparent p-3" rows={12} required maxLength={12000} defaultValue={row?.body??''}/></label><Notice>الحفظ كمسودة فقط. لا تُعرض النصوص للعميل حتى اعتماد النشر.</Notice><Button type="submit" pendingLabel="جارٍ حفظ المسودة…">حفظ المسودة</Button></form>
 {row&&<Disclosure className="rounded-xl border border-[var(--border)] p-4"><DisclosureTrigger className="cursor-pointer font-semibold">معاينة المسودة المحفوظة قبل النشر</DisclosureTrigger><DisclosureContent><div dir="rtl" className="mx-auto mt-4 grid max-w-md gap-3 rounded-xl border border-[var(--border)] p-4"><h3 className="text-lg font-bold">{row.title}</h3><p className="whitespace-pre-wrap break-words leading-7">{row.body}</p></div></DisclosureContent></Disclosure>}
 {row&&<form action={saveStoreInformation} className="grid gap-2">{versions}<Notice>النشر يعرض المسودة المحفوظة للزوار. إيقاف النشر يخفي الصفحة ويحفظ سجل النسخ.</Notice><label><Checkbox name="confirmed" value="yes" required/> أؤكد مراجعة محتوى الصفحة وتغيير حالة نشرها.</label><div className="flex flex-wrap gap-2">{row.draft_revision!==row.published_revision&&<Button name="action" value="publish" type="submit">نشر المسودة</Button>}{row.published_revision&&<Button name="action" value="unpublish" type="submit" variant="outline">إيقاف النشر</Button>}</div></form>}
 </Card>}
 </AdminShell>;
}
