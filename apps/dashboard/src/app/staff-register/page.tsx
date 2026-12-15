import {redirect} from 'next/navigation';
import Link from '../../components/ui/pending-link';
import {AuthMark} from '../../components/auth-mark';
import {Notice} from '../../components/ui/notice';
import {ArrowRight} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {PasswordInput} from '../../components/ui/password-input';
import {staffApplicationsEnabled} from '../../lib/staff-applications';
import {registerStaff,confirmStaff,resendStaff} from './actions';
export const dynamic='force-dynamic';
export default async function StaffRegister({searchParams}:{searchParams:Promise<{status?:string}>}){
 if(!staffApplicationsEnabled())redirect('/');
 const p=await searchParams,verify=['requested','invalid-code'].includes(p.status??'');
 const enabled=process.env.OVERBACK_EMAIL_OTP_ENABLED==='true';
 return <main className="login-page"><section className="login-panel"><header className="login-heading"><AuthMark/><span className="login-brand-name">أوفر باك</span><h1>{verify?'تأكيد البريد الإلكتروني':'إنشاء حساب موظف'}</h1><p>إنشاء الحساب لا يمنح أي صلاحيات. بعد التأكيد سجّل دخولك وأرسل طلب الانضمام.</p></header>
 {!enabled?<Notice error>خدمة التسجيل غير متاحة حالياً.</Notice>:verify?<><Notice error={p.status==='invalid-code'}>{p.status==='invalid-code'?'الرمز غير صالح أو انتهت صلاحيته.':'إذا كان البريد مؤهلاً فسيصلك رمز تأكيد.'}</Notice><form className="login-form" action={confirmStaff}><label>البريد الإلكتروني<Input name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email"/></label><label>رمز التأكيد<Input name="code" dir="ltr" required inputMode="numeric" pattern="[0-9]{6,8}" maxLength={8} autoComplete="one-time-code"/></label><Button type="submit" pendingLabel="جارٍ التأكيد…">تأكيد البريد</Button></form><form action={resendStaff} className="login-form border-t pt-3"><label>البريد لإعادة إرسال الرمز<Input name="email" type="email" dir="ltr" required maxLength={254}/></label><Button type="submit" variant="outline" pendingLabel="جارٍ الإرسال…">إعادة إرسال الرمز</Button></form></>:<>{p.status&&<Notice error>تعذر التسجيل. تحقق من البيانات أو من إعداد التأكيد والبريد.</Notice>}<form action={registerStaff} className="login-form"><label>البريد الإلكتروني<Input name="email" type="email" dir="ltr" required maxLength={254} autoComplete="email"/></label><label>كلمة المرور (12 حرفاً على الأقل)<PasswordInput compact name="password" dir="ltr" required minLength={12} maxLength={72} autoComplete="new-password"/></label><label>تأكيد كلمة المرور<PasswordInput compact name="repeat" dir="ltr" required minLength={12} maxLength={72} autoComplete="new-password"/></label><Button type="submit" pendingLabel="جارٍ إنشاء الحساب…">إنشاء الحساب</Button></form><Button asChild variant="ghost"><Link href="/staff-register?status=requested">لدي رمز تأكيد</Link></Button></>}
 <Button asChild variant="ghost"><Link href="/"><ArrowRight aria-hidden="true"/>العودة إلى تسجيل الدخول</Link></Button></section></main>;
}
