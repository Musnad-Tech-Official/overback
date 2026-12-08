import {View} from 'react-native';
import {useRouter,useLocalSearchParams} from 'expo-router';
import {useQuery} from '@tanstack/react-query';
import {loadOrders,orderKeys,orderStatusLabels} from '@overback/api';
import {useAuthStore} from '../src/state/app-state';
import {getAuthClient} from '../src/lib/auth-client';
import {shopId} from '../src/lib/shop-routes';
import {formatCatalogPrice} from '../src/lib/catalog';
import {useTheme} from '../src/theme/theme-provider';
import {AppText} from '../src/theme/typography';
import {StoreLayout,IconAction,Surface} from '../src/components/store-layout';
import {TransferDetails} from '../src/components/transfer-details';
import {StatusBadge} from '../src/components/design-primitives';
import {AmountRow} from '../src/components/commerce-primitives';
import {Button,Notice} from '../src/components/ui';
export default function CheckoutResult(){
 const router=useRouter(),params=useLocalSearchParams(),id=shopId(params.order),user=useAuthStore(s=>s.session?.user.id),{colors}=useTheme();
 const q=useQuery({queryKey:[...orderKeys.own(user??''),0,id],enabled:!!user&&!!id,queryFn:({signal})=>loadOrders(getAuthClient(),{userId:user!,orderId:id!,page:0},signal),staleTime:0,gcTime:0});
 const order=q.data?.rows.find(o=>o.id===id&&o.customer_id===user);
 const header=<View style={{flexDirection:'row-reverse',alignItems:'center',gap:8,paddingHorizontal:12,paddingVertical:4,backgroundColor:colors.surface,borderBottomWidth:1,borderColor:colors.border}}><IconAction icon="arrow-right" label="العودة للسلة" onPress={()=>router.replace('/cart')}/><AppText accessibilityRole="header" style={{color:colors.text,fontSize:18,fontWeight:'700'}}>{order?.payment_method==='manual_transfer'?'إتمام الدفع':'تفاصيل الطلب'}</AppText></View>;
 return <StoreLayout header={header}>{!id?<Notice>رابط الطلب غير صالح.</Notice>:!user||q.isPending?<Notice>جارٍ التحقق من الطلب…</Notice>:q.isError?<Button label="إعادة تحميل الطلب" onPress={()=>void q.refetch()}/>:!order?<Notice>لم نجد هذا الطلب في حسابك.</Notice>:<><Surface><AppText style={{color:colors.text,fontWeight:'700',fontSize:17,textAlign:'right'}}>طلب {order.id.slice(0,8)}</AppText><StatusBadge label={orderStatusLabels[order.status]} tone={order.status==='cancelled'?'danger':order.status==='delivered'?'success':'info'}/><AmountRow label="الإجمالي" value={formatCatalogPrice(order.quote.total_display,order.currency_code)} total/></Surface>{order.payment_method==='manual_transfer'?<TransferDetails key={user+':'+order.id} userId={user!} orderId={order.id}/>:<Notice>تم تسجيل طلبك. تابع حالته من تفاصيل الطلب.</Notice>}<Button label="متابعة الطلب" variant="secondary" onPress={()=>router.replace({pathname:'/my-shop',params:{section:'orders',target:order.id}})}/><Button label="متابعة التسوق" variant="ghost" onPress={()=>router.replace('/')}/></>}</StoreLayout>;
}
