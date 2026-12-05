import {ToastProvider} from '../src/components/overlays';
import '../global.css';
import {useFonts,Tajawal_400Regular,Tajawal_700Bold} from '@expo-google-fonts/tajawal';
import {TypographyProvider} from '../src/theme/typography';
import {View} from 'react-native';
import {BrandMark} from '../src/components/brand';
import {theme} from '@overback/theme';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider,useTheme } from '../src/theme/theme-provider';
import { attachAuthRefresh } from '../src/lib/auth-client';
function AppNavigator(){
 const {mode,colors}=useTheme();
 return <><StatusBar style={mode==='dark'?'light':'dark'}/><Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:colors.background}}}/></>;
}
export default function RootLayout() {
  const [loaded,error]=useFonts({Tajawal_400Regular,Tajawal_700Bold});
  useEffect(() => {
    try { return attachAuthRefresh(); } catch { /* Missing setup is shown on sign-in screen. */ }
  }, []);
  if(!loaded&&!error)return <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:theme.brand.primary}}><BrandMark size={120} inverse/></View>;
  return <TypographyProvider loaded={loaded}><ThemeProvider><ToastProvider><AppNavigator/></ToastProvider></ThemeProvider></TypographyProvider>;
}
