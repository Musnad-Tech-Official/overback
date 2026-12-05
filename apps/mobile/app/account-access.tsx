import {AppText as Text,AppTextInput as TextInput} from '../src/theme/typography';
import { useState,useRef } from 'react';
import { View,Pressable,StyleSheet,ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { theme } from '@overback/theme';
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
 const inputStyle=[styles.input,{color:colors.text,borderColor:colors.border,backgroundColor:colors.background}];
 const textStyle={color:colors.text,textAlign:'right' as const};
 const action=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={[styles.button,{opacity:busy?0.5:1}]}><Text style={styles.buttonText}>{label}</Text></Pressable>;
 return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}><ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
 <View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}>
 <Text accessibilityRole="header" style={[styles.title,textStyle]}>{titles[mode]}</Text>
 {!enabled?<Text style={textStyle}>إنشاء الحسابات والاسترداد غير متاحين حالياً حتى تفعيل خدمة البريد.</Text>:<>
 <Text style={textStyle}>البريد الإلكتروني</Text><TextInput accessibilityLabel="البريد الإلكتروني" style={inputStyle} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254}/>
 {(mode==='confirm'||mode==='reset')&&<><Text style={textStyle}>رمز التحقق</Text><TextInput accessibilityLabel="رمز التحقق" style={inputStyle} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} maxLength={8}/></>}
 {(mode==='signup'||mode==='reset')&&<><Text style={textStyle}>{mode==='reset'?'كلمة المرور الجديدة (مختلفة عن الحالية)':'كلمة المرور'}</Text><TextInput accessibilityLabel={mode==='reset'?'كلمة المرور الجديدة':'كلمة المرور'} style={inputStyle} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Text style={textStyle}>تأكيد كلمة المرور</Text><TextInput accessibilityLabel="تأكيد كلمة المرور" style={inputStyle} value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/></>}
 {action(busy?'جارٍ الاتصال…':mode==='recover'?'إرسال رمز الاسترداد':titles[mode],()=>void submit())}
 {(mode==='confirm'||mode==='reset')&&action('إعادة إرسال الرمز',()=>void submit(true))}
 {mode!=='signup'&&action('إنشاء حساب جديد',()=>switchMode('signup'))}
 {mode!=='confirm'&&action('لدي رمز تأكيد',()=>switchMode('confirm'))}
 {mode!=='recover'&&mode!=='reset'&&action('نسيت كلمة المرور',()=>switchMode('recover'))}
 {mode!=='reset'&&action('لدي رمز استرداد',()=>switchMode('reset'))}
 </>}
 {!!message&&<Text accessibilityLiveRegion="polite" style={textStyle}>{message}</Text>}
 <Link href="/login" style={{color:colors.text,textAlign:'center'}}>العودة إلى تسجيل الدخول</Link>
 <Link href="/" style={{color:colors.text,textAlign:'center'}}>متابعة تصفح المتجر</Link>
 </View></ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({root:{flexGrow:1,justifyContent:'center',padding:24},panel:{width:'100%',maxWidth:theme.control.maxFormWidth,alignSelf:'center',borderRadius:theme.radius.large,borderWidth:1,padding:24,gap:12},title:{fontSize:28,fontWeight:'700'},input:{padding:12,borderWidth:1,borderRadius:10,minHeight:theme.control.minHeight,textAlign:'left'},button:{backgroundColor:theme.brand.primary,padding:14,borderRadius:theme.radius.medium},buttonText:{color:theme.brand.onPrimary,textAlign:'center',fontWeight:'700'}});
