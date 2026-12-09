import {useState,useRef} from 'react';
import {View} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {ownAccountDeletion} from '@overback/api';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Button,Notice} from './ui';
import {ProfileAvatar} from './profile-avatar';
import {useAuthStore} from '../state/app-state';
export function AccountDeletion({client,userId}:{client:SupabaseClient;userId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),[confirm,setConfirm]=useState(false);
 const lock=useRef(false);
 const key=['account-deletion',userId] as const;
 const guard=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const q=useQuery({queryKey:key,queryFn:async({signal})=>{guard();const data=await ownAccountDeletion(client,userId,'state',undefined,signal);guard();return data},staleTime:0,gcTime:0});
 const mutation=useMutation({mutationFn:({action,id}:{action:'request'|'cancel';id?:string})=>{guard();return ownAccountDeletion(client,userId,action,id)},onSuccess:data=>{if(useAuthStore.getState().session?.user.id!==userId)return;qc.setQueryData(key,data);setConfirm(false);},onSettled:async()=>{if(useAuthStore.getState().session?.user.id===userId)await qc.invalidateQueries({queryKey:key,exact:true});lock.current=false},gcTime:0});
 function submit(action:'request'|'cancel',id?:string){if(lock.current||mutation.isPending||q.isFetching||q.isError||useAuthStore.getState().session?.user.id!==userId)return;lock.current=true;mutation.mutate({action,id})}
 const state=q.data?.state;
 return <View className="gap-2.5 border-t pt-4" style={{borderColor:colors.border}}>
 <AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>حذف الحساب والبيانات</AppText>
 {q.isPending?<Notice>جارٍ تحميل حالة الطلب…</Notice>:q.isError?<><Notice>تعذر تحميل حالة الطلب.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void q.refetch()}/></>:state==='staff'?<Notice>حسابات الموظفين تُدار عبر الإدارة. تواصل معها لمعالجة بيانات الحساب.</Notice>:state==='requested'||state==='reviewing'?<><Notice>{state==='requested'?'تم تسجيل طلب حذف حسابك.':'طلبك قيد مراجعة الإدارة.'} لم يُحذف الحساب بعد. تبقى الطلبات والسجلات اللازمة لمعالجة الالتزامات محفوظة.</Notice><Button label="تحديث الحالة" variant="secondary" onPress={()=>void q.refetch()} busy={q.isFetching}/><Button label="إلغاء طلب الحذف" variant="secondary" busy={mutation.isPending} disabled={!q.data?.id||q.isFetching} onPress={()=>submit('cancel',q.data?.id??undefined)}/></>:<><Notice>{state==='cancelled'?'تم إلغاء طلب الحذف السابق. ':''}يمكنك إرسال طلب لمراجعة حذف حسابك وبياناتك. لا يحذف هذا الإجراء السجلات التجارية أو الحساب فوراً.</Notice>{confirm?<><Notice>هل تؤكد إرسال طلب حذف حسابك؟ يمكنك إلغاء الطلب قبل إتمام المعالجة.</Notice><Button label="تأكيد إرسال الطلب" busy={mutation.isPending} disabled={q.isFetching} onPress={()=>submit('request')}/><Button label="تراجع" variant="secondary" disabled={mutation.isPending} onPress={()=>setConfirm(false)}/></>:<Button label="طلب حذف الحساب" variant="secondary" onPress={()=>setConfirm(true)}/>}</>}
 {(state==='requested'||state==='reviewing')&&process.env.EXPO_PUBLIC_OVERBACK_AVATARS_ENABLED==='true'&&<View className="gap-2 border-t pt-3" style={{borderColor:colors.border}}><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>الصورة الشخصية</AppText><Notice>يمكنك حذف صورتك الآن بشكل مستقل عن طلب حذف الحساب. لا يعيد إلغاء الطلب الصورة المحذوفة.</Notice><ProfileAvatar key={userId} client={client} userId={userId} editable deleteOnly/></View>}
 {mutation.isError&&<Notice>تعذر تنفيذ الطلب. تحقق من الاتصال وحاول مجدداً.</Notice>}
 </View>;
}
