import {useRef,useState} from 'react';
import {Platform,Share,View} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {ownReferral} from '@overback/api';
import {referralCodeSchema} from '@overback/validation';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Button,Field,Notice} from './ui';
import {SectionHeading} from './store-layout';

export function CustomerReferrals({client,userId}:{client:SupabaseClient;userId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),lock=useRef(false);
 const [draft,setDraft]=useState(''),[confirm,setConfirm]=useState(false),[shareError,setShareError]=useState(false);
 const key=['customer-referral',userId] as const;
 const own=()=>useAuthStore.getState().session?.user.id===userId;
 function guard(){if(!own())throw Error('session changed')}
 const q=useQuery({queryKey:key,queryFn:async({signal})=>{guard();const result=await ownReferral(client,userId,'state',undefined,signal);guard();return result},gcTime:0,staleTime:0});
 const action=useMutation({mutationFn:async(input:{action:'create'|'claim';code?:string})=>{guard();const result=await ownReferral(client,userId,input.action,input.code);guard();return result},gcTime:0,onSuccess:result=>{if(!own())return;qc.setQueryData(key,result);setDraft('');setConfirm(false)},onSettled:()=>{lock.current=false;if(own())void qc.invalidateQueries({queryKey:key,exact:true})}});
 function submit(next:'create'|'claim'){
  if(lock.current||action.isPending||!own())return;
  const parsed=referralCodeSchema.safeParse(draft);
  if(next==='claim'&&(!confirm||!parsed.success||!q.data?.can_claim))return;
  lock.current=true;action.mutate({action:next,code:next==='claim'&&parsed.success?parsed.data:undefined});
 }
 const data=q.data,valid=referralCodeSchema.safeParse(draft).success;
 return <View className="gap-3">
  <SectionHeading title="دعوة الأصدقاء"/>
  <Notice>شارك رمز دعوتك مع أصدقائك. هذه الإحالات للتتبع فقط، ولا تمنح رصيداً أو خصماً تلقائياً.</Notice>
  {q.isPending?<Notice>جارٍ تحميل الإحالات…</Notice>:q.isError?<><Notice tone="danger">تعذر تحميل الإحالات.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></>:data&&<>
   <View className="flex-row-reverse flex-wrap gap-3">
    <View className="flex-1 min-w-24 rounded-xl p-3" style={{backgroundColor:colors.background}}><AppText style={{color:colors.muted,textAlign:'right'}}>الدعوات المسجلة</AppText><AppText style={{color:colors.text,fontSize:24,fontWeight:'700',textAlign:'right'}}>{data.invited_count}</AppText></View>
    <View className="flex-1 min-w-24 rounded-xl p-3" style={{backgroundColor:colors.background}}><AppText style={{color:colors.muted,textAlign:'right'}}>أصدقاء استلموا طلباً</AppText><AppText style={{color:colors.text,fontSize:24,fontWeight:'700',textAlign:'right'}}>{data.delivered_count}</AppText></View>
   </View>
   {data.code?<><Field label="رمز دعوتك" value={data.code} editable={false} direction="ltr" autoCorrect={false}/>
    <AppText selectable style={{color:colors.text,writingDirection:'ltr',textAlign:'center',fontSize:12}}>{data.code}</AppText>
    {Platform.OS!=='web'&&<Button label="مشاركة رمز الدعوة" variant="outline" onPress={()=>{setShareError(false);void Share.share({message:'رمز دعوتي في أوفر باك: '+data.code}).catch(()=>setShareError(true))}}/>}
    {shareError&&<Notice>تعذر فتح المشاركة. يمكنك تحديد الرمز ونسخه.</Notice>}
   </>:<Button label="إنشاء رمز دعوة" busy={action.isPending} onPress={()=>submit('create')}/>}
   {data.referred?<Notice tone="success">تم تسجيل رمز الدعوة لحسابك.</Notice>:data.can_claim?<><Field label="رمز دعوة صديق" direction="ltr" value={draft} maxLength={32} autoCapitalize="characters" autoCorrect={false} editable={!action.isPending&&!confirm} onChangeText={v=>{action.reset();setDraft(v.toUpperCase())}}/>
    {confirm?<><Notice tone="warning">سيتم ربط الدعوة بحسابك مرة واحدة، ولا يمكن تغييرها لاحقاً.</Notice><Button label="تأكيد تسجيل الدعوة" busy={action.isPending} disabled={!valid} onPress={()=>submit('claim')}/><Button label="تراجع" variant="outline" disabled={action.isPending} onPress={()=>setConfirm(false)}/></>:<Button label="تسجيل رمز الدعوة" variant="outline" disabled={!valid||action.isPending} onPress={()=>setConfirm(true)}/>}</>:<Notice>يمكن إدخال رمز دعوة قبل أول طلب فقط.</Notice>}
   {action.isError&&<Notice tone="danger">تعذر تسجيل العملية. تحقق من الرمز وحالة حسابك ثم أعد المحاولة.</Notice>}
  </>}
 </View>;
}
