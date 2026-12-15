import {View} from 'react-native';
import {theme} from '@overback/theme';
import {useQuery} from '@tanstack/react-query';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon,type IconName} from './icons';
import {orderStatusLabels} from '@overback/api';
import {codOrderStatusSchema,idSchema} from '@overback/validation';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
const stages=[['pending_confirmation','استلام الطلب','receipt'],['confirmed','التأكيد','check'],['preparing','التجهيز','package'],['ready_for_dispatch','جاهز للتوصيل','bag'],['out_for_delivery','في الطريق','truck'],['delivered','تم التسليم','home']] as const;
const historyEnabled=process.env.EXPO_PUBLIC_OVERBACK_ORDER_TIMELINE_ENABLED==='true';
type Event={status:keyof typeof orderStatusLabels;created_at:string};
export function OrderTimeline({status,orderId,userId}:{status:keyof typeof orderStatusLabels;orderId?:string;userId?:string}){
 const {colors}=useTheme(),index=stages.findIndex(s=>s[0]===status);
 const events=useQuery({queryKey:['order-timeline',userId,orderId,status],enabled:historyEnabled&&!!userId&&!!orderId,queryFn:async({signal})=>{
  if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');
  const {data,error}=await getAuthClient().rpc('overback_customer_order_timeline',{p_order:idSchema.parse(orderId)}).abortSignal(signal);
  if(useAuthStore.getState().session?.user.id!==userId||error||!Array.isArray(data)||data.length>100)throw Error('timeline unavailable');
  return data.map(row=>{const status=codOrderStatusSchema.parse(row.status),created_at=String(row.created_at);if(!Number.isFinite(Date.parse(created_at)))throw Error('invalid event time');return {status,created_at} as Event});
 },staleTime:0,gcTime:0,refetchInterval:15000,refetchIntervalInBackground:false});
 const courier=useQuery({queryKey:['order-courier',userId,orderId,status],enabled:process.env.EXPO_PUBLIC_OVERBACK_DELIVERY_CONTACT_ENABLED==='true'&&status==='out_for_delivery'&&!!userId&&!!orderId,queryFn:async({signal})=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');const {data,error}=await getAuthClient().rpc('overback_customer_delivery_contact',{p_order:idSchema.parse(orderId)}).abortSignal(signal);if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');if(error)throw error;if(data===null)return null;if(data.assigned!==true||data.display_name!==null&&typeof data.display_name!=='string')throw Error('invalid courier');return {name:typeof data.display_name==='string'?data.display_name.slice(0,100):null}},staleTime:0,gcTime:0,refetchInterval:15000,refetchIntervalInBackground:false});
 const date=(key:keyof typeof orderStatusLabels)=>{const e=events.data?.filter(r=>r.status===key).at(-1);return e?new Date(e.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}):null};
 const step=(key:keyof typeof orderStatusLabels,label:string,icon:IconName,i:number)=>{const current=key===status,done=index>=0&&i<index,when=date(key);return <View key={key} className="flex-row-reverse gap-2"><View className="items-center w-7"><View className="size-7 rounded-full items-center justify-center" style={{backgroundColor:index<0?colors.surface:done?theme.brand.accent:current?theme.brand.primary:colors.background,borderWidth:1,borderColor:index<0?colors.border:done?theme.brand.accent:current?theme.brand.primary:colors.border}}><Icon name={done?'check':icon} color={index<0?colors.muted:done?theme.brand.ink:current?theme.brand.onPrimary:colors.muted} size={15}/></View>{i<stages.length-1&&index>=0&&<View className="w-0.5 flex-1 min-h-2" style={{backgroundColor:done?theme.brand.accent:colors.border}}/>}</View><View className="flex-1 min-w-0 pb-2 gap-0.5"><AppText style={{color:current||done?colors.text:colors.muted,fontWeight:current?'700':'400',textAlign:'right'}}>{label}{current?' — الحالية':''}</AppText>{when&&<AppText className="text-right text-xs" style={{color:colors.muted}}>{when}</AppText>}</View></View>};
 return <View className="gap-0.5 py-1">{index<0?step(status,orderStatusLabels[status],'alert',stages.length):stages.map(([key,label,icon],i)=>step(key,label,icon,i))}
 {status==='out_for_delivery'&&courier.data&&<View className="rounded-lg p-2 gap-1" style={{backgroundColor:colors.surface}}><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>مندوب التوصيل</AppText><AppText className="text-right text-sm" style={{color:colors.muted}}>{courier.data.name??'تم تعيين مندوب لطلبك'}</AppText></View>}
 {historyEnabled&&events.isError&&<AppText className="text-right text-xs" style={{color:colors.muted}}>تعذر تحميل سجل المراحل. الحالة الحالية معروضة أعلاه.</AppText>}{(!historyEnabled||!events.data?.length)&&!events.isError&&<AppText className="text-right text-xs" style={{color:colors.muted}}>يعرض التسلسل حالة الطلب الحالية. لا تتوفر أوقات انتقال مؤكدة.</AppText>}</View>;
}
