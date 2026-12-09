import {useState} from 'react';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadOwnAccountSessions,accountSessionPlatform} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {AppText} from '../theme/typography';
import {Button,Notice} from './ui';
export function AccountSessions({client,userId,revision}:{client:SupabaseClient;userId:string;revision:number}){
 const [page,setPage]=useState(0),own=useAuthStore(s=>s.session?.user.id===userId);
 const q=useQuery({queryKey:['account-sessions',userId,page,revision],enabled:own,queryFn:async({signal})=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');const r=await loadOwnAccountSessions(client,userId,page,signal);if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');return r},gcTime:0,staleTime:0,retry:false});
 if(!own)return null;
 return <View className="gap-2"><AppText>جلسات الحساب المسجلة</AppText><Notice>القائمة تعرض جلسات المصادقة المسجلة غير المنتهية صراحةً، ولا تثبت أن الجهاز متصل الآن. يمكنك إنهاء جميع الجلسات الأخرى من زر الأمان أدناه.</Notice>
 {q.isPending?<Notice>جارٍ تحميل الجلسات…</Notice>:q.isError?<Notice>تعذر تحميل الجلسات. أعد المحاولة.</Notice>:q.data?.rows.map(r=><View key={r.id} className="gap-1 rounded-lg border border-neutral-300 p-3"><AppText>{r.current?'الجلسة الحالية · ':''}{accountSessionPlatform[r.platform]}</AppText><AppText>تاريخ الإنشاء: {r.created_at?new Date(r.created_at).toLocaleString('ar'):'غير متاح'}</AppText><AppText>آخر تحديث مسجل: {r.updated_at?new Date(r.updated_at).toLocaleString('ar'):'غير متاح'}</AppText></View>)}
 <Button label="تحديث الجلسات" variant="outline" busy={q.isFetching} onPress={()=>void q.refetch()}/><View className="flex-row gap-2"><Button label="السابق" variant="outline" disabled={q.isFetching||page===0} onPress={()=>setPage(p=>p-1)}/><Button label="التالي" variant="outline" disabled={q.isFetching||!q.data?.more||page>=1000} onPress={()=>setPage(p=>p+1)}/></View></View>;
}
