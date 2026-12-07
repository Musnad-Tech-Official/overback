import {AuthLayout,AuthAction} from '../src/components/auth-layout';
import {AppText as Text} from '../src/theme/typography';
import {useState,useRef} from 'react';
import {Field,Button,Notice} from '../src/components/ui';
import {useRouter,useLocalSearchParams} from 'expo-router';
import {authDestination} from '../src/lib/checkout-presentation';
import {useTheme} from '../src/theme/theme-provider';
import {getAuthClient} from '../src/lib/auth-client';
import {useAuthStore,useAuthReturn} from '../src/state/app-state';
export default function Login(){
 const {colors}=useTheme(),router=useRouter(),ready=useAuthStore(s=>s.ready);
 const next=authDestination(useLocalSearchParams().next);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');const lock=useRef(false);
 async function submit(){if(lock.current||!ready||!email.trim()||!password)return;lock.current=true;setBusy(true);setMessage('');
 try{useAuthReturn.getState().setTo(next);const {error}=await getAuthClient().auth.signInWithPassword({email:email.trim(),password});if(error){useAuthReturn.getState().clear();setMessage('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وتأكيد الحساب.');}else setPassword('');}
 catch{useAuthReturn.getState().clear();setMessage('تعذر الاتصال. تحقق من إعداد الاتصال وحاول مرة أخرى.');}
 finally{lock.current=false;setBusy(false);}}
 return <AuthLayout title="مرحباً بعودتك" description="سجّل الدخول إلى حسابك لمتابعة طلباتك وإدارة بياناتك." footer={<><Text style={{color:colors.muted,fontSize:13,textAlign:'center'}}>جديد في أوفر باك؟</Text><AuthAction label="إنشاء حساب" disabled={busy} onPress={()=>router.push({pathname:'/account-access',params:next==='/cart'?{next:'cart'}:{}})}/><AuthAction label="متابعة التسوق كضيف" disabled={busy} onPress={()=>(useAuthReturn.getState().clear(),router.replace(next==='/cart'?'/cart':'/'))}/></>}>
 {!ready?<Text style={{color:colors.muted,textAlign:'right'}}>جارٍ التحقق من الجلسة…</Text>:<>
 <Field label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254}/>
 <Field label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/>
 <AuthAction label="نسيت كلمة المرور؟" disabled={busy} onPress={()=>router.push({pathname:'/account-access',params:{mode:'recover',...(next==='/cart'?{next:'cart'}:{})}})}/>
 <Button label={busy?'جارٍ الاتصال…':'تسجيل الدخول'} busy={busy} disabled={!email.trim()||!password} onPress={()=>void submit()}/></>}
 {!!message&&<Notice>{message}</Notice>}</AuthLayout>;
}
