import {AuthLayout,AuthAction} from '../src/components/auth-layout';
import {AppText as Text} from '../src/theme/typography';
import {useState,useRef} from 'react';
import {View} from 'react-native';
import {Chip} from '../src/components/design-primitives';
import {Field,Button,Notice} from '../src/components/ui';
import {useRouter,useLocalSearchParams} from 'expo-router';
import {accountReturnParams} from '../src/lib/shop-routes';
import {authDestination} from '../src/lib/checkout-presentation';
import {useTheme} from '../src/theme/theme-provider';
import {getAuthClient} from '../src/lib/auth-client';
import {validAccountPhone,validEmail} from '@overback/api';
import {useAuthStore,useAuthReturn} from '../src/state/app-state';
const phoneEnabled=process.env.EXPO_PUBLIC_OVERBACK_PHONE_AUTH_ENABLED==='true';
export default function Login(){
 const {colors}=useTheme(),router=useRouter(),ready=useAuthStore(s=>s.ready);
 const params=useLocalSearchParams(),next=authDestination(params.next),accountReturn=next==='/my-shop'?accountReturnParams(params.section,params.status):{};
 const [mode,setMode]=useState<'email'|'phone'>('email'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[confirmationNeeded,setConfirmationNeeded]=useState(false);const lock=useRef(false);
 const valid=mode==='email'?validEmail(email):phoneEnabled&&validAccountPhone(email);
 async function submit(){if(lock.current||!ready||!valid||!password)return;lock.current=true;setBusy(true);setMessage('');setConfirmationNeeded(false);
 try{useAuthReturn.getState().setTo(next,accountReturn);const {error}=await getAuthClient().auth.signInWithPassword(mode==='phone'?{phone:email.trim(),password}:{email:email.trim(),password});if(error){useAuthReturn.getState().clear();const unconfirmed=error.code==='email_not_confirmed'||error.code==='phone_not_confirmed';setConfirmationNeeded(unconfirmed);setMessage(unconfirmed?'حسابك يحتاج إلى التأكيد قبل تسجيل الدخول.':'تعذر تسجيل الدخول. تحقق من بيانات الدخول وكلمة المرور وتأكيد الحساب.');}else setPassword('');}
 catch{useAuthReturn.getState().clear();setMessage('تعذر الاتصال. تحقق من إعداد الاتصال وحاول مرة أخرى.');}
 finally{lock.current=false;setBusy(false);}}
 return <AuthLayout title="مرحباً بعودتك" description="سجّل الدخول وأكمل تسوقك." footer={<><View className="flex-row-reverse flex-wrap items-center justify-center gap-1"><Text style={{color:colors.muted,fontSize:13,textAlign:'center'}}>ليس لديك حساب؟</Text><AuthAction label="إنشاء حساب" accent disabled={busy} onPress={()=>router.push({pathname:'/account-access',params:next==='/'?{next:'home'}:next==='/cart'?{next:'cart'}:next==='/delete-account'?{next:'delete-account'}:accountReturn})}/></View><Button label="متابعة التسوق كضيف" icon="bag" variant="outline" disabled={busy} onPress={()=>(useAuthReturn.getState().clear(),next==='/delete-account'?router.dismissTo('/delete-account'):router.replace(next==='/cart'?'/cart':'/'))}/></>}>
 {!ready?<Text style={{color:colors.muted,textAlign:'right'}}>جارٍ التحقق من الجلسة…</Text>:<>
 {phoneEnabled&&<View className="flex-row-reverse gap-2">{(['email','phone'] as const).map(value=><Chip key={value} label={value==='email'?'البريد الإلكتروني':'رقم الهاتف'} icon={value==='email'?'mail':'smartphone'} selected={mode===value} disabled={busy} onPress={()=>{if(value!==mode){setMode(value);setEmail('');setPassword('');setMessage('');setConfirmationNeeded(false)}}}/>)}</View>}
 <Field icon={mode==='email'?'mail':'smartphone'} valid={!!email&&valid} label={mode==='email'?'البريد الإلكتروني':'رقم الهاتف الدولي (+967…)'} value={email} onChangeText={v=>{setEmail(v);setMessage('');setConfirmationNeeded(false)}} error={email.length>0&&!valid?(mode==='email'?'أدخل بريداً إلكترونياً صالحاً':'أدخل رقم هاتف دولياً صالحاً'):undefined} placeholder={mode==='email'?'name@example.com':'+967…'} keyboardType={mode==='email'?'email-address':'phone-pad'} autoCapitalize="none" autoCorrect={false} autoComplete={mode==='email'?'email':'tel'} editable={!busy} maxLength={mode==='email'?254:16}/>
 <Field icon="lock" label="كلمة المرور" value={password} onChangeText={v=>{setPassword(v);setMessage('');setConfirmationNeeded(false)}} placeholder="أدخل كلمة المرور" returnKeyType="go" onSubmitEditing={()=>void submit()} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/>
 <AuthAction align="end" label="نسيت كلمة المرور؟" disabled={busy} onPress={()=>router.push({pathname:'/account-access',params:{mode:'recover',...(mode==='phone'?{channel:'phone'}:{}),...(next==='/'?{next:'home'}:next==='/cart'?{next:'cart'}:next==='/delete-account'?{next:'delete-account'}:accountReturn)}})}/>
 <Button icon="login" label={busy?'جارٍ الاتصال…':'تسجيل الدخول'} busy={busy} disabled={!valid||!password} onPress={()=>void submit()}/></>}
 {!!message&&<Notice>{message}</Notice>}{confirmationNeeded&&<AuthAction label="تأكيد الحساب" icon="shield" disabled={busy} onPress={()=>router.push({pathname:'/account-access',params:{mode:'confirm',...(mode==='phone'?{channel:'phone'}:{}),...(next==='/'?{next:'home'}:next==='/cart'?{next:'cart'}:next==='/delete-account'?{next:'delete-account'}:accountReturn)}})}/>}</AuthLayout>;
}
