import {requestCode,changePassword} from './actions';
export const dynamic='force-dynamic';
export default async function Recover({searchParams}:{searchParams:Promise<{status?:string|string[]}>}){
 const {status}=await searchParams;
 const enabled=process.env.OVERBACK_EMAIL_OTP_ENABLED==='true';
 const messages:Record<string,string>={requested:'إذا كان الحساب مؤهلاً للاسترداد، فسيصلك رمز على البريد.',invalid:'تحقق من البريد والرمز وتطابق كلمة المرور.',failed:'تعذر تغيير كلمة المرور. اطلب رمزاً جديداً.',changed:'تم تغيير كلمة المرور. عد إلى تسجيل الدخول.','changed-revoke-failed':'تم تغيير كلمة المرور، لكن تعذر التحقق من إنهاء الجلسات الأخرى.',unavailable:'خدمة البريد غير مهيأة.'};
 return <main><section><span className="brand">overback</span><h1>استرداد كلمة المرور</h1>
 {!enabled?<p>خدمة الاسترداد غير متاحة حتى تفعيل البريد.</p>:<>
 <form action={requestCode}><label>البريد الإلكتروني<input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><button>إرسال رمز الاسترداد</button></form>
 <form action={changePassword}><label>البريد الإلكتروني<input type="email" name="email" required maxLength={254} autoComplete="email" dir="ltr"/></label><label>رمز التحقق<input name="code" required inputMode="numeric" pattern="[0-9]{6,8}" maxLength={8} autoComplete="one-time-code" dir="ltr"/></label><label>كلمة المرور الجديدة<input name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" dir="ltr"/></label><label>تأكيد كلمة المرور<input name="repeat" type="password" required minLength={12} maxLength={72} autoComplete="new-password" dir="ltr"/></label><button>تغيير كلمة المرور</button></form></>}
 {typeof status==='string'&&Object.hasOwn(messages,status)&&<p role="status">{messages[status]}</p>}<a href="/">العودة إلى تسجيل الدخول</a></section></main>;
}
