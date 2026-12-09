import {accountReturnParams} from '../src/lib/shop-routes';
import {AuthLayout,AuthAction} from '../src/components/auth-layout';
import {View} from 'react-native';
import { useState,useRef } from 'react';
import {Field,Button,Notice} from '../src/components/ui';
import {useLocalSearchParams,useRouter} from 'expo-router';
import { createPublicClient } from '../src/lib/supabase';
import { registerEmail,confirmEmail,resetEmailPassword,recoveryFailureMessage,validEmail,validPassword,validCode } from '../src/lib/email-flows';
type Mode='signup'|'confirm'|'recover'|'reset';
import {validAccountPhone,requestPhoneRecovery,resetPhonePassword,registerPhone,confirmPhone} from '@overback/api';
const phoneSignupEnabled=process.env.EXPO_PUBLIC_OVERBACK_PHONE_SIGNUP_ENABLED==='true';
const phoneRecoveryEnabled=process.env.EXPO_PUBLIC_OVERBACK_PHONE_RECOVERY_ENABLED==='true';
const enabled=process.env.EXPO_PUBLIC_EMAIL_OTP_ENABLED==='true';
const titles:Record<Mode,string>={signup:'إنشاء حساب',confirm:'تأكيد البريد الإلكتروني',recover:'استرداد كلمة المرور',reset:'تعيين كلمة مرور جديدة'};
export default function AccountAccess(){
 const router=useRouter(),params=useLocalSearchParams<{mode?:string;next?:string;channel?:string;section?:string;status?:string}>();
 const [mode,setMode]=useState<Mode>(()=>params.mode==='recover'?'recover':'signup');
 const [channel,setChannel]=useState<'email'|'phone'>(()=>phoneRecoveryEnabled&&params.mode==='recover'&&params.channel==='phone'?'phone':'email');
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[repeat,setRepeat]=useState(''),[code,setCode]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const locked=useRef(false),lastSent=useRef(0);
 function switchMode(next:Mode){if(locked.current)return;if(channel==='phone'&&((next==='signup'||next==='confirm')?!phoneSignupEnabled:!phoneRecoveryEnabled)){setChannel('email');setEmail('');}setMode(next);setPassword('');setRepeat('');setCode('');setMessage('');}
 const registration=mode==='signup'||mode==='confirm',phoneOption=registration?phoneSignupEnabled:phoneRecoveryEnabled,channelEnabled=channel==='phone'?phoneOption:enabled;
 async function submit(resend=false){
  if(!channelEnabled||locked.current)return;
  if(!(channel==='phone'?validAccountPhone(email):validEmail(email))){setMessage(channel==='phone'?'أدخل رقم هاتف دولياً صالحاً.':'أدخل بريداً إلكترونياً صالحاً.');return;}
  if(!resend&&(mode==='signup'||mode==='reset')&&(!validPassword(password)||password!==repeat)){setMessage('استخدم 12 حرفاً على الأقل و72 بايت كحد أقصى، وأعد كتابة كلمة المرور بشكل مطابق.');return;}
  if(!resend&&(mode==='confirm'||mode==='reset')&&!validCode(code)){setMessage('أدخل رمز التحقق.');return;}
  if((resend||mode==='signup'||mode==='recover')&&Date.now()-lastSent.current<60000){setMessage('انتظر دقيقة بين طلبات إرسال الرمز.');return;}
  locked.current=true;setBusy(true);setMessage('');
  try{
   const c=createPublicClient(),address=email.trim();
   if(channel==='phone'&&mode==='signup'&&!resend){lastSent.current=Date.now();const result=await registerPhone(c,address,password);setPassword('');setRepeat('');if(result==='confirmation-required'){setMessage('خدمة تأكيد الهاتف غير مهيأة. تواصل مع الدعم.');return;}setMode('confirm');setMessage('إذا أمكن إرسال الرمز فسيصلك عبر رسالة نصية.');}
   else if(channel==='phone'&&mode==='confirm'){if(resend){lastSent.current=Date.now();await c.auth.resend({type:'sms',phone:address});setMessage('إذا أمكن إعادة الإرسال فسيصلك الرمز.');}else{const ok=await confirmPhone(c,address,code);setCode('');setMessage(ok?'تم تأكيد الهاتف. يمكنك الآن تسجيل الدخول.':'تعذر التحقق. تأكد من صحة الرمز وصلاحيته.');}}
   else if(channel==='phone'&&(mode==='recover'||resend)){lastSent.current=Date.now();await requestPhoneRecovery(c,address);setMode('reset');setCode('');setMessage('إذا كان الرقم مرتبطاً بحساب مؤهل للاسترداد فسيصلك رمز التحقق.');}
   else if(channel==='phone'&&mode==='reset'){const result=await resetPhonePassword(c,address,code,password);setCode('');setPassword('');setRepeat('');if(result==='changed'||result==='changed-revoke-failed'){setMode('recover');setMessage(result==='changed'?'تم تغيير كلمة المرور. عد إلى تسجيل الدخول.':'تم تغيير كلمة المرور، لكن تعذر التحقق من إنهاء الجلسات الأخرى.');}else setMessage(result==='invalid'?'تحقق من رقم الهاتف والرمز وشروط كلمة المرور.':recoveryFailureMessage(result));}
   else if(mode==='signup'&&!resend){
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
 const descriptions:Record<Mode,string>={signup:'ابدأ تجربتك في أوفر باك باستخدام بريدك الإلكتروني.',confirm:'أدخل الرمز المرسل إلى بريدك لتأكيد الحساب.',recover:'أدخل بريد حسابك لإرسال رمز الاسترداد.',reset:'أدخل رمز الاسترداد وكلمة المرور الجديدة.'};
 const action=(label:string,onPress:()=>void)=><AuthAction label={label} disabled={busy} onPress={onPress}/>;
 return <AuthLayout title={channel==='phone'&&mode==='confirm'?'تأكيد رقم الهاتف':titles[mode]} description={channel==='phone'?(registration?'أنشئ حسابك وأكد رقم هاتفك برسالة نصية.':'استرداد حسابك برقم هاتف مؤكد مرتبط به.'):descriptions[mode]} footer={<AuthAction label="العودة إلى تسجيل الدخول" disabled={busy} onPress={()=>router.replace({pathname:'/login',params:params.next==='home'?{next:'home'}:params.next==='cart'?{next:'cart'}:params.next==='delete-account'?{next:'delete-account'}:accountReturnParams(params.section,params.status)})}/>}>
 {phoneOption&&<Button label={registration?(channel==='email'?'التسجيل برقم الهاتف':'التسجيل بالبريد الإلكتروني'):(channel==='email'?'الاسترداد برقم الهاتف':'الاسترداد بالبريد الإلكتروني')} variant="outline" disabled={busy} onPress={()=>{setChannel(channel==='email'?'phone':'email');setMode(registration?'signup':'recover');setEmail('');setPassword('');setRepeat('');setCode('');setMessage('')}}/>}
 {!channelEnabled?<Notice>خدمة التحقق المحددة غير متاحة حالياً.</Notice>:<>
 <Field label={channel==='phone'?'رقم الهاتف الدولي (+967…)':'البريد الإلكتروني'} value={email} onChangeText={setEmail} keyboardType={channel==='phone'?'phone-pad':'email-address'} autoCapitalize="none" autoCorrect={false} autoComplete={channel==='phone'?'tel':'email'} editable={!busy} maxLength={channel==='phone'?16:254}/>
 {(mode==='confirm'||mode==='reset')&&<Field label="رمز التحقق" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} maxLength={8}/>}
 {(mode==='signup'||mode==='reset')&&<><Field label={mode==='reset'?'كلمة المرور الجديدة (مختلفة عن الحالية)':'كلمة المرور'} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Field label="تأكيد كلمة المرور" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/></>}
 <Button label={busy?'جارٍ الاتصال…':mode==='recover'?'إرسال رمز الاسترداد':channel==='phone'&&mode==='confirm'?'تأكيد رقم الهاتف':titles[mode]} busy={busy} onPress={()=>void submit()}/>
 <View style={{flexDirection:'row-reverse',flexWrap:'wrap',justifyContent:'center'}}>
 {(mode==='confirm'||mode==='reset')&&action('إعادة إرسال الرمز',()=>void submit(true))}
 {mode!=='signup'&&action('إنشاء حساب جديد',()=>switchMode('signup'))}
 {mode!=='confirm'&&action('لدي رمز تأكيد',()=>switchMode('confirm'))}
 {mode!=='recover'&&mode!=='reset'&&action('نسيت كلمة المرور',()=>switchMode('recover'))}
 {mode!=='reset'&&action('لدي رمز استرداد',()=>switchMode('reset'))}
 </View></>}
 {!!message&&<Notice>{message}</Notice>}
 </AuthLayout>;
}
