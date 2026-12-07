import {DashboardPwaProvider} from '../components/dashboard-pwa';
import {ToastProvider} from '../components/ui/toast';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/700.css';
import {ThemeProvider} from '../components/theme-provider';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = {title:'أوفر باك | الإدارة',robots:{index:false,follow:false},manifest:'/dashboard.webmanifest',appleWebApp:{capable:true,title:'إدارة أوفر باك',statusBarStyle:'default'},icons:{icon:'/overback-mark.svg',apple:'/courier-icon-192.svg'}};
export const viewport:Viewport={width:'device-width',initialScale:1,viewportFit:'cover',themeColor:[{media:'(prefers-color-scheme: light)',color:'#F6F5FA'},{media:'(prefers-color-scheme: dark)',color:'#19151F'}]};
export default function Layout({children}:{children:ReactNode}) {return <html lang="ar" dir="rtl" suppressHydrationWarning><body><ThemeProvider><ToastProvider><DashboardPwaProvider>{children}</DashboardPwaProvider></ToastProvider></ThemeProvider></body></html>;}
