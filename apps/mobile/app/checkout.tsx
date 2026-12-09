import {useEffect} from 'react';
import {useRouter} from 'expo-router';
import {useAuthStore} from '../src/state/app-state';
import {useShopping} from '../src/components/shopping-provider';
import {ShoppingStatusPanel} from '../src/components/shopping-status-panel';
import {hydrateCatalog,useCatalogState} from '../src/state/catalog-state';
import {StoreLayout,AppBar} from '../src/components/store-layout';
import {ActiveCheckout} from '../src/components/active-checkout';
import {CheckoutQuote} from '../src/components/checkout-quote';
import {Button,Notice} from '../src/components/ui';
export default function Checkout(){
 const router=useRouter(),user=useAuthStore(s=>s.session?.user.id);
 const shopping=useShopping(),lines=shopping.data.cart,{regionId,currency,hydrated:catalogReady}=useCatalogState();
 useEffect(()=>{void hydrateCatalog()},[]);
 const header=<AppBar title="إتمام الطلب" back={{label:'العودة للسلة',onPress:()=>router.replace('/cart')}}/>;
 if(!user||!catalogReady)return <StoreLayout header={header}><Notice>جارٍ تحميل بيانات الشراء…</Notice></StoreLayout>;
 return <ActiveCheckout key={user} userId={user} header={header} quoteContent={notice=>shopping.canWrite&&regionId&&lines.length?<CheckoutQuote key={user+':'+regionId+':'+currency} header={header} leading={<><ShoppingStatusPanel allowGuestImport/>{notice}</>} regionId={regionId} currency={currency} lines={lines}/>:<StoreLayout header={header}><ShoppingStatusPanel allowGuestImport/>{notice}{shopping.canWrite&&<><Notice>لا توجد منتجات جاهزة للشراء.</Notice><Button label="العودة للسلة" onPress={()=>router.replace('/cart')}/></>}</StoreLayout>}/>;
}
