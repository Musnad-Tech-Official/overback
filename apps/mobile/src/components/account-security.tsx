import {useRef,useState} from 'react';
import {View} from 'react-native';
import type {SupabaseClient} from '@supabase/supabase-js';
import {changeSignedInPassword,revokeOtherAccountSessions,accountSecurityMessage,validPassword,type AccountSecurityResult} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {Button,Field,Notice} from './ui';
import {ConfirmDialog} from './overlays';
import {SectionHeading} from './store-layout';
import {AccountSessions} from './account-sessions';

export function AccountSecurity({client,userId}:{client:SupabaseClient;userId:string}){
 const [expanded,setExpanded]=useState(false),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[repeat,setRepeat]=useState(''),[busy,setBusy]=useState<'password'|'sessions'|null>(null),[confirm,setConfirm]=useState(false),[result,setResult]=useState<AccountSecurityResult|null>(null);
 const [sessionRevision,setSessionRevision]=useState(0);
 const lock=useRef(false),own=()=>useAuthStore.getState().session?.user.id===userId;
 const clear=()=>{setCurrent('');setNext('');setRepeat('')};
 const run=async(kind:'password'|'sessions')=>{
  if(lock.current||!own())return;
  lock.current=true;setBusy(kind);setResult(null);
  try{const value=kind==='password'?await changeSignedInPassword(client,userId,current,next,repeat,own):await revokeOtherAccountSessions(client,userId,own);if(own()){setResult(value);if(value==='revoked'||value==='changed'||value==='changed-revoke-failed')setSessionRevision(v=>v+1);if(value==='changed'||value==='changed-revoke-failed')setExpanded(false)}}finally{clear();setConfirm(false);setBusy(null);lock.current=false}
 };
 const success=result==='changed'||result==='revoked';
 return <View className="gap-3"><SectionHeading title="أمان الحساب"/><Button label={expanded?'إلغاء تغيير كلمة المرور':'تغيير كلمة المرور'} variant="outline" disabled={!!busy} onPress={()=>{clear();setResult(null);setExpanded(v=>!v)}}/>
 {expanded&&<><Field label="كلمة المرور الحالية" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/><Field label="كلمة المرور الجديدة" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Field label="تأكيد كلمة المرور الجديدة" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Notice>بعد تغيير كلمة المرور سنحاول إنهاء جلسات الأجهزة الأخرى، مع الإبقاء على هذا الجهاز.</Notice><Button label="حفظ كلمة المرور الجديدة" disabled={!!busy||!current||!validPassword(next)||next!==repeat||next===current} busy={busy==='password'} onPress={()=>void run('password')}/></>}
 {process.env.EXPO_PUBLIC_OVERBACK_SESSION_LIST_ENABLED==='true'&&<AccountSessions key={userId+':'+sessionRevision} client={client} userId={userId} revision={sessionRevision}/>}
 <Button label="إنهاء جلسات الأجهزة الأخرى" variant="secondary" disabled={!!busy} onPress={()=>{setResult(null);setConfirm(true)}}/>
 {!!result&&<Notice tone={success?'success':'warning'}>{accountSecurityMessage(result)}</Notice>}
 <ConfirmDialog open={confirm} title="إنهاء الجلسات الأخرى" message="ستحتاج إلى تسجيل الدخول مرة أخرى على الأجهزة الأخرى. قد تبقى رموز الوصول الصادرة صالحة إلى نهاية مدتها." confirmLabel="إنهاء الجلسات" busy={busy==='sessions'} onClose={()=>setConfirm(false)} onConfirm={()=>void run('sessions')}/>
 </View>
}
