import '../global.css';
import {useFonts,Tajawal_400Regular,Tajawal_700Bold} from '@expo-google-fonts/tajawal';
import {TypographyProvider} from '../src/theme/typography';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { ThemeProvider } from '../src/theme/theme-provider';
import { attachAuthRefresh } from '../src/lib/auth-client';
export default function RootLayout() {
  const [loaded,error]=useFonts({Tajawal_400Regular,Tajawal_700Bold});
  useEffect(() => {
    try { return attachAuthRefresh(); } catch { /* Missing setup is shown on sign-in screen. */ }
  }, []);
  if(!loaded&&!error)return null;
  return <TypographyProvider loaded={loaded}><ThemeProvider><Stack screenOptions={{headerShown:false}} /></ThemeProvider></TypographyProvider>;
}
