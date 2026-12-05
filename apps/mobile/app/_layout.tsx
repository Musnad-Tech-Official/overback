import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { ThemeProvider } from '../src/theme/theme-provider';
import { attachAuthRefresh } from '../src/lib/auth-client';
export default function RootLayout() {
  useEffect(() => {
    try { return attachAuthRefresh(); } catch { /* Missing setup is shown on sign-in screen. */ }
  }, []);
  return <ThemeProvider><Stack screenOptions={{headerShown:false}} /></ThemeProvider>;
}
