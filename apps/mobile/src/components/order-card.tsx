import {View,Pressable} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {ProductImage} from './commerce-primitives';
import {OrderStatusBadge,orderDate,type OrderStatus} from './order-status';
import {Price} from './price';
import {Icon} from './icons';
import {Button} from './ui';
type Line={variant_id:string;product_name:string;variant_name:string;quantity:number;historical_image_path?:string|null};
export function orderLineImage(line:Line,images?:{id:string;image:string|null}[]){const origin=process.env.EXPO_PUBLIC_SUPABASE_URL;if(line.historical_image_path&&origin)return {uri:origin.replace(/\/$/,'')+'/storage/v1/object/public/catalog-media/'+line.historical_image_path,historical:true};return {uri:images?.find(p=>p.id===line.variant_id)?.image??null,historical:false}}
export function OrderCard({reference,status,createdAt,paymentMethod,lines,total,images,onOpen,onRepeat,repeatBusy=false}:{reference:string;status:OrderStatus;createdAt:string;paymentMethod:string;lines:Line[];total:string;images?:{id:string;image:string|null}[];onOpen:()=>void;onRepeat?:()=>void;repeatBusy?:boolean}){
 const {colors}=useTheme(),closed=['delivered','cancelled','returned_to_warehouse'].includes(status);
 return <View testID="customer-order-card" className="rounded-xl border p-3 gap-1" style={{backgroundColor:colors.surface,borderColor:colors.border}}><Pressable accessibilityRole="button" accessibilityLabel={'عرض تفاصيل طلب '+reference} onPress={onOpen} className="gap-2">
 <View className="flex-row-reverse items-start justify-between gap-2"><View className="flex-1 min-w-0 gap-0.5"><AppText className="text-right text-sm font-bold" style={{color:colors.text}}>طلب {reference}</AppText><AppText className="text-right text-xs" style={{color:colors.muted}}>{orderDate(createdAt)}</AppText></View><OrderStatusBadge status={status}/></View>
 <View className="flex-row-reverse items-center gap-2">{lines.slice(0,2).map(l=>{const image=orderLineImage(l,images).uri;return <View key={l.variant_id} className="size-12 rounded-lg overflow-hidden" style={{backgroundColor:colors.background}}><ProductImage source={image?{uri:image}:undefined}/></View>})}<View className="flex-1 min-w-0 gap-0.5">{lines.slice(0,2).map(l=><AppText key={l.variant_id} numberOfLines={1} className="text-right text-sm" style={{color:colors.text}}>{l.product_name+' × '+l.quantity}</AppText>)}{lines.length>2&&<AppText className="text-right text-xs" style={{color:colors.muted}}>و {lines.length-2} خيارات أخرى</AppText>}</View></View>
 <View className="flex-row-reverse flex-wrap items-center justify-between gap-2"><View className="flex-row-reverse items-center gap-1"><Icon name="wallet" size={15} color={colors.muted}/><AppText className="text-right text-xs" style={{color:colors.muted}}>{paymentMethod==='manual_transfer'?'تحويل بنكي أو محفظة':'الدفع عند الاستلام'}</AppText></View><Price label={total} size={16}/></View>
 <View className="flex-row-reverse items-center justify-between gap-1 border-t pt-2" style={{borderColor:colors.border}}><AppText className="text-right text-xs font-bold" style={{color:colors.link}}>{closed?'عرض التفاصيل':status==='pending_confirmation'&&paymentMethod==='manual_transfer'?'متابعة حالة التحويل والإيصال':'تتبع الطلب'}</AppText><Icon name="chevron" size={16} color={colors.link}/></View>
 </Pressable>{closed&&onRepeat&&<View className="flex-row-reverse"><Button icon="cart" size="small" label="إعادة الشراء" variant="outline" disabled={repeatBusy} onPress={onRepeat}/></View>}</View>;
}
