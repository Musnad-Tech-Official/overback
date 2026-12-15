import Link from '../../components/ui/pending-link';
import {PasswordInput} from '../../components/ui/password-input';
import {Brand} from '../../components/brand';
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
 return <main className="auth-page"><section><Brand/><ThemeSwitch/><h1>استرداد كلمة المرور</h1>
 {!enabled?<p>خدمة الاسترداد غير متاحة حتى تفعيل البريد.</p>:<>
 <form action={requestCode}><label>البريد الإلكتروني<Input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><Button type="submit" pendingLabel="جارٍ إرسال الرمز…">إرسال رمز الاسترداد</Button></form>
 <form action={changePassword}><label>البريد الإلكتروني<Input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><label>رمز التحقق<Input name="code" required inputMode="numeric" pattern="[0-9]{6,8}" maxLength={8} autoComplete="one-time-code" dir="ltr"/></label><label>كلمة المرور الجديدة (مختلفة عن الحالية)<PasswordInput name="password"  required minLength={12} maxLength={72} autoComplete="new-password" dir="ltr"/></label><label>تأكيد كلمة المرور<PasswordInput name="repeat"  required minLength={12} maxLength={72} autoComplete="new-password" dir="ltr"/></label><Button type="submit" pendingLabel="جارٍ تغيير كلمة المرور…">تغيير كلمة المرور</Button></form></>}
 {typeof status==='string'&&Object.hasOwn(messages,status)&&<p role="status">{messages[status]}</p>}<Link href="/" prefetch={false}>العودة إلى تسجيل الدخول</Link></section></main>;
}
