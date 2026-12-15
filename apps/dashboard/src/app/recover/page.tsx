import Link from '../../components/ui/pending-link';
import {PasswordInput} from '../../components/ui/password-input';
import {AuthMark} from '../../components/auth-mark';
import {Notice} from '../../components/ui/notice';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from '../../components/ui/card';
import {Mail,KeyRound,ArrowRight} from 'lucide-react';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {ThemeSwitch} from '../../components/theme-switch';
import {requestCode,changePassword} from './actions';
import {recoveryFailureMessage} from '../../lib/email-flows';
export const dynamic='force-dynamic';
export default async function Recover({searchParams}:{searchParams:Promise<{status?:string|string[]}>}){
 const {status}=await searchParams;
 const enabled=process.env.OVERBACK_EMAIL_OTP_ENABLED==='true';
 const messages:Record<string,string>={requested:'إذا كان الحساب مؤهلاً للاسترداد، فسيصلك رمز على البريد.',invalid:'تحقق من البريد والرمز وتطابق كلمة المرور.',failed:recoveryFailureMessage('failed'),'same-password':recoveryFailureMessage('same-password'),'weak-password':recoveryFailureMessage('weak-password'),'invalid-code':recoveryFailureMessage('invalid-code'),changed:'تم تغيير كلمة المرور. عد إلى تسجيل الدخول.','changed-revoke-failed':'تم تغيير كلمة المرور، لكن تعذر التحقق من إنهاء الجلسات الأخرى.',unavailable:'خدمة البريد غير مهيأة.'};
 const finished=status==='changed'||status==='changed-revoke-failed',verify=typeof status==='string'&&['requested','invalid-code','same-password','weak-password','failed','invalid'].includes(status);
 return <main className="login-page"><section className="login-panel"><header className="login-heading"><AuthMark/><span className="login-brand-name">أوفر باك</span><h1>استرداد كلمة المرور</h1><p>{finished?'اكتملت عملية تغيير كلمة المرور.':verify?'أدخل البريد والرمز الذي وصلك ثم اختر كلمة مرور جديدة.':'أرسل رمز الاسترداد إلى بريد حسابك.'}</p></header><div className="flex justify-end"><ThemeSwitch compact/></div>
 {typeof status==='string'&&Object.hasOwn(messages,status)&&<Notice error={!finished&&status!=='requested'||status==='changed-revoke-failed'}>{messages[status]}</Notice>}
 {!enabled?<Notice error>خدمة الاسترداد غير متاحة حتى تفعيل البريد.</Notice>:finished?<Button asChild><Link href="/">تسجيل الدخول</Link></Button>:<>
 <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Mail aria-hidden="true" className="size-5"/>{verify?'إعادة إرسال الرمز':'إرسال رمز الاسترداد'}</CardTitle><CardDescription>إذا كان الحساب مؤهلًا سيصلك رمز على البريد.</CardDescription></CardHeader><CardContent><form action={requestCode} className="login-form"><label>البريد الإلكتروني<Input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><Button type="submit" pendingLabel="جارٍ إرسال الرمز…">{verify?'إعادة إرسال الرمز':'إرسال رمز الاسترداد'}</Button></form></CardContent></Card>
 {verify?<Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><KeyRound aria-hidden="true" className="size-5"/>تعيين كلمة مرور جديدة</CardTitle></CardHeader><CardContent><form action={changePassword} className="login-form"><label>البريد الإلكتروني<Input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><label>رمز التحقق<Input name="code" required inputMode="numeric" pattern="[0-9]{6,8}" maxLength={8} autoComplete="one-time-code" dir="ltr"/></label><label>كلمة المرور الجديدة (مختلفة عن الحالية)<PasswordInput name="password"  required minLength={12} maxLength={72} autoComplete="new-password" dir="ltr"/></label><label>تأكيد كلمة المرور<PasswordInput name="repeat"  required minLength={12} maxLength={72} autoComplete="new-password" dir="ltr"/></label><Button type="submit" pendingLabel="جارٍ تغيير كلمة المرور…">تغيير كلمة المرور</Button></form></CardContent></Card>:<Button asChild variant="ghost"><Link href="/recover?status=requested">أدخل رمز الاسترداد</Link></Button>}</>}
 {!finished&&<Button asChild variant="ghost"><Link href="/" prefetch={false}><ArrowRight aria-hidden="true"/>العودة إلى تسجيل الدخول</Link></Button>}</section></main>;
}
