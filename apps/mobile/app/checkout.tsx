import {useEffect} from 'react';
import {useRouter} from 'expo-router';
import {useAuthStore} from '../src/state/app-state';
import {hydrateCart,useCartState} from '../src/state/cart-state';
import {hydrateCatalog,useCatalogState} from '../src/state/catalog-state';
import {StoreLayout,AppBar} from '../src/components/store-layout';
import {ActiveCheckout} from '../src/components/active-checkout';
import {CheckoutQuote} from '../src/components/checkout-quote';
import {Button,Notice} from '../src/components/ui';
export default function Checkout(){
 const router=useRouter(),user=useAuthStore(s=>s.session?.user.id);
 const {lines,hydrated}=useCartState(),{regionId,currency,hydrated:catalogReady}=useCatalogState();
 useEffect(()=>{void hydrateCart();void hydrateCatalog()},[]);
 const header=<AppBar title="إتمام الطلب" back={{label:'العودة للسلة',onPress:()=>router.replace('/cart')}}/>;
 if(!user||!hydrated||!catalogReady)return <StoreLayout header={header}><Notice>جارٍ تحميل بيانات الشراء…</Notice></StoreLayout>;
 return <StoreLayout header={header}><ActiveCheckout key={user} userId={user} quoteContent={regionId&&lines.length?<CheckoutQuote key={user+':'+regionId+':'+currency} regionId={regionId} currency={currency} lines={lines}/>:<><Notice>لا توجد منتجات جاهزة للشراء.</Notice><Button label="العودة للسلة" onPress={()=>router.replace('/cart')}/></>}/></StoreLayout>;
}
