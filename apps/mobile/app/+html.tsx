import {ScrollViewStyleReset,useServerDocumentContext} from 'expo-router/html';
import type {PropsWithChildren} from 'react';
// Server-only document wrapper; keep all SDK 58-generated metadata and hydration resources.
export default function Root({children}:PropsWithChildren){
 const {htmlAttributes,headNodes,bodyAttributes,bodyNodes}=useServerDocumentContext();
 return <html {...htmlAttributes} lang="ar" dir="rtl">
 <head><meta charSet="utf-8"/><meta httpEquiv="X-UA-Compatible" content="IE=edge"/><meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no"/><title>أوفر باك</title><link rel="manifest" href="/manifest.json"/><link rel="apple-touch-icon" href="/pwa/icon.png"/><meta name="apple-mobile-web-app-title" content="أوفر باك"/><meta name="theme-color" content="#673DE6"/><script defer src="/pwa-register.js"/><ScrollViewStyleReset/>{headNodes}</head>
 <body {...bodyAttributes}>{children}{bodyNodes}</body>
 </html>;
}
