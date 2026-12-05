import {Brand} from '../src/components/brand';
import {AppText as Text,useAppFont} from '../src/theme/typography';
import {useState,useRef} from 'react';
import {Screen,Card,Heading,Field,Button,Notice} from '../src/components/ui';
import {Link} from 'expo-router';
import {useTheme} from '../src/theme/theme-provider';
import {getAuthClient} from '../src/lib/auth-client';
import {useAuthStore} from '../src/state/app-state';
export default function Login(){
 const {colors}=useTheme(),fontFamily=useAppFont(),ready=useAuthStore(s=>s.ready);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');const lock=useRef(false);
 async function submit(){if(lock.current||!ready||!email.trim()||!password)return;lock.current=true;setBusy(true);setMessage('');
 try{const {error}=await getAuthClient().auth.signInWithPassword({email:email.trim(),password});if(error)setMessage('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وتأكيد الحساب.');else setPassword('');}
 catch{setMessage('تعذر الاتصال. تحقق من إعداد الاتصال وحاول مرة أخرى.');}
 finally{lock.current=false;setBusy(false);}}
 return <Screen><Card><Brand/><Heading>تسجيل الدخول</Heading>
 {!ready?<Text style={{color:colors.muted,textAlign:'right'}}>جارٍ التحقق من الجلسة…</Text>:<>
 <Field label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254}/>
 <Field label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/>
 <Button label={busy?'جارٍ الاتصال…':'دخول'} busy={busy} disabled={!email.trim()||!password} onPress={()=>void submit()}/>
 <Link href="/account-access" style={{color:colors.link,fontFamily,textAlign:'center'}}>إنشاء حساب أو استرداد كلمة المرور</Link></>}
 {!!message&&<Notice>{message}</Notice>}<Link href="/" style={{color:colors.link,fontFamily,textAlign:'center'}}>متابعة تصفح المتجر</Link></Card></Screen>;
}
