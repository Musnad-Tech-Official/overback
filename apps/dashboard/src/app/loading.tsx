'use client';
import {useEffect,useState} from 'react';
import {AuthMark} from '../components/auth-mark';
import {Button} from '../components/ui/button';
export default function Loading(){
 const [slow,setSlow]=useState(false);
 useEffect(()=>{const timer=setTimeout(()=>setSlow(true),15000);return()=>clearTimeout(timer)},[]);
 return <main className="ob-page-loading" aria-label="جارٍ تحميل لوحة الإدارة"><div className="ui-route-loader" aria-hidden="true"/><div className="ob-loading-content"><div className="ob-loading-mark"><AuthMark/><span className="ob-loading-ring" aria-hidden="true"/></div><span className="ob-loading-name">أوفر باك</span><p role="status" aria-live="polite">جارٍ تحميل الصفحة…</p>{slow&&<div className="ob-loading-help"><p>يستغرق التحميل وقتاً أطول من المعتاد. تحقق من اتصالك.</p><Button type="button" variant="outline" onClick={()=>window.location.reload()}>إعادة تحميل الصفحة</Button></div>}</div></main>;
}
