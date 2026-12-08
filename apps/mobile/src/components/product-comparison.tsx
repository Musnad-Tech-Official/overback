import {View,ScrollView} from 'react-native';
import {create} from 'zustand';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Currency} from '@overback/types';
import {loadCartOffers,loadProductDetail} from '@overback/api';
import {variantAttributeFields,variantAttributeLabels} from '@overback/validation';
import {formatCatalogPrice,stockLabel} from '../lib/catalog';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Button,Notice} from './ui';
import {ProductImage} from './commerce-primitives';
import {IconButton} from './ui';
import {comparisonSpecs} from '../lib/comparison-specs';
type Compare={items:string[];toggle:(id:string)=>void;clear:()=>void};
export const useComparison=create<Compare>(set=>({items:[],toggle:id=>set(s=>({items:s.items.includes(id)?s.items.filter(i=>i!==id):s.items.length<3?[...s.items,id]:s.items})),clear:()=>set({items:[]})}));
export function ComparisonPanel({client,region,currency}:{client:SupabaseClient;region:string;currency:Currency}){
 const {colors}=useTheme(),{items,toggle,clear}=useComparison();
 const q=useQuery({queryKey:['catalog','comparison',region,currency,items],enabled:items.length>0,queryFn:async({signal})=>{const offers=await loadCartOffers(client,region,currency,items,signal);return Promise.all(offers.map(async o=>{const detail=await loadProductDetail(client,o.product_id,region,currency,signal,process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true');return {offer:o,specs:detail.details?.specifications??[],attributes:detail.attributes.find(a=>a.id===o.variant_id)}}))},staleTime:0});
 const columns=items.map(id=>({id,row:q.data?.find(r=>r.offer.variant_id===id)}));
 const specs=comparisonSpecs(columns.map(c=>c.row?.specs??[]));
 const renderRow=(label:string,values:string[],key:string)=> <View key={key} className="flex-row-reverse" style={{borderTopWidth:1,borderColor:colors.border}}><View className="w-28 justify-center p-2" style={{backgroundColor:colors.background}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right',fontSize:12}}>{label}</AppText></View>{values.map((value,i)=><View key={columns[i]!.id} className="w-36 p-2 justify-center" style={{borderRightWidth:1,borderColor:colors.border}}><AppText style={{color:colors.text,fontSize:13,textAlign:'right',lineHeight:19}}>{value}</AppText></View>)}</View>;
 return <View className="gap-3">
 {!items.length?<Notice>أضف منتجات من صفحة تفاصيل المنتج.</Notice>:q.isPending?<Notice>جارٍ تحميل المقارنة…</Notice>:q.isError?<><Notice tone="danger">تعذر تحميل بيانات المقارنة.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></>:<>
 <AppText style={{fontSize:13,color:colors.muted,textAlign:'right'}}>الأسعار والتوفر بحسب منطقة التسوق والعملة الحالية.</AppText>
 <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled" style={{direction:'ltr'}}><View className="rounded-xl overflow-hidden" style={{borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface}}>
 <View className="flex-row-reverse">
 <View className="w-28 p-2 justify-center" style={{backgroundColor:colors.background}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>المواصفات</AppText></View>
 {columns.map(({id,row})=><View key={id} className="w-36 gap-2 p-2" style={{borderRightWidth:1,borderColor:colors.border}}>
 <View className="items-start"><IconButton icon="close" label={'إزالة '+(row?.offer.product_name??'الخيار')+' من المقارنة'} onPress={()=>toggle(id)}/></View>
 <View className="w-full aspect-square rounded-lg overflow-hidden" style={{backgroundColor:colors.background}}><ProductImage source={row?.offer.image_url?{uri:row.offer.image_url}:undefined}/></View>
 <AppText style={{color:colors.text,fontWeight:'700',fontSize:14,textAlign:'right'}}>{row?.offer.product_name??'غير متاح'}</AppText>
 {row&&<AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>{row.offer.variant_name}</AppText>}
 </View>)}</View>
 {renderRow('السعر',columns.map(c=>c.row?formatCatalogPrice(c.row.offer.display_price,currency):'—'),'price')}
 {renderRow('التوفر',columns.map(c=>c.row?stockLabel(c.row.offer.in_stock):'غير متاح'),'stock')}
 {variantAttributeFields.filter(k=>columns.some(c=>!!c.row?.attributes?.[k])).map(k=>renderRow(variantAttributeLabels[k],columns.map(c=>c.row?.attributes?.[k]??'—'),'attribute:'+k))}
 {specs.map(row=>renderRow(row.label,row.values,'spec:'+row.label))}
 </View></ScrollView>
 </>}
 {!!items.length&&<Button label="مسح المقارنة" variant="ghost" onPress={clear}/>}
 </View>;
}
