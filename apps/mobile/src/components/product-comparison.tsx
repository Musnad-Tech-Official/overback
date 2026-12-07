import {View} from 'react-native';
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
import {Surface} from './store-layout';
type Compare={items:string[];toggle:(id:string)=>void;clear:()=>void};
export const useComparison=create<Compare>(set=>({items:[],toggle:id=>set(s=>({items:s.items.includes(id)?s.items.filter(i=>i!==id):s.items.length<3?[...s.items,id]:s.items})),clear:()=>set({items:[]})}));
export function ComparisonPanel({client,region,currency}:{client:SupabaseClient;region:string;currency:Currency}){
 const {colors}=useTheme(),{items,toggle,clear}=useComparison();
 const q=useQuery({queryKey:['catalog','comparison',region,currency,items],enabled:items.length>0,queryFn:async({signal})=>{const offers=await loadCartOffers(client,region,currency,items,signal);return Promise.all(offers.map(async o=>{const detail=await loadProductDetail(client,o.product_id,region,currency,signal,process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true');return {offer:o,specs:detail.details?.specifications??[],attributes:detail.attributes.find(a=>a.id===o.variant_id)}}))},staleTime:0});
 return <View style={{gap:10}}><Notice>قارن حتى ثلاثة متغيرات بالأسعار الحالية للمنطقة والعملة المختارتين.</Notice>{!items.length?<Notice>أضف منتجات من صفحة تفاصيل المنتج.</Notice>:q.isPending?<Notice>جارٍ تحميل المقارنة…</Notice>:q.isError?<Button label="إعادة المحاولة" variant="secondary" onPress={()=>void q.refetch()}/>:items.map(id=>{const row=q.data?.find(r=>r.offer.variant_id===id);return <Surface key={id}>{row?<><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{row.offer.product_name+' · '+row.offer.variant_name}</AppText><AppText style={{color:colors.link,fontWeight:'700',textAlign:'right'}}>{formatCatalogPrice(row.offer.display_price,currency)}</AppText><AppText style={{color:colors.muted,textAlign:'right'}}>{stockLabel(row.offer.in_stock)}</AppText>{variantAttributeFields.map(k=>row.attributes?.[k]?<AppText key={k} style={{color:colors.text,textAlign:'right'}}>{variantAttributeLabels[k]+': '+row.attributes[k]}</AppText>:null)}{row.specs.map((s,i)=><AppText key={i} style={{color:colors.text,textAlign:'right'}}>{s}</AppText>)}</>:<Notice>الخيار غير متاح في المنطقة والعملة الحاليتين.</Notice>}<Button label="إزالة من المقارنة" variant="secondary" onPress={()=>toggle(id)}/></Surface>})}{items.length>0&&<Button label="مسح المقارنة" variant="secondary" onPress={clear}/>}</View>;
}
