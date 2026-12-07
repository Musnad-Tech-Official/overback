
import {useState} from 'react';
import {View} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadNotificationInbox,markNotificationRead,orderStatusLabels} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice} from './ui';
export function CustomerNotifications({userId,onOrders,onSupport}:{userId:string;onOrders:(id:string)=>void;onSupport:(id:string)=>void}){
 const {colors}=useTheme(),qc=useQueryClient(),[page,setPage]=useState(0);
 const enabled=process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true';
 const prefix=['notifications',userId],assertUser=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const q=useQuery({queryKey:[...prefix,page],enabled,queryFn:async()=>{assertUser();return loadNotificationInbox(getAuthClient(),page)},staleTime:0,gcTime:0});
 const read=useMutation({mutationFn:async(key:string)=>{assertUser();return markNotificationRead(getAuthClient(),key)},onSuccess:()=>qc.invalidateQueries({queryKey:prefix}),gcTime:0});
 if(!enabled)return <Notice>مركز الإشعارات غير متاح حالياً.</Notice>;
 return <Surface><SectionHeading title="الإشعارات" action={{label:'تحديث',onPress:()=>void q.refetch()}}/><Notice>آخر تحديثات طلباتك وردود الدعم خلال 90 يوماً.</Notice>
 {q.isPending?<Notice>جارٍ تحميل الإشعارات…</Notice>:q.isError?<><Notice>تعذر تحميل الإشعارات.</Notice><Button label="إعادة المحاولة" onPress={()=>void q.refetch()}/></>:<>{!q.data.rows.length&&<Notice>لا توجد إشعارات في هذه الصفحة.</Notice>}{q.data.rows.map(n=><View key={n.event_key} style={{borderWidth:1,borderColor:n.is_read?colors.border:colors.link,borderRadius:14,padding:12,gap:8}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{n.kind==='support'?'رد جديد من خدمة العملاء':'طلب '+n.target_id.slice(0,8)+' — '+(orderStatusLabels[n.status as keyof typeof orderStatusLabels]??'تحديث الحالة')}</AppText><AppText style={{color:colors.muted,textAlign:'right'}}>{new Date(n.created_at).toLocaleString('ar-YE')} · {n.is_read?'مقروء':'جديد'}</AppText>{!n.is_read&&<Button label="تحديد كمقروء" variant="secondary" busy={read.isPending&&read.variables===n.event_key} disabled={read.isPending} onPress={()=>read.mutate(n.event_key)}/>}<Button label={n.kind==='support'?'فتح الدعم':'فتح طلباتي'} variant="secondary" onPress={()=>n.kind==='support'?onSupport(n.target_id):onOrders(n.target_id)}/></View>)}{read.isError&&<Notice>تعذر حفظ حالة القراءة، حاول مجدداً.</Notice>}{page>0&&<Button label="السابق" variant="secondary" onPress={()=>setPage(p=>p-1)}/>} {q.data.more&&<Button label="التالي" variant="secondary" onPress={()=>setPage(p=>p+1)}/>}</>}
 </Surface>;
}
