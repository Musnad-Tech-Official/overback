import {copyTransferText,transferClipboardAvailable} from '../lib/transfer-clipboard';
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
import {Icon} from './icons';

const shortCodes=process.env.EXPO_PUBLIC_OVERBACK_SHORT_REFERRALS_ENABLED==='true';
export function CustomerReferrals({client,userId}:{client:SupabaseClient;userId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),lock=useRef(false);
 const [draft,setDraft]=useState(''),[confirm,setConfirm]=useState(false),[shareError,setShareError]=useState(false),[copyMessage,setCopyMessage]=useState('');
 const key=['customer-referral',userId] as const;
 const own=()=>useAuthStore.getState().session?.user.id===userId;
 function guard(){if(!own())throw Error('session changed')}
 const q=useQuery({queryKey:key,queryFn:async({signal})=>{guard();const result=await ownReferral(client,userId,'state',undefined,signal,shortCodes);guard();return result},gcTime:0,staleTime:0});
 const action=useMutation({mutationFn:async(input:{action:'create'|'claim';code?:string})=>{guard();const result=await ownReferral(client,userId,input.action,input.code,undefined,shortCodes);guard();return result},gcTime:0,onSuccess:result=>{if(!own())return;qc.setQueryData(key,result);setDraft('');setConfirm(false)},onSettled:()=>{lock.current=false;if(own())void qc.invalidateQueries({queryKey:key,exact:true})}});
 function submit(next:'create'|'claim'){
  if(lock.current||action.isPending||!own()||!q.isSuccess||q.isFetching||q.fetchStatus==='paused')return;
  const parsed=referralCodeSchema.safeParse(draft);
  if(next==='claim'&&(!confirm||!parsed.success||(!shortCodes&&parsed.data.length!==32)||!q.data?.can_claim))return;
  lock.current=true;action.mutate({action:next,code:next==='claim'&&parsed.success?parsed.data:undefined});
 }
 const errorCode=typeof action.error==='object'&&action.error!==null&&'message' in action.error?action.error.message:null;
 const failure=errorCode==='referral_code_unavailable'?'رمز الدعوة غير متاح. تحقق من الرمز.':errorCode==='referral_already_claimed'?'سبق تسجيل دعوة لهذا الحساب. حدّث الحالة.':errorCode==='referral_first_order_required'?'لا يمكن تسجيل الدعوة بعد أول طلب.':'تعذر تأكيد العملية. حدّث حالة الإحالات قبل إعادة المحاولة.';
 const data=q.data,valid=referralCodeSchema.safeParse(draft).success&&(shortCodes||draft.trim().length===32);
 return <View className="gap-3">
  <View className="rounded-xl p-3 items-center gap-2" style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}><Icon name="gift" size={28} color={colors.link}/><AppText className="text-center text-lg" style={{color:colors.link,fontWeight:'700'}}>التسوق أجمل مع الأصدقاء</AppText><AppText className="text-center text-sm" style={{color:colors.text}}>شارك رمز دعوتك مع أصدقائك. الدعوات للتتبع فقط ولا تمنح مكافآت تلقائية.</AppText></View>
  {q.isPending?<Notice>جارٍ تحميل الإحالات…</Notice>:q.isError?<><Notice tone="danger">تعذر تحميل الإحالات.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></>:data&&<>
   <View className="flex-row-reverse flex-wrap gap-3">
    <View className="flex-1 min-w-24 rounded-xl p-3" style={{backgroundColor:colors.background}}><AppText style={{color:colors.muted,textAlign:'right'}}>الدعوات المسجلة</AppText><AppText style={{color:colors.text,fontSize:24,fontWeight:'700',textAlign:'right'}}>{data.invited_count}</AppText></View>
    <View className="flex-1 min-w-24 rounded-xl p-3" style={{backgroundColor:colors.background}}><AppText style={{color:colors.muted,textAlign:'right'}}>أصدقاء استلموا طلباً</AppText><AppText style={{color:colors.text,fontSize:24,fontWeight:'700',textAlign:'right'}}>{data.delivered_count}</AppText></View>
   </View>
   {data.code?<><View className="rounded-xl p-3 items-center gap-2 border" style={{borderColor:colors.border}}><AppText style={{color:colors.muted}}>رمز دعوتك</AppText><AppText selectable className="w-full min-w-0 text-center" style={{color:colors.link,writingDirection:'ltr',fontWeight:'700',fontSize:data.code.length===8?24:12,flexShrink:1}}>{data.code}</AppText>{transferClipboardAvailable&&<Button label="نسخ رمز الدعوة" icon="copy" size="compact" variant="ghost" onPress={async()=>setCopyMessage(await copyTransferText(data.code!)?'تم النسخ':'تعذر النسخ. حدد الرمز لنسخه.')}/>}{!!copyMessage&&<AppText style={{color:colors.muted}}>{copyMessage}</AppText>}</View>
    {(Platform.OS!=='web'||typeof navigator!=='undefined'&&typeof navigator.share==='function')&&<Button label="مشاركة رمز الدعوة" icon="share" variant="accent" onPress={()=>{setShareError(false);const message='رمز دعوتي في أوفر باك: '+data.code;void (Platform.OS==='web'?navigator.share({text:message}):Share.share({message})).catch(()=>setShareError(true))}}/>}
    {shareError&&<Notice>تعذر فتح المشاركة. يمكنك تحديد الرمز ونسخه.</Notice>}
   </>:<Button label="إنشاء رمز دعوة" icon="plus" busy={action.isPending} disabled={q.isFetching||q.fetchStatus==='paused'} onPress={()=>submit('create')}/>}
   {data.referred?<Notice tone="success">تم تسجيل رمز الدعوة لحسابك.</Notice>:data.can_claim?<><Field label="رمز دعوة صديق" direction="ltr" value={draft} maxLength={32} autoCapitalize="characters" autoCorrect={false} editable={!action.isPending&&!confirm} onChangeText={v=>{action.reset();setDraft(v.toUpperCase())}}/>
    {confirm?<><Notice tone="warning">سيتم ربط الدعوة بحسابك مرة واحدة، ولا يمكن تغييرها لاحقاً.</Notice><Button label="تأكيد تسجيل الدعوة" busy={action.isPending} disabled={!valid||q.isFetching||q.fetchStatus==='paused'} onPress={()=>submit('claim')}/><Button label="تراجع" variant="outline" disabled={action.isPending} onPress={()=>setConfirm(false)}/></>:<Button label="تسجيل رمز الدعوة" variant="outline" disabled={!valid||action.isPending} onPress={()=>setConfirm(true)}/>}</>:<Notice>يمكن إدخال رمز دعوة قبل أول طلب فقط.</Notice>}
   {action.isError&&<><Notice tone="danger">{failure}</Notice><Button label="تحديث حالة الإحالات" variant="outline" busy={q.isFetching} onPress={()=>void q.refetch()}/></>}
  </>}
 </View>;
}
