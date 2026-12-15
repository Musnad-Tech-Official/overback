import {useMemo,useState} from 'react';
import {Pressable,View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadOwnAccountSessions,accountSessionPlatform} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {StatusBadge,Skeleton} from './design-primitives';
import {Button,Notice} from './ui';
import {BottomSheet} from './overlays';
type Row=Awaited<ReturnType<typeof loadOwnAccountSessions>>['rows'][number];
const date=(v:string|null|undefined)=>v?new Date(v).toLocaleString('ar-YE',{timeZone:'Asia/Aden',dateStyle:'medium',timeStyle:'short'}):'غير متاح';
export function AccountSessions({client,userId,revision}:{client:SupabaseClient;userId:string;revision:number}){
 const {colors}=useTheme(),own=useAuthStore(s=>s.session?.user.id===userId),[selected,setSelected]=useState<string|null>(null);
 const q=useInfiniteQuery({queryKey:['account-sessions',userId,revision,'infinite'],enabled:own,initialPageParam:0,queryFn:async({signal,pageParam})=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');const r=await loadOwnAccountSessions(client,userId,pageParam,signal);if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');return r},getNextPageParam:(last,_pages,lastPage)=>last.more&&lastPage<1000?lastPage+1:undefined,gcTime:0,staleTime:0,retry:false});
 const rows=useMemo(()=>[...new Map(q.data?.pages.flatMap(p=>p.rows).map(r=>[r.id,r])??[]).values()].sort((a,b)=>Number(b.current)-Number(a.current)||(Date.parse(b.updated_at??'')||0)-(Date.parse(a.updated_at??'')||0)),[q.data]);
 const detail=rows.find(r=>r.id===selected);
 if(!own)return null;
 const card=(r:Row)=><Pressable key={r.id} accessibilityRole="button" accessibilityLabel={'تفاصيل '+accountSessionPlatform[r.platform]} className="flex-row-reverse items-center gap-3 py-3 border-b" style={{borderColor:colors.border}} onPress={()=>setSelected(r.id)}><View className="size-11 items-center justify-center rounded-xl" style={{backgroundColor:colors.background}}><Icon name={r.platform==='android'||r.platform==='ios'?'smartphone':r.platform==='mac'?'laptop':r.platform==='windows'||r.platform==='linux'?'monitor':'info'} size={22} color={colors.link}/></View><View className="flex-1 min-w-0 gap-1"><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>{accountSessionPlatform[r.platform]}</AppText><AppText className="text-right text-xs" style={{color:colors.muted}}>آخر تحديث: {date(r.updated_at)}</AppText>{r.current&&<StatusBadge label="الجلسة الحالية" tone="success"/>}</View><Icon name="chevron" size={18} color={colors.muted}/></Pressable>;
 return <View className="gap-3"><AppText className="text-right text-xs" style={{color:colors.muted}}>تُعرض الجلسات المسجلة، ولا يعني ظهورها أن الجهاز متصل الآن.</AppText>
 {q.isPending?<><Skeleton style={{height:64}}/><Skeleton style={{height:64}}/></>:q.isError&&!q.data?<Notice>تعذر تحميل الجلسات.</Notice>:<>{rows.some(r=>r.current)&&<><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>الجلسة الحالية</AppText>{rows.filter(r=>r.current).map(card)}</>}<AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>الجلسات الأخرى</AppText>{rows.filter(r=>!r.current).map(card)}{!rows.some(r=>!r.current)&&!q.hasNextPage&&<Notice>لا توجد جلسات أخرى في القائمة.</Notice>}</>}
 {q.isFetchNextPageError&&<Notice>تعذر تحميل بقية الجلسات.</Notice>}
 {q.hasNextPage&&<Button label="تحميل المزيد" variant="outline" busy={q.isFetchingNextPage} disabled={q.isFetching&&!q.isFetchingNextPage} onPress={()=>void q.fetchNextPage({cancelRefetch:false})}/>}
 <Button label="تحديث الجلسات" variant="ghost" busy={q.isFetching&&!q.isFetchingNextPage} onPress={()=>void q.refetch()}/>
 <BottomSheet open={!!detail} title="تفاصيل الجلسة" onClose={()=>setSelected(null)}>{detail&&<><AppText className="text-right" style={{color:colors.text}}>{accountSessionPlatform[detail.platform]}</AppText><AppText className="text-right" style={{color:colors.muted}}>تاريخ تسجيل الدخول: {date(detail.created_at)}</AppText><AppText className="text-right" style={{color:colors.muted}}>آخر تحديث مسجل: {date(detail.updated_at)}</AppText></>}</BottomSheet></View>;
}
