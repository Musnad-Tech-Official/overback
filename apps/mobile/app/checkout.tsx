import {useEffect} from 'react';
import {View} from 'react-native';
import {useRouter} from 'expo-router';
import {useQuery} from '@tanstack/react-query';
import {loadActiveCheckout,orderKeys} from '@overback/api';
import {useAuthStore} from '../src/state/app-state';
import {hydrateCart,useCartState} from '../src/state/cart-state';
import {hydrateCatalog,useCatalogState} from '../src/state/catalog-state';
import {getAuthClient} from '../src/lib/auth-client';
import {useTheme} from '../src/theme/theme-provider';
import {AppText} from '../src/theme/typography';
import {StoreLayout,IconAction} from '../src/components/store-layout';
import {ActiveCheckout} from '../src/components/active-checkout';
import {CheckoutQuote} from '../src/components/checkout-quote';
import {Button,Notice} from '../src/components/ui';
export default function Checkout(){
 const router=useRouter(),{colors}=useTheme(),user=useAuthStore(s=>s.session?.user.id);
 const {lines,hydrated}=useCartState(),{regionId,currency,hydrated:catalogReady}=useCatalogState();
 useEffect(()=>{void hydrateCart();void hydrateCatalog()},[]);
 const hold=useQuery({queryKey:orderKeys.hold(user??''),enabled:!!user,queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal),staleTime:0,gcTime:0});
 const header=<View style={{flexDirection:'row-reverse',alignItems:'center',gap:8,backgroundColor:colors.surface,paddingHorizontal:12,paddingVertical:4,borderBottomWidth:1,borderColor:colors.border}}><IconAction icon="arrow-right" label="العودة للسلة" onPress={()=>router.replace('/cart')}/><AppText accessibilityRole="header" style={{fontSize:18,fontWeight:'700',color:colors.text}}>إتمام الطلب</AppText></View>;
 if(!user||!hydrated||!catalogReady)return <StoreLayout header={header}><Notice>جارٍ تحميل بيانات الشراء…</Notice></StoreLayout>;
 return <StoreLayout header={header}><ActiveCheckout key={user} userId={user}/>{hold.isSuccess&&!hold.data&&!hold.isFetching&&(regionId&&lines.length?<CheckoutQuote key={user+':'+regionId+':'+currency} regionId={regionId} currency={currency} lines={lines}/>:<><Notice>لا توجد منتجات جاهزة للشراء.</Notice><Button label="العودة للسلة" onPress={()=>router.replace('/cart')}/></>)}</StoreLayout>;
}
