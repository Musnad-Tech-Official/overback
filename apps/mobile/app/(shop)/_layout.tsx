import {Tabs} from 'expo-router/js-tabs';
import {View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BottomNavigation,type StoreTab} from '../../src/components/storefront';
import {useShopping} from '../../src/components/shopping-provider';
import {useIntroStore} from '../../src/state/app-state';
import {useTheme} from '../../src/theme/theme-provider';
import {useGlobalSearchParams,usePathname,useRouter} from 'expo-router';
const routeNames={home:'index',categories:'browse',favorites:'favorites',cart:'cart',account:'my-shop'} as const;
const tabNames:Record<string,StoreTab>={index:'home',browse:'categories',favorites:'favorites',cart:'cart','my-shop':'account'};
export default function ShopTabs(){
 const {colors}=useTheme(),router=useRouter(),hydrated=useIntroStore(s=>s.hydrated);
 const pathname=usePathname(),params=useGlobalSearchParams<{section?:string;target?:string}>();
 const inThread=pathname==='/my-shop'&&(params.section==='support'||params.section==='orders')&&typeof params.target==='string'&&params.target.length>0;
 const count=useShopping().data.cart.reduce((n,l)=>n+l.quantity,0);
 return <Tabs backBehavior="history" screenOptions={{headerShown:false}} tabBar={({state,emitter,navigateToTab})=>{
  if(!hydrated||inThread)return null;
  const active=tabNames[state.routes[state.index]?.name??'index']??'home';
  return <SafeAreaView edges={['bottom','left','right']} style={{backgroundColor:colors.surface}}><View style={{width:'100%',maxWidth:1160,alignSelf:'center'}}><BottomNavigation active={active} cartCount={count} onChange={next=>{
    const route=state.routes.find(r=>r.name===routeNames[next]);if(!route)return;
    const event=emitter.emit({type:'tabPress',target:route.key,canPreventDefault:true});
    if(event.defaultPrevented)return;
    if(next!==active)navigateToTab(route.key);
    else if(next==='categories')router.replace('/browse');
    else if(next==='account')router.replace('/my-shop');
  }}/></View></SafeAreaView>;
 }}>
  <Tabs.Screen name="index" options={{title:'الرئيسية'}}/>
  <Tabs.Screen name="browse" options={{title:'الأقسام'}}/>
  <Tabs.Screen name="favorites" options={{title:'المفضلة'}}/>
  <Tabs.Screen name="cart" options={{title:'السلة'}}/>
  <Tabs.Screen name="my-shop" options={{title:'حسابي'}}/>
 </Tabs>;
}
