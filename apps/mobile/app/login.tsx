import {Brand} from '../src/components/brand';
import {AppText as Text,useAppFont} from '../src/theme/typography';
import { useEffect, useRef, useState } from 'react';
import {Screen,Card,Heading,Field,Button,Notice} from '../src/components/ui';
import { Link } from 'expo-router';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {useTheme} from '../src/theme/theme-provider';
import { getAuthClient } from '../src/lib/auth-client';
import { CustomerProfile } from '../src/components/customer-profile';

export default function Login() {
  const {colors} = useTheme();
  const client = useRef<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    try {
      const c = getAuthClient(); client.current = c;
      const { data: { subscription } } = c.auth.onAuthStateChange((_event, current) => { setSession(current); setReady(true); });
      return () => { subscription.unsubscribe(); };
    } catch { setMessage('إعداد الاتصال غير مكتمل.'); setReady(true); }
  }, []);
  async function submit() {
    if (!client.current || busy || !ready || !email.trim() || !password) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await client.current.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setMessage('تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور وتأكيد الحساب.');
      else setPassword('');
    } catch { setMessage('تعذر الاتصال. حاول مرة أخرى.'); }
    finally { setBusy(false); }
  }
  async function signOut() {
    if (!client.current || busy) return;
    setBusy(true); setMessage('');
    try { const { error } = await client.current.auth.signOut({ scope: 'local' }); if (error) setMessage('تعذر تسجيل الخروج. حاول مجدداً.'); }
    catch { setMessage('تعذر تسجيل الخروج.'); } finally { setBusy(false); }
  }
  const fontFamily=useAppFont();
  return <Screen><Card><Brand/>
      <Heading>{session ? 'حسابي' : 'تسجيل الدخول'}</Heading>
      {!ready ? <Text style={{color:colors.muted,textAlign:'right'}}>جارٍ التحقق من الجلسة…</Text> : session ?
        <><Text style={{color:colors.text,textAlign:'right'}}>تم تسجيل الدخول.</Text>{client.current && <CustomerProfile key={session.user.id} client={client.current} userId={session.user.id}/>}<Button label="تسجيل الخروج" variant="secondary" busy={busy} onPress={signOut}/></> :
        <><Field label="البريد الإلكتروني" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254}/>
        <Field label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/>
        <Button label={busy?'جارٍ الاتصال…':'دخول'} busy={busy} disabled={!client.current||!email.trim()||!password} onPress={submit}/></>}
      {!session && ready && <Link href="/account-access" style={{color:colors.link,fontFamily,textAlign:'center'}}>إنشاء حساب أو استرداد كلمة المرور</Link>}
      {!!message && <Notice>{message}</Notice>}
      <Link href="/" style={{color:colors.link,fontFamily,textAlign:'center'}}>متابعة تصفح المتجر</Link>
  </Card></Screen>;
}
