import type {StoreInformationSlug} from '../lib/shop-routes';
import {View,Pressable} from 'react-native';
import {BrandMark} from './brand';
import {Icon,type IconName} from './icons';
import {Skeleton} from './design-primitives';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadPublishedStorePages,loadStorePublicPreferences} from '@overback/api';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Button,Notice} from './ui';
import {Surface} from './store-layout';
export function StoreInformation({client,selected,onSelect}:{client:SupabaseClient|null;selected?:StoreInformationSlug;onSelect:(slug?:StoreInformationSlug)=>void}){
 const {colors,mode}=useTheme();
 const glyphs:Record<StoreInformationSlug,IconName>={about:'info',privacy:'shield',terms:'receipt',returns:'package',delivery:'truck'};
 const q=useQuery({queryKey:['published-store-information'],enabled:!!client,queryFn:({signal})=>loadPublishedStorePages(client!,signal),staleTime:0});
 const prefsEnabled=process.env.EXPO_PUBLIC_OVERBACK_STORE_PUBLIC_PREFERENCES_ENABLED==='true';
 const prefs=useQuery({queryKey:['store-public-preferences'],enabled:!!client&&prefsEnabled,queryFn:({signal})=>loadStorePublicPreferences(client!,signal),staleTime:0});
 const pages=[...(q.data??[])].sort((a,b)=>(prefs.data?.page_order.indexOf(a.slug)??0)-(prefs.data?.page_order.indexOf(b.slug)??0));
 const row=q.data?.find(r=>r.slug===selected);
 return <Surface><View className="gap-3">
 {!client?<Notice>معلومات المتجر غير متاحة حالياً.</Notice>:q.isPending?<><Skeleton style={{height:100}}/><Skeleton style={{height:48}}/><Skeleton style={{height:48}}/></>:q.isError?<><Notice>تعذر تحميل معلومات المتجر.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></>:row?<><Button label="كل صفحات المتجر" icon="arrow-right" size="compact" variant="ghost" onPress={()=>onSelect()}/><AppText style={{color:colors.text,fontSize:20,fontWeight:'700',textAlign:'right'}}>{row.title}</AppText><AppText style={{color:colors.text,textAlign:'right',lineHeight:26}} selectable>{row.body}</AppText><AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>{'آخر نشر: '+new Date(row.published_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})}</AppText></>:selected?<><Notice>هذه الصفحة غير منشورة حالياً.</Notice><Button label="كل صفحات المتجر" icon="arrow-right" size="compact" variant="ghost" onPress={()=>onSelect()}/></>:<><View className="items-center py-2 gap-1"><BrandMark size={56} inverse={mode==='dark'}/><AppText className="text-xl" style={{fontWeight:'700',color:colors.text}}>أوفر باك</AppText></View>{pages.length?pages.map(p=><Pressable accessibilityRole="button" accessibilityLabel={p.title} key={p.slug} onPress={()=>onSelect(p.slug)} className="flex-row-reverse items-center gap-3 border-b py-3" style={{borderColor:colors.border}}><Icon name={glyphs[p.slug]} color={colors.link} size={22}/><AppText className="flex-1 text-right" style={{color:colors.text,fontWeight:'600'}}>{p.title}</AppText><Icon name="chevron" color={colors.muted} size={18}/></Pressable>):<View className="items-center gap-1 py-2"><Icon name="info" color={colors.link} size={24}/><AppText className="text-center font-bold" style={{color:colors.text}}>معلومات المتجر غير متاحة حالياً</AppText><AppText className="text-center text-sm" style={{color:colors.muted}}>يمكنك العودة لاحقاً للاطلاع على الصفحات التي تنشرها الإدارة.</AppText></View>}</>}
 {!selected&&prefs.data&&(prefs.data.contact_email||prefs.data.contact_phone)&&<View className="gap-2 border-t pt-3" style={{borderColor:colors.border}}><AppText className="text-right font-bold" style={{color:colors.text}}>تواصل معنا</AppText>{prefs.data.contact_email&&<AppText selectable className="text-right" style={{color:colors.link,writingDirection:'ltr'}}>{prefs.data.contact_email}</AppText>}{prefs.data.contact_phone&&<AppText selectable className="text-right" style={{color:colors.link,writingDirection:'ltr'}}>{prefs.data.contact_phone}</AppText>}</View>}
 {!!client&&<Button label="تحديث معلومات المتجر" icon="refresh" size="compact" variant="ghost" busy={q.isFetching} onPress={()=>{void q.refetch();if(prefsEnabled)void prefs.refetch()}}/>}
 </View></Surface>;
}
