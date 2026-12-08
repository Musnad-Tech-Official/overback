import {View} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {orderStatusLabels} from '@overback/api';
const stages=[['pending_confirmation','استلام الطلب'],['confirmed','التأكيد'],['preparing','التجهيز'],['ready_for_dispatch','جاهز للتوصيل'],['out_for_delivery','في الطريق'],['delivered','تم التسليم']] as const;
export function OrderTimeline({status}:{status:keyof typeof orderStatusLabels}){
 const {colors}=useTheme(),index=stages.findIndex(s=>s[0]===status);
 return <View className="gap-3 rounded-xl p-3" style={{backgroundColor:colors.background}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>حالة الطلب</AppText>
 {index<0?<AppText style={{color:colors.danger,textAlign:'right'}}>{orderStatusLabels[status]}</AppText>:stages.map(([key,label],i)=><View key={key} className="flex-row-reverse items-center gap-3"><View className="h-8 w-8 items-center justify-center rounded-full" style={{backgroundColor:i<=index?colors.successSurface:colors.surface,borderWidth:1,borderColor:i<=index?colors.success:colors.border}}>{i<index?<Icon name="check" color={colors.success} size={16}/>:<AppText style={{color:i===index?colors.success:colors.muted,fontWeight:'700'}}>{i+1}</AppText>}</View><AppText style={{color:i<=index?colors.text:colors.muted,fontWeight:i===index?'700':'400',textAlign:'right'}}>{label}{i===index?' — الحالية':''}</AppText></View>)}
 <AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>يعرض التسلسل الحالة الحالية، وليس أوقات انتقال مؤكدة.</AppText></View>;
}
