import type {StoreInformationSlug} from '../lib/shop-routes';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadPublishedStorePages} from '@overback/api';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Button,Notice} from './ui';
import {Surface} from './store-layout';
export function StoreInformation({client,selected,onSelect}:{client:SupabaseClient|null;selected?:StoreInformationSlug;onSelect:(slug?:StoreInformationSlug)=>void}){
 const {colors}=useTheme();
 const q=useQuery({queryKey:['published-store-information'],enabled:!!client,queryFn:({signal})=>loadPublishedStorePages(client!,signal),staleTime:0});
 const row=q.data?.find(r=>r.slug===selected);
 return <Surface><View className="gap-3">
 {!client?<Notice>معلومات المتجر غير متاحة حالياً.</Notice>:q.isPending?<Notice>جارٍ تحميل معلومات المتجر…</Notice>:q.isError?<><Notice>تعذر تحميل معلومات المتجر.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></>:row?<><Button label="كل صفحات المتجر" variant="ghost" onPress={()=>onSelect()}/><AppText style={{color:colors.text,fontSize:20,fontWeight:'700',textAlign:'right'}}>{row.title}</AppText><AppText style={{color:colors.text,textAlign:'right',lineHeight:26}} selectable>{row.body}</AppText><AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>{'آخر نشر: '+new Date(row.published_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})}</AppText></>:selected?<><Notice>هذه الصفحة غير منشورة حالياً.</Notice><Button label="كل صفحات المتجر" variant="ghost" onPress={()=>onSelect()}/></>:q.data?.length?q.data.map(p=><Button key={p.slug} label={p.title} variant="outline" onPress={()=>onSelect(p.slug)}/>):<Notice>لا توجد صفحات منشورة حالياً.</Notice>}
 {!!client&&<Button label="تحديث معلومات المتجر" variant="ghost" busy={q.isFetching} onPress={()=>void q.refetch()}/>}
 </View></Surface>;
}
