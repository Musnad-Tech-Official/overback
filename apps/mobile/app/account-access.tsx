import {accountReturnParams} from '../src/lib/shop-routes';
import {AuthLayout,AuthAction} from '../src/components/auth-layout';
import {View} from 'react-native';
import { useState,useRef,useEffect } from 'react';
import {AppText} from '../src/theme/typography';
import {useTheme} from '../src/theme/theme-provider';
import {Chip} from '../src/components/design-primitives';
import {theme} from '@overback/theme';
import {displayNameSchema} from '@overback/validation';
import {OTPInput} from '../src/components/otp-input';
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
 const [mode,setMode]=useState<Mode>(()=>params.mode==='recover'?'recover':params.mode==='confirm'?'confirm':'signup');
 const [channel,setChannel]=useState<'email'|'phone'>(()=>params.channel==='phone'&&(params.mode==='recover'?phoneRecoveryEnabled:params.mode==='confirm'&&phoneSignupEnabled)?'phone':'email');
 const [name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[repeat,setRepeat]=useState(''),[code,setCode]=useState('');
 const [resetStep,setResetStep]=useState<'code'|'password'>('code');
 const [sentAddress,setSentAddress]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const locked=useRef(false),lastSent=useRef(0),[remaining,setRemaining]=useState(0);
 const {colors}=useTheme();
 useEffect(()=>{const timer=setInterval(()=>setRemaining(Math.max(0,Math.ceil((lastSent.current+60000-Date.now())/1000))),500);return()=>clearInterval(timer)},[]);
 function switchMode(next:Mode){if(locked.current)return;if(channel==='phone'&&((next==='signup'||next==='confirm')?!phoneSignupEnabled:!phoneRecoveryEnabled)){setChannel('email');setEmail('');}setMode(next);setSentAddress(null);setResetStep('code');setPassword('');setRepeat('');setCode('');setMessage('');}
 const registration=mode==='signup'||mode==='confirm',phoneOption=registration?phoneSignupEnabled:phoneRecoveryEnabled,channelEnabled=channel==='phone'?phoneOption:enabled;
 async function submit(resend=false){
  if(!channelEnabled||locked.current)return;
  if(mode==='signup'&&!resend&&!displayNameSchema.safeParse(name).success){setMessage('أدخل اسماً صالحاً.');return;}
  if(!(channel==='phone'?validAccountPhone(email):validEmail(email))){setMessage(channel==='phone'?'أدخل رقم هاتف دولياً صالحاً.':'أدخل بريداً إلكترونياً صالحاً.');return;}
  if(!resend&&(mode==='signup'||mode==='reset')&&(!validPassword(password)||password!==repeat)){setMessage('استخدم 12 حرفاً على الأقل ضمن الحد المسموح، وتأكد من تطابق كلمتي المرور.');return;}
  if(!resend&&(mode==='confirm'||mode==='reset')&&!validCode(code)){setMessage('أدخل رمز التحقق.');return;}
  if((resend||mode==='signup'||mode==='recover')&&Date.now()-lastSent.current<60000){setMessage('انتظر دقيقة بين طلبات إرسال الرمز.');return;}
  locked.current=true;setBusy(true);setMessage('');
  try{
   const c=createPublicClient(),address=email.trim();
   if(channel==='phone'&&mode==='signup'&&!resend){lastSent.current=Date.now();setRemaining(60);const result=await registerPhone(c,address,password,name);setPassword('');setRepeat('');if(result==='confirmation-required'){setMessage('خدمة تأكيد الهاتف غير مهيأة. تواصل مع الدعم.');return;}setSentAddress(address);setMode('confirm');setMessage('إذا أمكن إرسال الرمز فسيصلك عبر رسالة نصية.');}
   else if(channel==='phone'&&mode==='confirm'){if(resend){lastSent.current=Date.now();setRemaining(60);await c.auth.resend({type:'sms',phone:address});setMessage('إذا أمكن إعادة الإرسال فسيصلك الرمز.');}else{const ok=await confirmPhone(c,address,code);setCode('');setMessage(ok?'تم تأكيد الهاتف. يمكنك الآن تسجيل الدخول.':'تعذر التحقق. تأكد من صحة الرمز وصلاحيته.');}}
   else if(channel==='phone'&&(mode==='recover'||resend)){lastSent.current=Date.now();setRemaining(60);await requestPhoneRecovery(c,address);setSentAddress(address);setMode('reset');setResetStep('code');setCode('');setMessage('إذا كان الرقم مرتبطاً بحساب مؤهل للاسترداد فسيصلك رمز التحقق.');}
   else if(channel==='phone'&&mode==='reset'){const result=await resetPhonePassword(c,address,code,password);setCode('');setResetStep('code');setPassword('');setRepeat('');if(result==='changed'||result==='changed-revoke-failed'){setSentAddress(null);setMode('recover');setMessage(result==='changed'?'تم تغيير كلمة المرور. عد إلى تسجيل الدخول.':'تم تغيير كلمة المرور، لكن تعذر التحقق من إنهاء الجلسات الأخرى.');}else setMessage(result==='invalid'?'تحقق من رقم الهاتف والرمز وشروط كلمة المرور.':recoveryFailureMessage(result));}
   else if(mode==='signup'&&!resend){
    lastSent.current=Date.now();setRemaining(60);
    const result=await registerEmail(c,address,password,name);
    setPassword('');setRepeat('');
    if(result==='confirmation-required'){setMessage('خدمة تأكيد البريد غير مهيأة. تواصل مع الدعم.');return;}
    setSentAddress(address);setMode('confirm');setMessage('إذا أمكن إرسال رمز التأكيد، فستجده في بريدك. أدخله لإكمال التحقق.');
   }else if(mode==='confirm'){
    if(resend){lastSent.current=Date.now();setRemaining(60);await c.auth.resend({type:'signup',email:address});setMessage('إذا أمكن إعادة الإرسال، سيصلك رمز التأكيد.');}
    else{const ok=await confirmEmail(c,address,code);setCode('');setMessage(ok?'تم تأكيد البريد. يمكنك الآن تسجيل الدخول.':'تعذر التحقق. تأكد من صحة الرمز وصلاحيته.');}
   }else if(mode==='recover'||resend){
    lastSent.current=Date.now();setRemaining(60);await c.auth.resetPasswordForEmail(address);setSentAddress(address);setMode('reset');setResetStep('code');setCode('');setMessage('إذا كان الحساب مؤهلاً للاسترداد، فسيصلك رمز على البريد.');
   }else{
    const result=await resetEmailPassword(c,address,code,password);setCode('');setResetStep('code');setPassword('');setRepeat('');
    if(result==='changed'||result==='changed-revoke-failed'){setSentAddress(null);setMode('recover');setMessage(result==='changed'?'تم تغيير كلمة المرور. عد إلى تسجيل الدخول.':'تم تغيير كلمة المرور، لكن تعذر التحقق من إنهاء الجلسات الأخرى.');}
    else setMessage(recoveryFailureMessage(result));
   }
  }catch{setMessage('تعذر إكمال الطلب. حاول مجدداً لاحقاً.');}
  finally{locked.current=false;setBusy(false);}
 }
 const descriptions:Record<Mode,string>={signup:'انضم إلى أوفر باك وابدأ التسوق.',confirm:'أدخل الرمز المرسل إلى بريدك لتأكيد الحساب.',recover:'أدخل بريد حسابك لإرسال رمز الاسترداد.',reset:resetStep==='code'?'أدخل رمز الاسترداد.':'اختر كلمة مرور جديدة.'};
 const action=(label:string,onPress:()=>void,disabled=false)=><AuthAction label={label} disabled={busy||disabled} onPress={onPress}/>;
 const validAddress=channel==='phone'?validAccountPhone(email):validEmail(email),needsPassword=mode==='signup'||mode==='reset'&&resetStep==='password',needsCode=mode==='confirm'||mode==='reset'&&resetStep==='code';
 const canSubmit=validAddress&&(mode!=='signup'||displayNameSchema.safeParse(name).success)&&(!needsPassword||validPassword(password)&&password===repeat)&&(!(mode==='confirm'||mode==='reset')||validCode(code))&&(!(mode==='signup'||mode==='recover')||remaining===0);
 return <AuthLayout title={channel==='phone'&&mode==='confirm'?'تأكيد رقم الهاتف':titles[mode]} description={channel==='phone'?(registration?'أنشئ حسابك وأكد رقم هاتفك برسالة نصية.':'استرداد حسابك برقم هاتف مؤكد مرتبط به.'):descriptions[mode]} footer={<View className="flex-row-reverse flex-wrap items-center justify-center gap-1">{mode==='signup'&&<AppText className="text-sm" style={{color:colors.muted}}>لديك حساب بالفعل؟</AppText>}<AuthAction accent={mode==='signup'} label="العودة إلى تسجيل الدخول" disabled={busy} onPress={()=>router.replace({pathname:'/login',params:params.next==='home'?{next:'home'}:params.next==='cart'?{next:'cart'}:params.next==='delete-account'?{next:'delete-account'}:accountReturnParams(params.section,params.status)})}/></View>}>
 {phoneOption&&!needsCode&&<View className="flex-row-reverse gap-2">{(['email','phone'] as const).map(value=><Chip key={value} label={value==='email'?'البريد الإلكتروني':'رقم الهاتف'} icon={value==='email'?'mail':'smartphone'} selected={channel===value} disabled={busy} onPress={()=>{if(value!==channel){setChannel(value);setEmail('');setPassword('');setRepeat('');setCode('');setMessage('')}}}/>)}</View>}
 {!channelEnabled?<Notice>خدمة التحقق المحددة غير متاحة حالياً.</Notice>:<>
 {mode==='signup'&&<Field icon="account" valid={!!name&&displayNameSchema.safeParse(name).success} label="الاسم الكامل" value={name} onChangeText={setName} placeholder="أدخل اسمك الكامل" error={name.length>0&&!displayNameSchema.safeParse(name).success?'أدخل اسماً صالحاً':undefined} maxLength={100} autoComplete="name" direction="rtl" editable={!busy}/>}
 {(mode==='confirm'||mode==='reset')&&sentAddress?<View className="gap-1 rounded-xl border px-3 py-2" style={{borderColor:colors.border,backgroundColor:colors.surface}}><AppText className="text-right text-xs" style={{color:colors.muted}}>{channel==='phone'?'رقم الهاتف':'البريد الإلكتروني'}</AppText><AppText selectable className="text-center text-sm" style={{color:colors.text,writingDirection:'ltr'}}>{sentAddress}</AppText></View>:<Field icon={channel==='phone'?'smartphone':'mail'} valid={!!email&&validAddress} label={channel==='phone'?'رقم الهاتف الدولي (+967…)':'البريد الإلكتروني'} value={email} onChangeText={setEmail} error={email.length>0&&!validAddress?'تحقق من وسيلة الاتصال':undefined} placeholder={channel==='email'?'name@example.com':'+967…'} keyboardType={channel==='phone'?'phone-pad':'email-address'} autoCapitalize="none" autoCorrect={false} autoComplete={channel==='phone'?'tel':'email'} editable={!busy} maxLength={channel==='phone'?16:254}/>}
 {needsCode&&<OTPInput value={code} onChange={setCode} busy={busy}/>}
 {mode==='reset'&&resetStep==='password'&&<Notice>سيُتحقق من الرمز عند حفظ كلمة المرور الجديدة.</Notice>}
 {needsPassword&&<><Field icon="lock" placeholder="أدخل كلمة المرور" label={mode==='reset'?'كلمة المرور الجديدة (مختلفة عن الحالية)':'كلمة المرور'} value={password} onChangeText={setPassword} hint="12 حرفاً على الأقل." error={password.length>0&&!validPassword(password)?password.length<12?'استخدم 12 حرفاً على الأقل.':'كلمة المرور أطول من الحد المسموح.':undefined} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/>{!!password&&<PasswordGuidance value={password}/>}<Field icon="lock" placeholder="أعد إدخال كلمة المرور" label="تأكيد كلمة المرور" value={repeat} onChangeText={setRepeat} error={repeat.length>0&&repeat!==password?'كلمتا المرور غير متطابقتين.':undefined} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/></>}
 <Button icon={mode==='signup'?'user-plus':mode==='recover'?'send':mode==='confirm'?'check':resetStep==='code'?'arrow-right':'lock'} label={busy?'جارٍ الاتصال…':mode==='recover'?'إرسال رمز الاسترداد':mode==='reset'&&resetStep==='code'?'متابعة':channel==='phone'&&mode==='confirm'?'تأكيد رقم الهاتف':titles[mode]} busy={busy} disabled={!canSubmit} onPress={()=>{if(mode==='reset'&&resetStep==='code'){setResetStep('password');setMessage('');return}void submit()}}/>
 <View className="gap-1">
 {needsCode&&action(remaining>0?'إعادة إرسال الرمز ('+remaining+' ث)':'إعادة إرسال الرمز',()=>void submit(true),remaining>0||!validAddress)}
 {mode==='recover'&&action('لدي رمز استرداد',()=>switchMode('reset'))}
 {mode==='confirm'&&sentAddress&&action('تغيير بيانات التسجيل',()=>switchMode('signup'))}
 {mode==='reset'&&resetStep==='password'&&action('تعديل رمز الاسترداد',()=>{setResetStep('code');setPassword('');setRepeat('')})}
 {mode==='reset'&&action('تغيير وسيلة الاسترداد',()=>switchMode('recover'))}
 {remaining>0&&!needsCode&&<AppText className="text-center text-xs" style={{color:colors.muted}}>يمكن طلب رمز جديد بعد {remaining} ثانية.</AppText>}
 </View></>}
 {!!message&&<Notice>{message}</Notice>}
 </AuthLayout>;
}

function PasswordGuidance({value}:{value:string}){
 const {colors}=useTheme(),accepted=validPassword(value),length=Array.from(value).length;
 const variety=Number(/[a-z]/i.test(value))+Number(/[0-9]/.test(value))+Number(/[^a-z0-9]/i.test(value));
 const level=!accepted?1:length>=16&&variety>=2?3:2;
 const tone=level===1?colors.warning:level===2?colors.link:colors.success;
 return <View className="gap-1"><View className="flex-row-reverse gap-1">{[1,2,3].map(n=><View key={n} className="flex-1 h-1" style={{backgroundColor:n<=level?tone:colors.border,borderRadius:theme.radius.small}}/>)}</View><AppText className="text-right text-xs" style={{color:tone}}>{!accepted?'لم تستوفِ الشروط بعد':level===3?'طول وتنوع أفضل':'تستوفي شروط كلمة المرور'}</AppText></View>;
}
