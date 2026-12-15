import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import type {SupabaseClient} from '@supabase/supabase-js';
import {checkOwnContactChange,confirmOwnContactChange,requestOwnContactChange,validEmail,validAccountPhone,validCode,type ContactKind,type ContactChangeResult} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {Button,Field,Notice} from './ui';
import {BottomSheet} from './overlays';
import {Icon} from './icons';
import {StatusBadge} from './design-primitives';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
const emailEnabled=process.env.EXPO_PUBLIC_OVERBACK_EMAIL_CHANGE_ENABLED==='true';
const phoneEnabled=process.env.EXPO_PUBLIC_OVERBACK_PHONE_AUTH_ENABLED==='true';
const messages:Record<ContactChangeResult,string>={invalid:'تحقق من البيانات ورمز التحقق.', 'identity-changed':'تغيرت الجلسة. أعد تسجيل الدخول.',requested:'تم طلب التغيير. أدخل رمز التحقق المرسل إليك.', 'awaiting-confirmation':'لم يُعتمد التغيير بعد. قد يلزم تأكيد البريد القديم والجديد.',confirmed:'تم التحقق من بيانات الاتصال الجديدة على الخادم.',unavailable:'تعذر تأكيد العملية. تحقق من الاتصال وصلاحية الرمز وإعداد خدمة التحقق.'};
export function AccountContacts({client,userId}:{client:SupabaseClient;userId:string}){
 const {colors}=useTheme(),user=useAuthStore(s=>s.session?.user.id===userId?s.session.user:null);
 const [kind,setKind]=useState<ContactKind|null>(null),[target,setTarget]=useState(''),[address,setAddress]=useState<'old'|'new'>('new'),[code,setCode]=useState(''),[requested,setRequested]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState<ContactChangeResult|null>(null);
 const [remaining,setRemaining]=useState(0);
 useEffect(()=>{const timer=setInterval(()=>setRemaining(Math.max(0,Math.ceil((last.current+60000-Date.now())/1000))),1000);return()=>clearInterval(timer)},[]);
 const lock=useRef(false),last=useRef(0),original=useRef(''),own=()=>useAuthStore.getState().session?.user.id===userId;
 const reset=()=>{setKind(null);setTarget('');setCode('');setRequested(false);setAddress('new');setResult(null)};
 const start=(next:ContactKind)=>{if(lock.current)return;reset();original.current=next==='email'?user?.email??'':user?.phone??'';setKind(next)};
 const run=async(action:'request'|'resend'|'confirm'|'check')=>{
  if(!kind||lock.current||!own())return;
  if((action==='request'||action==='resend')&&Date.now()-last.current<60000)return;
  if(action==='resend'&&!requested)return;
  lock.current=true;setBusy(true);setResult(null);
  try{
   let value:ContactChangeResult;
   if(action==='request'){last.current=Date.now();setRemaining(60);value=await requestOwnContactChange(client,userId,kind,target,own);}
   else if(action==='resend'){last.current=Date.now();setRemaining(60);const {data,error}=await client.auth.getUser();if(error||data.user?.id!==userId||!own())throw Error('session changed');const result=await client.auth.resend(kind==='email'?{type:'email_change',email:target.trim()}:{type:'phone_change',phone:target.trim()});value=result.error?'unavailable':'requested';}
   else if(action==='confirm')value=await confirmOwnContactChange(client,userId,kind,target,kind==='email'&&address==='old'?original.current:target,code,own);
   else value=await checkOwnContactChange(client,userId,kind,target,own);
   if(!own())return;
   if(value==='confirmed'){reset();setResult(value);return}
   if(value==='requested'||value==='awaiting-confirmation')setRequested(true);
   setResult(value);
  }catch{if(own())setResult('unavailable')}finally{setCode('');setBusy(false);lock.current=false}
 };
 const valid=kind==='email'?validEmail(target):validAccountPhone(target);
 return <View className="gap-3">
 <View className="gap-1"><View className="flex-row-reverse items-center gap-2"><Icon name="mail" color={colors.link} size={20}/><AppText className="flex-1 text-right font-bold" style={{color:colors.text}}>البريد الإلكتروني</AppText>{user?.email&&<StatusBadge label={user.email_confirmed_at?'مؤكد':'غير مؤكد'} tone={user.email_confirmed_at?'success':'warning'}/>}</View><AppText className="text-right text-sm" style={{color:colors.muted,writingDirection:'ltr'}}>{user?.email??'لم يضف بعد'}</AppText></View>
 {emailEnabled?<Button label="تغيير البريد الإلكتروني" icon="pencil" size="compact" variant="outline" disabled={busy||!!kind} onPress={()=>start('email')}/>:<Notice>تغيير البريد غير متاح حالياً. يمكنك التواصل مع الدعم.</Notice>}
 <View className="gap-1 border-t pt-3" style={{borderColor:colors.border}}><View className="flex-row-reverse items-center gap-2"><Icon name="smartphone" color={colors.link} size={20}/><AppText className="flex-1 text-right font-bold" style={{color:colors.text}}>رقم الهاتف</AppText>{user?.phone&&<StatusBadge label={user.phone_confirmed_at?'مؤكد':'غير مؤكد'} tone={user.phone_confirmed_at?'success':'warning'}/>}</View><AppText className="text-right text-sm" style={{color:colors.muted,writingDirection:'ltr'}}>{user?.phone??'لم يضف بعد'}</AppText></View>
 {phoneEnabled?<Button label={user?.phone?'تغيير رقم الهاتف':'إضافة رقم الهاتف'} icon={user?.phone?'pencil':'plus'} size="compact" variant="outline" disabled={busy||!!kind} onPress={()=>start('phone')}/>:<Notice>إضافة أو تغيير الهاتف غير متاح حالياً.</Notice>}
 <BottomSheet open={!!kind} title={kind==='email'?'تغيير البريد الإلكتروني':'رقم الهاتف'} dismissible={!busy} onClose={()=>{if(!busy)reset()}}>{kind&&<><Field label={kind==='email'?'البريد الجديد':'الهاتف بصيغة دولية، مثال +967…'} value={target} onChangeText={setTarget} autoCapitalize="none" autoCorrect={false} keyboardType={kind==='email'?'email-address':'phone-pad'} maxLength={kind==='email'?254:16} editable={!busy&&!requested}/>
 {!requested?<Button label="طلب رمز التحقق" busy={busy} disabled={!valid||remaining>0} onPress={()=>void run('request')}/>:<>
 {kind==='email'&&!!original.current&&<><Notice>قد تحتاج تأكيد البريد القديم والجديد. اختر البريد الذي استقبل الرمز.</Notice><View className="flex-row-reverse flex-wrap gap-2"><Button label="البريد الجديد" size="compact" variant={address==='new'?'primary':'outline'} disabled={busy} onPress={()=>setAddress('new')}/><Button label="البريد القديم" size="compact" variant={address==='old'?'primary':'outline'} disabled={busy} onPress={()=>setAddress('old')}/></View></>}
 <Field label="رمز التحقق" hint="أدخل الرمز الأحدث؛ إذا انتهت صلاحيته اطلب رمزاً جديداً." value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} editable={!busy}/>
 <Button label="تأكيد الرمز" icon="check" busy={busy} disabled={!validCode(code)} onPress={()=>void run('confirm')}/><Button label={remaining>0?'إعادة إرسال الرمز ('+remaining+' ث)':'إعادة إرسال الرمز'} variant="ghost" disabled={busy||remaining>0} onPress={()=>void run('resend')}/>{result&&<Notice tone={result==='confirmed'?'success':'warning'}>{messages[result]}</Notice>}<Button label="تحقق من حالة التغيير" variant="secondary" disabled={busy} onPress={()=>void run('check')}/></>}
 <Button label="إغلاق" variant="ghost" disabled={busy} onPress={reset}/><Notice>إغلاق الواجهة لا يلغي طلب التغيير الذي أرسله خادم التحقق. يمكنك مراجعة الحالة لاحقاً.</Notice></>}</BottomSheet>
 {!!result&&<Notice tone={result==='confirmed'?'success':'warning'}>{messages[result]}</Notice>}
 </View>
}
