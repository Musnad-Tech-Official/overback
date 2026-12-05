import {ToastProvider} from '../components/ui/toast';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/700.css';
import {ThemeProvider} from '../components/theme-provider';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = {title:'أوفر باك | الإدارة',robots:{index:false,follow:false},icons:{icon:'/overback-mark.svg'}};
export default function Layout({children}:{children:ReactNode}) {return <html lang="ar" dir="rtl" suppressHydrationWarning><body><ThemeProvider><ToastProvider>{children}</ToastProvider></ThemeProvider></body></html>;}
