import {useRef,useState} from 'react';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {changeSignedInPassword,revokeOtherAccountSessions,accountSecurityMessage,validPassword,type AccountSecurityResult} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {Button,Field,Notice} from './ui';
import {BottomSheet,ConfirmDialog} from './overlays';
import {SectionHeading} from './store-layout';
import {AccountSessions} from './account-sessions';

export function AccountSecurity({client,userId,mode='all'}:{client:SupabaseClient;userId:string;mode?:'all'|'password'|'sessions'}){
 const [expanded,setExpanded]=useState(false),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[repeat,setRepeat]=useState(''),[busy,setBusy]=useState<'password'|'sessions'|null>(null),[confirm,setConfirm]=useState(false),[result,setResult]=useState<AccountSecurityResult|null>(null);
 const [sessionRevision,setSessionRevision]=useState(0);
 const lock=useRef(false),own=()=>useAuthStore.getState().session?.user.id===userId;
 const user=useAuthStore(s=>s.session?.user.id===userId?s.session.user:null),capabilityEnabled=process.env.EXPO_PUBLIC_OVERBACK_PASSWORD_CAPABILITY_ENABLED==='true';
 const capability=useQuery({queryKey:['own-password-capability',userId],enabled:capabilityEnabled&&mode!=='sessions'&&!!user,queryFn:async({signal})=>{if(!own())throw Error('session changed');const {data,error}=await client.rpc('overback_own_password_capability',{p_actor:userId}).abortSignal(signal);if(error||!own()||typeof data!=='boolean')throw Error('password capability unavailable');return data},gcTime:0,staleTime:0,retry:false});
 const canChange=!capabilityEnabled||capability.data===true;
 const clear=()=>{setCurrent('');setNext('');setRepeat('')};
 const run=async(kind:'password'|'sessions')=>{
  if(lock.current||!own())return;
  lock.current=true;setBusy(kind);setResult(null);
  try{const value=kind==='password'?await changeSignedInPassword(client,userId,current,next,repeat,own):await revokeOtherAccountSessions(client,userId,own);if(own()){setResult(value);if(value==='revoked'||value==='changed'||value==='changed-revoke-failed')setSessionRevision(v=>v+1);if(value==='changed'||value==='changed-revoke-failed')setExpanded(false)}}finally{clear();setConfirm(false);setBusy(null);lock.current=false}
 };
 const success=result==='changed'||result==='revoked';
 return <View className="gap-3">{mode!=='sessions'&&<><SectionHeading title="أمان الحساب"/>{canChange?<Button label="تغيير كلمة المرور" variant="outline" disabled={!!busy} onPress={()=>{clear();setResult(null);setExpanded(v=>!v)}}/>:capability.isPending?<Notice>جارٍ التحقق من طريقة تسجيل الدخول…</Notice>:capability.isError?<><Notice>تعذر التحقق من إعدادات كلمة المرور.</Notice><Button label="إعادة المحاولة" variant="ghost" onPress={()=>void capability.refetch()}/></>:<Notice>لا توجد كلمة مرور مرتبطة بهذا الحساب. لإعداد كلمة مرور، استخدم استرداد الحساب عبر وسيلة الاتصال المؤكدة من شاشة تسجيل الدخول.</Notice>}
 <BottomSheet open={expanded&&canChange} title="تغيير كلمة المرور" dismissible={!busy} onClose={()=>{if(!busy){clear();setExpanded(false);setResult(null)}}}><Field label="كلمة المرور الحالية" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" editable={!busy} maxLength={1024}/><Field label="كلمة المرور الجديدة" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Field label="تأكيد كلمة المرور الجديدة" value={repeat} onChangeText={setRepeat} secureTextEntry autoComplete="new-password" editable={!busy} maxLength={72}/><Notice>بعد تغيير كلمة المرور سنحاول إنهاء جلسات الأجهزة الأخرى، مع الإبقاء على هذا الجهاز.</Notice><Button label="حفظ كلمة المرور الجديدة" disabled={!!busy||!canChange||!current||!validPassword(next)||next!==repeat||next===current} busy={busy==='password'} onPress={()=>void run('password')}/>{!!result&&!success&&<Notice tone="warning">{accountSecurityMessage(result)}</Notice>}</BottomSheet></>}
 {mode!=='password'&&process.env.EXPO_PUBLIC_OVERBACK_SESSION_LIST_ENABLED==='true'&&<AccountSessions key={userId+':'+sessionRevision} client={client} userId={userId} revision={sessionRevision}/>}
 {mode!=='password'||process.env.EXPO_PUBLIC_OVERBACK_SESSION_LIST_ENABLED!=='true'?<Button label="إنهاء جلسات الأجهزة الأخرى" variant="danger" disabled={!!busy} onPress={()=>{setResult(null);setConfirm(true)}}/>:null}
 {!!result&&<Notice tone={success?'success':'warning'}>{accountSecurityMessage(result)}</Notice>}
 <ConfirmDialog open={confirm} title="إنهاء الجلسات الأخرى" message="ستحتاج إلى تسجيل الدخول مرة أخرى على الأجهزة الأخرى. قد تبقى رموز الوصول الصادرة صالحة إلى نهاية مدتها." confirmLabel="إنهاء الجلسات" busy={busy==='sessions'} onClose={()=>setConfirm(false)} onConfirm={()=>void run('sessions')}/>
 </View>
}
