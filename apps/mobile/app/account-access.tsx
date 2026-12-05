import {Brand} from '../src/components/brand';
import {useAppFont} from '../src/theme/typography';
import { useState,useRef } from 'react';
import {Screen,Card,Heading,Field,Button,Notice} from '../src/components/ui';
import { Link } from 'expo-router';
import {useTheme} from '../src/theme/theme-provider';
import { createPublicClient } from '../src/lib/supabase';
import { registerEmail,confirmEmail,resetEmailPassword,recoveryFailureMessage,validEmail,validPassword,validCode } from '../src/lib/email-flows';
type Mode='signup'|'confirm'|'recover'|'reset';
const enabled=process.env.EXPO_PUBLIC_EMAIL_OTP_ENABLED==='true';
const titles:Record<Mode,string>={signup:'إنشاء حساب',confirm:'تأكيد البريد الإلكتروني',recover:'استرداد كلمة المرور',reset:'تعيين كلمة مرور جديدة'};
export default function AccountAccess(){
 const {colors} = useTheme();
 const [mode,setMode]=useState<Mode>('signup');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[repeat,setRepeat]=useState(''),[code,setCode]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const locked=useRef(false),lastSent=useRef(0);
 function switchMode(next:Mode){if(locked.current)return;setMode(next);setPassword('');setRepeat('');setCode('');setMessage('');}
 async function submit(resend=false){
  if(!enabled||locked.current)return;
  if(!validEmail(email)){setMessage('أدخل بريداً إلكترونياً صالحاً.');return;}
  if(!resend&&(mode==='signup'||mode==='reset')&&(!validPassword(password)||password!==repeat)){setMessage('استخدم 12 حرفاً على الأقل و72 بايت كحد أقصى، وأعد كتابة كلمة المرور بشكل مطابق.');return;}
  if(!resend&&(mode==='confirm'||mode==='reset')&&!validCode(code)){setMessage('أدخل رمز التحقق.');return;}
  if((resend||mode==='signup'||mode==='recover')&&Date.now()-lastSent.current<60000){setMessage('انتظر دقيقة بين طلبات إرسال الرمز.');return;}
  locked.current=true;setBusy(true);setMessage('');
  try{
   const c=createPublicClient(),address=email.trim();
   if(mode==='signup'&&!resend){
    lastSent.current=Date.now();
    const result=await registerEmail(c,address,password);
    setPassword('');setRepeat('');
    if(result==='confirmation-required'){setMessage('خدمة تأكيد البريد غير مهيأة. تواصل مع الدعم.');return;}
    setMode('confirm');setMessage('إذا أمكن إرسال رمز التأكيد، فستجده في بريدك. أدخله لإكمال التحقق.');
   }else if(mode==='confirm'){
    if(resend){lastSent.current=Date.now();await c.auth.resend({type:'signup',email:address});setMessage('إذا أمكن إعادة الإرسال، سيصلك رمز التأكيد.');}
    else{const ok=await confirmEmail(c,address,code);setCode('');setMessage(ok?'تم تأكيد البريد. يمكنك الآن تسجيل الدخول.':'تعذر التحقق. تأكد من صحة الرمز وصلاحيته.');}
   }else if(mode==='recover'||resend){
    lastSent.current=Date.now();await c.auth.resetPasswordForEmail(address);setMode('reset');setCode('');setMessage('إذا كان الحساب مؤهلاً للاسترداد، فسيصلك رمز على البريد.');
   }else{
    const result=await resetEmailPassword(c,address,code,password);setCode('');setPassword('');setRepeat('');
    if(result==='changed'||result==='changed-revoke-failed'){setMode('recover');setMessage(result==='changed'?'تم تغيير كلمة المرور. عد إلى تسجيل الدخول.':'تم تغيير كلمة المرور، لكن تعذر التحقق من إنهاء الجلسات الأخرى.');}
    else setMessage(recoveryFailureMessage(result));
   }
  }catch{setMessage('تعذر إكمال الطلب. حاول مجدداً لاحقاً.');}
  finally{locked.current=false;setBusy(false);}
 }
 const fontFamily=useAppFont();
 const action=(label:string,onPress:()=>void)=><Button label={label} variant="ghost" disabled={busy} onPress={onPress}/>;
 return <Screen><Card><Brand/>
 <Heading>{titles[mode]}</Heading>
 {!enabled?<Notice>إنشاء الحسابات والاسترداد غير متاحين حالياً حتى تفعيل خدمة البريد.</Notice>:<>
 <Field label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254}/>
 {(mode==='confirm'||mode==='reset')&&<Field label="رمز التحقق" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} maxLength={8}/>}
 {(mode==='signup'||mode==='reset')&&<><Field label={mode==='reset'?'كلمة المرور الجديدة (مختلفة عن الحالية)':'كلمة المرور'} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Field label="تأكيد كلمة المرور" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/></>}
 <Button label={busy?'جارٍ الاتصال…':mode==='recover'?'إرسال رمز الاسترداد':titles[mode]} busy={busy} onPress={()=>void submit()}/>
 {(mode==='confirm'||mode==='reset')&&action('إعادة إرسال الرمز',()=>void submit(true))}
 {mode!=='signup'&&action('إنشاء حساب جديد',()=>switchMode('signup'))}
 {mode!=='confirm'&&action('لدي رمز تأكيد',()=>switchMode('confirm'))}
 {mode!=='recover'&&mode!=='reset'&&action('نسيت كلمة المرور',()=>switchMode('recover'))}
 {mode!=='reset'&&action('لدي رمز استرداد',()=>switchMode('reset'))}
 </>}
 {!!message&&<Notice>{message}</Notice>}
 <Link href="/login" style={{color:colors.link,fontFamily,textAlign:'center'}}>العودة إلى تسجيل الدخول</Link>
 <Link href="/" style={{color:colors.link,fontFamily,textAlign:'center'}}>متابعة تصفح المتجر</Link>
 </Card></Screen>;
}
