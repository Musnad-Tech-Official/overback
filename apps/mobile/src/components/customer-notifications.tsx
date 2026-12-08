
import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {Icon} from './icons';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadNotificationInbox,markNotificationRead,orderStatusLabels} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Surface} from './store-layout';
import {Button,Notice} from './ui';
export function CustomerNotifications({userId,onOrders,onSupport}:{userId:string;onOrders:(id:string)=>void;onSupport:(id:string)=>void}){
 const {colors}=useTheme(),qc=useQueryClient(),[page,setPage]=useState(0);
 const enabled=process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true';
 const prefix=['notifications',userId],assertUser=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const q=useQuery({queryKey:[...prefix,page],enabled,queryFn:async()=>{assertUser();return loadNotificationInbox(getAuthClient(),page)},staleTime:0,gcTime:0});
 const read=useMutation({mutationFn:async(key:string|string[])=>{assertUser();for(const id of Array.isArray(key)?key:[key]){assertUser();await markNotificationRead(getAuthClient(),id)}},onSuccess:()=>qc.invalidateQueries({queryKey:prefix}),gcTime:0});
 if(!enabled)return <Notice>مركز الإشعارات غير متاح حالياً.</Notice>;
 return <Surface><View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center'}}><AppText style={{color:colors.muted,fontSize:13}}>آخر التحديثات</AppText>{!!q.data?.rows.some(n=>!n.is_read)&&<Button label="قراءة الصفحة" size="compact" variant="ghost" disabled={read.isPending} onPress={()=>read.mutate(q.data!.rows.filter(n=>!n.is_read).map(n=>n.event_key))}/>}<Button label="تحديث" variant="ghost" busy={q.isRefetching} onPress={()=>void q.refetch()}/></View>
 {q.isPending?<Notice>جارٍ تحميل الإشعارات…</Notice>:q.isError?<><Notice>تعذر تحميل الإشعارات.</Notice><Button label="إعادة المحاولة" onPress={()=>void q.refetch()}/></>:<>{!q.data.rows.length&&<Notice>لا توجد إشعارات في هذه الصفحة.</Notice>}{q.data.rows.map(n=><View key={n.event_key} style={{flexDirection:'row-reverse',alignItems:'center',gap:6,borderBottomWidth:1,borderColor:colors.border,paddingVertical:8}}><Pressable accessibilityRole="button" accessibilityLabel={(n.kind==='support'?'فتح رد الدعم':'فتح الطلب '+n.target_id.slice(0,8))+(n.is_read?'':'، جديد')} onPress={()=>{if(!n.is_read&&!read.isPending)read.mutate(n.event_key);n.kind==='support'?onSupport(n.target_id):onOrders(n.target_id)}} style={{flex:1,minHeight:48,flexDirection:'row-reverse',alignItems:'center',gap:10}}><View style={{width:36,height:36,borderRadius:10,backgroundColor:colors.background,alignItems:'center',justifyContent:'center'}}><Icon name={n.kind==='support'?'support':'package'} color={colors.link} size={20}/></View><View style={{flex:1,gap:3}}><AppText style={{color:colors.text,fontWeight:n.is_read?'400':'700',fontSize:14,textAlign:'right'}}>{n.kind==='support'?'رد جديد من خدمة العملاء':'طلب '+n.target_id.slice(0,8)+' — '+(orderStatusLabels[n.status as keyof typeof orderStatusLabels]??'تحديث الحالة')}</AppText><AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>{new Date(n.created_at).toLocaleString('ar-YE')} · {n.is_read?'مقروء':'جديد'}</AppText></View><Icon name="chevron" size={16} color={colors.muted}/></Pressable>{!n.is_read&&<Pressable accessibilityRole="button" accessibilityLabel="تحديد كمقروء" disabled={read.isPending} onPress={()=>read.mutate(n.event_key)} style={{width:44,height:44,justifyContent:'center',alignItems:'center'}}><Icon name="check" color={colors.link} size={20}/></Pressable>}</View>)}{read.isError&&<Notice>تعذر حفظ حالة القراءة، حاول مجدداً.</Notice>}<View style={{flexDirection:'row-reverse',justifyContent:'space-between'}}>{page>0&&<Button label="السابق" variant="ghost" onPress={()=>setPage(p=>p-1)}/>} {q.data.more&&<Button label="التالي" variant="ghost" onPress={()=>setPage(p=>p+1)}/>}</View></>}
 </Surface>;
}
