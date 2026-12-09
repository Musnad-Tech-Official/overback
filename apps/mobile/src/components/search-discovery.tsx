import {useEffect,useState} from 'react';
import {View,Modal,ScrollView,Keyboard} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useReducedMotion} from 'react-native-reanimated';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Currency,Offer} from '@overback/types';
import {loadOffers} from '@overback/api';
import {normalizeCatalogSearch} from '../lib/catalog';
import {representativeOffers} from '../lib/discovery';
import {useCatalogState} from '../state/catalog-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {MotionPressable} from './motion';
import {SearchField} from './storefront';
import {Icon} from './icons';
import {Button,IconButton} from './ui';

export function SearchDiscovery({scope,value,onChange,onSubmit,client,region,currency,onOpen,autoFocus=false}:{autoFocus?:boolean;scope:'home'|'categories';value:string;onChange:(v:string)=>void;onSubmit:(v:string)=>void;client:SupabaseClient|null;region:string|null;currency:Currency;onOpen:(offer:Offer)=>void}){
 const {colors}=useTheme(),[open,setOpen]=useState(autoFocus),[debounced,setDebounced]=useState('');
 const history=useCatalogState(s=>s.searchHistory),clear=useCatalogState(s=>s.clearSearchHistory),removeSearch=useCatalogState(s=>s.removeSearch);
 const normalized=normalizeCatalogSearch(value);
 useEffect(()=>{const timer=setTimeout(()=>setDebounced(normalized),350);return()=>clearTimeout(timer)},[normalized]);
 const suggestions=useQuery({queryKey:['catalog','search-suggestions',region,currency,debounced],enabled:open&&!!client&&!!region&&debounced.length>=2&&debounced===normalized,queryFn:({signal})=>loadOffers(client!,{regionId:region!,currency,category:null,search:debounced,sort:'new',favorites:null},0,signal),staleTime:30000});
 const submit=(q:string)=>{setOpen(false);onSubmit(q)};
 const rows=debounced===normalized?representativeOffers(suggestions.data?.rows??[]).slice(0,4):[];
 const row=(label:string,onPress:()=>void,key:string)=><MotionPressable key={key} accessibilityRole="button" onPress={onPress} style={{flexDirection:'row-reverse',gap:10,alignItems:'center',minHeight:44,paddingHorizontal:8,borderBottomWidth:1,borderColor:colors.border}}><Icon name="search" size={17} color={colors.muted}/><AppText numberOfLines={1} style={{flex:1,textAlign:'right',color:colors.text,fontSize:14}}>{label}</AppText><Icon name="chevron" size={16} color={colors.muted}/></MotionPressable>;
 return <View testID={'search-'+scope} className="gap-1"><SearchField autoFocus={autoFocus} value={value} onChange={v=>{onChange(v);setOpen(true)}} onFocus={()=>setOpen(true)} onSubmit={()=>submit(value)} placeholder="ما الذي تبحث عنه؟"/>
 {open&&(normalized.length>=2||(!normalized&&history.length>0))&&<View style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:12,padding:6}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:8}}><AppText style={{flex:1,textAlign:'right',color:colors.muted,fontWeight:'700',fontSize:13}}>{normalized?'اقتراحات البحث':'عمليات البحث الأخيرة'}</AppText>{!normalized&&<Button label="مسح" variant="ghost" onPress={clear}/>}<IconButton icon="close" label="إغلاق اقتراحات البحث" onPress={()=>setOpen(false)}/></View>
 {normalized?<>{rows.map(o=>row(o.product_name,()=>{setOpen(false);onOpen(o)},o.product_id))}{!!region&&suggestions.isFetching&&<AppText style={{textAlign:'right',color:colors.muted,fontSize:12}}>جارٍ البحث…</AppText>}{row('البحث عن '+normalized,()=>submit(normalized),'search-all')}</>:history.slice(0,8).map(q=><View key={q} className="flex-row-reverse items-center gap-1"><View className="flex-1 min-w-0">{row(q,()=>submit(q),q)}</View><IconButton icon="close" label={'حذف البحث '+q} onPress={()=>removeSearch(q)}/></View>)}
 </View>}</View>;
}

export function HomeSearchModal({open,onClose,value,onChange,onSubmit,client,region,currency,onOpen}:{open:boolean;onClose:()=>void;value:string;onChange:(v:string)=>void;onSubmit:(v:string)=>void;client:SupabaseClient|null;region:string|null;currency:Currency;onOpen:(offer:Offer)=>void}){
 const {colors}=useTheme(),reduced=useReducedMotion();
 const close=()=>{Keyboard.dismiss();onClose()};
 return <Modal visible={open} animationType={reduced?'none':'slide'} onRequestClose={close} presentationStyle="fullScreen">
 {open&&<SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}><View accessibilityViewIsModal testID="home-search-modal" className="flex-1 w-full max-w-[640px] self-center">
 <View className="flex-row-reverse items-center justify-between px-3 py-1" style={{backgroundColor:colors.surface}}><AppText accessibilityRole="header" className="text-lg" style={{color:colors.text,fontWeight:'700'}}>البحث</AppText><IconButton icon="close" label="إغلاق البحث" onPress={close}/></View>
 <ScrollView keyboardShouldPersistTaps="handled" className="flex-1" contentContainerClassName="p-4 gap-3">
 <SearchDiscovery autoFocus scope="home" value={value} onChange={onChange} client={client} region={region} currency={currency} onSubmit={q=>{close();onSubmit(q)}} onOpen={o=>{close();onOpen(o)}}/>
 {!region&&<AppText className="text-right text-sm" style={{color:colors.muted}}>اختر منطقة التسوق لعرض الأسعار والاقتراحات المتاحة.</AppText>}
 </ScrollView></View></SafeAreaView>}
 </Modal>;
}
