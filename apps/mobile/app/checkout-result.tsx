import {useRouter,useLocalSearchParams} from 'expo-router';
import {View} from 'react-native';
import Animated from 'react-native-reanimated';
import {enterPanel} from '../src/components/motion';
import {Icon} from '../src/components/icons';
import {useQuery} from '@tanstack/react-query';
import {loadOrders,orderKeys,orderStatusLabels} from '@overback/api';
import {useAuthStore} from '../src/state/app-state';
import {getAuthClient} from '../src/lib/auth-client';
import {shopId} from '../src/lib/shop-routes';
import {formatCatalogPrice} from '../src/lib/catalog';
import {useTheme} from '../src/theme/theme-provider';
import {AppText} from '../src/theme/typography';
import {StoreLayout,AppBar,Surface} from '../src/components/store-layout';
import {TransferDetails} from '../src/components/transfer-details';
import {StatusBadge} from '../src/components/design-primitives';
import {AmountRow} from '../src/components/commerce-primitives';
import {Button,Notice} from '../src/components/ui';
export default function CheckoutResult(){
 const router=useRouter(),params=useLocalSearchParams(),id=shopId(params.order),user=useAuthStore(s=>s.session?.user.id),{colors}=useTheme();
 const q=useQuery({queryKey:[...orderKeys.own(user??''),0,id],enabled:!!user&&!!id,queryFn:({signal})=>loadOrders(getAuthClient(),{userId:user!,orderId:id!,page:0},signal),staleTime:0,gcTime:0});
 const order=q.data?.rows.find(o=>o.id===id&&o.customer_id===user);
 const header=<AppBar title={order?.payment_method==='manual_transfer'?'إتمام الدفع':'تم تسجيل الطلب'} back={{label:'العودة للسلة',onPress:()=>router.replace('/cart')}}/>;
 return <StoreLayout header={header}>{!id?<Notice>رابط الطلب غير صالح.</Notice>:!user||q.isPending?<Notice>جارٍ التحقق من الطلب…</Notice>:q.isError?<Button label="إعادة تحميل الطلب" onPress={()=>void q.refetch()}/>:!order?<Notice>لم نجد هذا الطلب في حسابك.</Notice>:<><Animated.View entering={enterPanel} style={{alignItems:'center',padding:20,borderRadius:20,gap:10,backgroundColor:colors.surface}}><View className="w-16 h-16 rounded-full items-center justify-center" style={{backgroundColor:order.payment_method==='manual_transfer'?colors.infoSurface:colors.successSurface}}><Icon name={order.payment_method==='manual_transfer'?'wallet':'check'} size={32} color={order.payment_method==='manual_transfer'?colors.info:colors.success}/></View><AppText accessibilityRole="header" style={{fontSize:22,fontWeight:'700',color:colors.text,textAlign:'center'}}>{order.payment_method==='manual_transfer'?'تم تسجيل الطلب — متابعة الدفع':'تم تسجيل طلبك!'}</AppText><AppText className="text-center text-sm" style={{color:colors.muted}}>شكراً لتسوقك من Overback</AppText><AppText selectable style={{fontSize:13,color:colors.muted,textAlign:'center'}}>طلب {order.id.slice(0,8)}</AppText><StatusBadge label={orderStatusLabels[order.status]} tone={order.status==='cancelled'?'danger':order.status==='delivered'?'success':'info'}/></Animated.View><Surface><AmountRow label="المنتجات" value={formatCatalogPrice(order.quote.products_display,order.currency_code)}/><AmountRow label="التوصيل" value={formatCatalogPrice(order.quote.delivery_display,order.currency_code)}/><AmountRow label="الإجمالي" value={formatCatalogPrice(order.quote.total_display,order.currency_code)} total/></Surface>{order.payment_method==='manual_transfer'?<TransferDetails key={user+':'+order.id} userId={user!} orderId={order.id}/>:<AppText className="text-center text-sm" style={{color:colors.muted}}>ستدفع قيمة طلبك عند الاستلام.</AppText>}<Button label="تتبع طلبي" icon="package" variant={order.payment_method==='manual_transfer'?'outline':'primary'} onPress={()=>router.replace({pathname:'/my-shop',params:{section:'orders',target:order.id}})}/><Button label="متابعة التسوق" variant="ghost" onPress={()=>router.replace('/')}/></>}</StoreLayout>;
}
