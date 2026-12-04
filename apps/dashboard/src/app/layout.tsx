import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
export const metadata: Metadata = {title:'أوفر باك | الإدارة',robots:{index:false,follow:false}};
export default function Layout({children}:{children:ReactNode}) {return <html lang="ar" dir="rtl"><body>{children}</body></html>;}
