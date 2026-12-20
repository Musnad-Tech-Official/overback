import {QueryProvider} from '../src/components/query-provider';
import {PushRuntime} from '../src/components/push-controls';
import {ShoppingProvider} from '../src/components/shopping-provider';
import {ToastProvider} from '../src/components/overlays';
import '../global.css';
import {useFonts,Tajawal_400Regular,Tajawal_700Bold} from '@expo-google-fonts/tajawal';
import {TypographyProvider} from '../src/theme/typography';
import {View,Platform} from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import {BrandMark} from '../src/components/brand';
import {theme} from '@overback/theme';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider,useTheme } from '../src/theme/theme-provider';
import {attachAuthRefresh,getAuthClient} from '../src/lib/auth-client';
import {hydrateIntro,useIntroStore,useAuthStore} from '../src/state/app-state';
import {routePolicy} from '../src/state/route-policy';
// Call in module scope before React mounts, per Expo's native splash API.
if(Platform.OS!=='web')void SplashScreen.preventAutoHideAsync().catch(()=>{});
function AppNavigator(){
 const {mode,colors}=useTheme();
 const hydrated=useIntroStore(s=>s.hydrated),completed=useIntroStore(s=>s.completed),ready=useAuthStore(s=>s.ready),session=useAuthStore(s=>s.session);
 const slidesCompleted=useIntroStore(s=>s.slidesCompleted);
 const policy=routePolicy(hydrated,completed,ready,!!session,slidesCompleted);
 useEffect(()=>{if(Platform.OS==='web'||!hydrated)return;const frame=requestAnimationFrame(()=>{void SplashScreen.hideAsync().catch(()=>{});});return ()=>cancelAnimationFrame(frame);},[hydrated]);
 // NativeWind rows already use row-reverse for Arabic. Keep Expo's layout axis stable
 // on the web so the document's RTL text direction doesn't reverse them a second time.
 return <View style={{flex:1,...(Platform.OS==='web'?{direction:'ltr' as const}:{})}}><StatusBar style={mode==='dark'?'light':'dark'}/><Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:colors.background}}}>
 <Stack.Protected guard={policy.shop} redirectTo={slidesCompleted?"/welcome":"/onboarding"}>
 <Stack.Screen name="(shop)"/><Stack.Screen name="product"/>
 <Stack.Protected guard={policy.guest} redirectTo="/account"><Stack.Screen name="login"/><Stack.Screen name="account-access"/></Stack.Protected>
 <Stack.Protected guard={policy.account} redirectTo="/login"><Stack.Screen name="account"/><Stack.Screen name="checkout"/><Stack.Screen name="checkout-result"/></Stack.Protected>
 </Stack.Protected>
 <Stack.Protected guard={policy.onboarding} redirectTo={completed?"/":"/welcome"}><Stack.Screen name="onboarding"/></Stack.Protected>
 <Stack.Protected guard={policy.welcome} redirectTo="/"><Stack.Screen name="welcome"/></Stack.Protected>
 <Stack.Screen name="delete-account"/>
 <Stack.Screen name="design-gallery"/>
 <Stack.Screen name="onboarding-preview"/>
 </Stack>{!hydrated&&<View style={{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:theme.brand.primary,alignItems:'center',justifyContent:'center'}}><BrandMark size={120} inverse/></View>}</View>;
}
export default function RootLayout() {
  const [loaded,error]=useFonts({Tajawal_400Regular,Tajawal_700Bold});
  useEffect(() => {
    void hydrateIntro();
    const receive=useAuthStore.getState().receiveSession;
    try {
      const auth=getAuthClient().auth;
      const {data:{subscription}}=auth.onAuthStateChange((_event,session)=>receive(session));
      const stop=attachAuthRefresh();
      return ()=>{subscription.unsubscribe();stop();};
    } catch {receive(null);}
  }, []);
  if(!loaded&&!error)return <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:theme.brand.primary}}><BrandMark size={120} inverse/></View>;
  return <TypographyProvider loaded={loaded}><ThemeProvider><QueryProvider><ToastProvider><ShoppingProvider><AppNavigator/><PushRuntime/></ShoppingProvider></ToastProvider></QueryProvider></ThemeProvider></TypographyProvider>;
}
