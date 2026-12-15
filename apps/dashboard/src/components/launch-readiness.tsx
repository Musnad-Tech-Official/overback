import {Disclosure,DisclosureTrigger,DisclosureContent} from './ui/disclosure';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadAccountingReadiness,loadOpeningPreview} from '@overback/api';
import {ledgerDisplay,ledgerMicros} from '@overback/validation';
import Link from './ui/pending-link';
import {Card} from './ui/card';
import {Button} from './ui/button';
import {accountingBlockerLabel,blockerLinks} from '../lib/accounting-readiness';
export async function LaunchReadiness({client}:{client:SupabaseClient}){
 const [readiness,preview]=await Promise.all([loadAccountingReadiness(client).catch(()=>null),loadOpeningPreview(client).catch(()=>null)]);
 const setup=process.env.OVERBACK_FINANCE_SETUP_ENABLED==='true';
 const posting=setup&&process.env.OVERBACK_FINANCE_POSTING_ENABLED==='true';
 const activation=posting&&process.env.OVERBACK_ACCOUNTING_ACTIVATION_ENABLED==='true';
 return <Card className="grid gap-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-lg">جاهزية تشغيل المتجر</h2><p className="text-sm text-[var(--muted)]">حالة المحاسبة الفعلية من قاعدة البيانات؛ لا تعني وحدها جاهزية الدفع أو التوصيل. لا تستخدم الأرصدة غير الموثقة.</p></div><span className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm">{!readiness?'تعذر التحقق':readiness.enabled?'المحاسبة مفعلة':readiness.ready?'جاهز لاعتماد المالك':'يتطلب إعداداً'}</span></div>
 {preview&&<div className="grid gap-2 sm:grid-cols-3"><div><p>المخزون الدفتري</p><strong><bdi>{ledgerDisplay(ledgerMicros(preview.inventory_value_yer))}</bdi> ر.ي</strong></div><div><p>الحسابات المسجلة</p><strong>{preview.subaccount_count}</strong></div><div><p>القيد الافتتاحي</p><strong>{preview.opening_posted?'مرحل':'غير مرحل'}</strong></div></div>}
 {!readiness?.enabled&&<><p className="text-sm">{!readiness?'لا يمكن تحديد الجاهزية قبل نجاح اتصال قاعدة البيانات.':readiness.ready?'راجع التسوية المعتمدة قبل التفعيل.':'عدد متطلبات المحاسبة المتبقية: '+readiness.blockers.length}</p><p className="text-sm text-[var(--muted)]">إعداد الحسابات: {setup?'متاح':'معطل'} · الترحيل: {posting?'متاح':'معطل'} · اعتماد بدء المحاسبة: {activation?'متاح':'معطل'}</p></>}
 {readiness&&!readiness.enabled&&readiness.blockers.length>0&&<div className="grid gap-2"><h3 className="font-bold">ما يلزم استكماله</h3>{readiness.blockers.map(b=><div key={b} className="staff-mobile-record"><strong>{accountingBlockerLabel(b)}</strong><Button asChild variant="outline"><Link href={Object.hasOwn(blockerLinks,b)?blockerLinks[b]:'/payments/opening'}>مراجعة المتطلب</Link></Button></div>)}</div>}
 <Disclosure><DisclosureTrigger className="cursor-pointer font-bold min-h-11 content-center">ترتيب إعداد التشغيل</DisclosureTrigger><DisclosureContent><ol className="list-decimal ps-5 space-y-2"><li>توثيق الحسابات والصناديق والعملات والموردين الفعليين.</li><li>مطابقة المخزون مع الإثباتات وتسجيل أسعار الصرف اللازمة.</li><li>إعداد مسودة افتتاحية، ثم اعتمادها وترحيلها بواسطة المالك.</li><li>تفعيل الحسابات وربط وجهات التحويل الموثقة.</li><li>اعتماد بدء المحاسبة بعد زوال الموانع، ثم اختبار الشراء والتوصيل.</li></ol></DisclosureContent></Disclosure>
 <div className="flex flex-wrap gap-2"><Button asChild><Link href="/payments/opening">مراجعة جاهزية المحاسبة</Link></Button><Button asChild variant="outline"><Link href="/payments/accounts">الحسابات المالية</Link></Button><Button asChild variant="outline"><Link href="/payments/accounts/details">الأرصدة وربط الدفع</Link></Button></div></Card>;
}
