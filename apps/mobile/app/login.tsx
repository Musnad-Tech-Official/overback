import {AppText as Text,AppTextInput as TextInput} from '../src/theme/typography';
import { useEffect, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { theme } from '@overback/theme';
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
  const inputStyle = [styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }];
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.title, {color:colors.text}]}>{session ? 'حسابي' : 'تسجيل الدخول'}</Text>
      {!ready ? <Text style={{color:colors.muted}}>جارٍ التحقق من الجلسة…</Text> : session ?
        <><Text style={{color:colors.text,textAlign:'right'}}>تم تسجيل الدخول.</Text>{client.current && <CustomerProfile key={session.user.id} client={client.current} userId={session.user.id}/>}<Pressable accessibilityRole="button" disabled={busy} onPress={signOut} style={styles.button}><Text style={styles.buttonText}>تسجيل الخروج</Text></Pressable></> :
        <><Text style={{color:colors.text,textAlign:'right'}}>البريد الإلكتروني</Text><TextInput accessibilityLabel="البريد الإلكتروني" style={inputStyle} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" editable={!busy} maxLength={254}/>
        <Text style={{color:colors.text,textAlign:'right'}}>كلمة المرور</Text><TextInput accessibilityLabel="كلمة المرور" style={inputStyle} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/>
        <Pressable accessibilityRole="button" disabled={busy || !client.current || !email.trim() || !password} onPress={submit} style={[styles.button,{opacity:busy||!client.current||!email.trim()||!password?0.5:1}]}><Text style={styles.buttonText}>{busy?'جارٍ الاتصال…':'دخول'}</Text></Pressable></>}
      {!session && ready && <Link href="/account-access" style={{color:colors.text,textAlign:'center'}}>إنشاء حساب أو استرداد كلمة المرور</Link>}
      {!!message && <Text accessibilityLiveRegion="polite" style={{color:colors.text,textAlign:'right'}}>{message}</Text>}
      <Link href="/" style={{color:colors.text,textAlign:'center'}}>متابعة تصفح المتجر</Link>
    </View>
  </ScrollView></SafeAreaView>;
}
const styles = StyleSheet.create({
 root:{flexGrow:1,justifyContent:'center',padding:24},panel:{width:'100%',maxWidth:theme.control.maxFormWidth,alignSelf:'center',borderRadius:theme.radius.large,borderWidth:1,padding:24,gap:12},
 title:{fontSize:28,fontWeight:'700',textAlign:'right'},input:{padding:12,borderWidth:1,borderRadius:10,minHeight:theme.control.minHeight,textAlign:'left'},button:{backgroundColor:theme.brand.primary,padding:14,borderRadius:theme.radius.medium},buttonText:{color:theme.brand.onPrimary,textAlign:'center',fontWeight:'700'}
});
