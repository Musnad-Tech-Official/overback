import {useEffect,useState} from 'react';
import {View,Modal,ScrollView,Keyboard,Pressable,ActivityIndicator} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useReducedMotion} from 'react-native-reanimated';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Currency,Offer} from '@overback/types';
import {loadOffers} from '@overback/api';
import {formatCatalogPrice,normalizeCatalogSearch} from '../lib/catalog';
import {representativeOffers} from '../lib/discovery';
import {useCatalogState} from '../state/catalog-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {MotionPressable} from './motion';
import {SearchField} from './storefront';
import {Icon} from './icons';
import {Button,IconButton} from './ui';
import {ProductImage} from './commerce-primitives';
import {SectionHeading} from './store-layout';
import {Chip} from './design-primitives';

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

type SearchCategory={id:string;name_ar:string};
type SearchModalProps={open:boolean;onClose:()=>void;value:string;onChange:(v:string)=>void;onSubmit:(v:string,category:string|null)=>void;client:SupabaseClient|null;region:string|null;currency:Currency;onOpen:(offer:Offer)=>void;categories:SearchCategory[];category:string|null;onCategory:(id:string)=>void};
function SearchHistory({onSelect}:{onSelect:(value:string)=>void}){
 const {colors}=useTheme(),history=useCatalogState(s=>s.searchHistory),clear=useCatalogState(s=>s.clearSearchHistory),remove=useCatalogState(s=>s.removeSearch);
 if(!history.length)return null;
 return <View testID="search-history" className="gap-1"><SectionHeading title="عمليات البحث الأخيرة" action={{label:'مسح الكل',onPress:clear}}/>{history.slice(0,8).map(term=><View key={term} className="flex-row-reverse items-center gap-1"><Pressable accessibilityRole="button" accessibilityLabel={term} onPress={()=>onSelect(term)} className="flex-1 flex-row-reverse min-h-11 items-center gap-2"><Icon name="search" color={colors.muted} size={18}/><AppText numberOfLines={1} className="flex-1 text-right text-sm" style={{color:colors.text}}>{term}</AppText></Pressable><IconButton icon="close" label={'حذف البحث '+term} onPress={()=>remove(term)}/></View>)}</View>;
}
function SearchSuggestions({value,client,region,currency,category,onSubmit,onOpen}:{value:string;client:SupabaseClient|null;region:string|null;currency:Currency;category:string|null;onSubmit:(q:string)=>void;onOpen:(o:Offer)=>void}){
 const {colors}=useTheme(),normalized=normalizeCatalogSearch(value),[debounced,setDebounced]=useState('');
 useEffect(()=>{const timer=setTimeout(()=>setDebounced(normalized),350);return()=>clearTimeout(timer)},[normalized]);
 // Change query key immediately so an obsolete observer is released while debounce is pending.
 const q=useQuery({queryKey:['catalog','search-suggestions',region,currency,category,normalized],enabled:!!client&&!!region&&normalized.length>=2&&normalized===debounced,queryFn:({signal})=>loadOffers(client!,{regionId:region!,currency,category,search:normalized,sort:'new',favorites:null,enhancedSearch:process.env.EXPO_PUBLIC_OVERBACK_SEARCH_V2_ENABLED==='true',browseV3:process.env.EXPO_PUBLIC_OVERBACK_BROWSE_V3_ENABLED==='true'},0,signal),staleTime:30000});
 const rows=normalized===debounced?representativeOffers(q.data?.rows??[]).slice(0,6):[];
 return <View testID="search-suggestions" className="gap-3"><SectionHeading title="اقتراحات البحث"/>{!region?<AppText className="text-right text-sm" style={{color:colors.muted}}>اختر منطقة التسوق لعرض المنتجات والأسعار المتاحة.</AppText>:normalized.length<2?<AppText className="text-right text-sm" style={{color:colors.muted}}>اكتب حرفين على الأقل لعرض الاقتراحات.</AppText>:normalized!==debounced||q.isFetching?<View className="flex-row-reverse items-center gap-2 py-2"><ActivityIndicator color={colors.link}/><AppText style={{color:colors.muted}}>جارٍ البحث…</AppText></View>:q.fetchStatus==='paused'?<AppText className="text-right text-sm" style={{color:colors.muted}}>الاتصال غير متاح. حاول مجدداً عند عودته.</AppText>:q.isError?<Button label="إعادة البحث" variant="outline" onPress={()=>void q.refetch()}/>:!rows.length?<AppText className="text-right text-sm py-2" style={{color:colors.muted}}>لا توجد منتجات مطابقة. جرّب كلمات أخرى.</AppText>:<><View className="gap-1">{rows.slice(0,3).map(o=><Pressable accessibilityRole="button" accessibilityLabel={'البحث عن '+o.product_name} key={o.product_id} onPress={()=>onSubmit(o.product_name)} className="flex-row-reverse items-center gap-2 min-h-11"><Icon name="search" size={18} color={colors.muted}/><AppText numberOfLines={1} className="flex-1 text-right text-sm" style={{color:colors.text}}>{o.product_name}</AppText><Icon name="chevron" size={16} color={colors.muted}/></Pressable>)}</View><SectionHeading title="المنتجات المطابقة"/><View className="gap-1">{rows.map(o=><Pressable key={o.product_id} accessibilityRole="button" accessibilityLabel={'فتح '+o.product_name} onPress={()=>onOpen(o)} className="min-h-[70px] flex-row-reverse items-center gap-3 rounded-xl p-2" style={{backgroundColor:colors.surface}}><View className="size-14 rounded-lg overflow-hidden" style={{backgroundColor:colors.background}}><ProductImage source={o.image_url?{uri:o.image_url}:undefined}/></View><View className="flex-1 min-w-0 gap-1"><AppText numberOfLines={2} className="text-right text-sm" style={{color:colors.text}}>{o.product_name}</AppText>{!!o.brand_name&&<AppText numberOfLines={1} className="text-right text-xs" style={{color:colors.muted}}>{o.brand_name}</AppText>}<AppText className="text-right text-sm" style={{color:colors.link,fontWeight:'700'}}>{formatCatalogPrice(o.display_price,currency)}</AppText></View><Icon name="chevron" size={16} color={colors.muted}/></Pressable>)}</View></>}
 <Button label="عرض جميع النتائج" onPress={()=>onSubmit(normalized)}/>
 </View>;
}
function SearchModalBody({value,onChange,onSubmit,client,region,currency,onOpen,categories,category,onCategory,onClose}:Omit<SearchModalProps,'open'>){
 const {colors}=useTheme(),[scope,setScope]=useState<string|null>(category),normalized=normalizeCatalogSearch(value);
 const submit=(q:string)=>{const clean=normalizeCatalogSearch(q);if(!clean)return;Keyboard.dismiss();onClose();onSubmit(clean,scope)};
 const openProduct=(o:Offer)=>{Keyboard.dismiss();onClose();onOpen(o)};
 const selectCategory=(id:string)=>{Keyboard.dismiss();onClose();onCategory(id)};
 return <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}><View accessibilityViewIsModal testID="home-search-modal" className="flex-1 w-full max-w-[640px] self-center">
 <View className="flex-row-reverse items-center gap-2 px-3 py-2" style={{backgroundColor:colors.surface}}><View className="flex-1 min-w-0"><SearchField autoFocus value={value} onChange={onChange} onSubmit={()=>submit(value)} placeholder="ابحث عن منتج…"/></View><IconButton icon="close" label="إغلاق البحث" onPress={onClose}/></View>
 {category&&<View className="flex-row-reverse items-center gap-2 px-4 py-2"><Chip label="هذا القسم" selected={scope===category} onPress={()=>setScope(category)}/><Chip label="كل المتجر" selected={scope===null} onPress={()=>setScope(null)}/></View>}
 <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" className="flex-1" contentContainerClassName="p-4 gap-4">
 {normalized?<SearchSuggestions value={value} client={client} region={region} currency={currency} category={scope} onSubmit={submit} onOpen={openProduct}/>:<><SearchHistory onSelect={submit}/>{categories.length>0&&<View className="gap-2"><SectionHeading title="تصفح حسب القسم"/><View className="flex-row-reverse flex-wrap gap-2">{categories.map(c=><Chip key={c.id} label={c.name_ar} onPress={()=>selectCategory(c.id)}/>)}</View></View>}</>}
 </ScrollView></View></SafeAreaView>;
}
export function SearchModal(props:SearchModalProps){
 const reduced=useReducedMotion();
 const close=()=>{Keyboard.dismiss();props.onClose()};
 return <Modal visible={props.open} animationType={reduced?'none':'slide'} onRequestClose={close} presentationStyle="fullScreen">{props.open&&<SearchModalBody {...props} onClose={close}/>}</Modal>;
}
