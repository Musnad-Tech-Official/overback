import type {ReactNode} from 'react';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadHomeProductSections,loadOffers,loadHomeManualOffers,loadNewArrivalOffers,loadHomeBestsellers,loadHomePriceReductions,type HomeProductSection} from '@overback/api';
import {representativeOffers} from '../lib/discovery';
import type {Offer} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {ProductGrid,SectionHeading} from './store-layout';
import {HomeProductRail} from './home-discovery';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Button,Notice} from './ui';
import {Skeleton} from './design-primitives';
function Shelf({client,section,region,currency,render,onBrowse,extended,signalsEnabled}:{client:SupabaseClient;section:HomeProductSection;region:string;currency:Currency;render:(offer:Offer)=>ReactNode;onBrowse:(section:HomeProductSection)=>void;extended:boolean;signalsEnabled:boolean}){
 const {colors}=useTheme();
 const source=section.source_kind??'category';
 const options={regionId:region,currency,category:section.category_id,search:'',sort:'new' as const,inStock:section.in_stock_only,favorites:null};
 const enabled=source==='category'?!!section.category_id:extended&&(source!=='bestsellers'&&source!=='discounts'||signalsEnabled)&&(source!=='discounts'||currency==='YER');
 const q=useQuery({queryKey:['catalog','home-section-offers',section.id,section.revision,source,options],enabled,queryFn:async({signal})=>{
  switch(source){
   case 'manual':return loadHomeManualOffers(client,region,currency,section.product_ids??[],section.in_stock_only,signal);
   case 'new':return loadNewArrivalOffers(client,region,currency,signal);
   case 'bestsellers':return loadHomeBestsellers(client,region,currency,signal);
   case 'discounts':return (await loadHomePriceReductions(client,region,signal)).map(row=>row.offer);
   default:return (await loadOffers(client,options,0,signal)).rows;
  }
 },staleTime:30000});
 const offers=representativeOffers(q.data??[]).slice(0,extended?section.item_limit??6:6);
 if(!enabled)return null;
 if(q.isPending)return <View className="gap-2"><SectionHeading title={section.title}/><Skeleton style={{height:140}}/></View>;
 if(q.isError)return <View className="gap-2"><SectionHeading title={section.title}/><Button label="إعادة تحميل القسم" variant="outline" onPress={()=>void q.refetch()}/></View>;
 if(!offers.length)return null;
 return <View className="gap-2"><SectionHeading title={section.title} action={source==='category'?{label:'عرض الكل',onPress:()=>onBrowse(section)}:undefined}/>{extended&&!!section.subtitle&&<AppText className="text-sm text-right" style={{color:colors.muted}}>{section.subtitle}</AppText>}{extended&&section.layout==='rail'?<HomeProductRail>{offers.map(render)}</HomeProductRail>:<ProductGrid>{offers.map(render)}</ProductGrid>}</View>;
}
export function ManagedHomeSections({client,region,currency,render,onBrowse,extended=false,signalsEnabled=false}:{client:SupabaseClient;region:string;currency:Currency;render:(offer:Offer)=>ReactNode;onBrowse:(section:HomeProductSection)=>void;extended?:boolean;signalsEnabled?:boolean}){
 const q=useQuery({queryKey:['catalog','home-product-sections',region],queryFn:({signal})=>loadHomeProductSections(client,region,signal),staleTime:30000,refetchInterval:60000});
 if(q.isPending)return <Skeleton style={{height:140}}/>;
 if(q.isError)return <View className="gap-2"><Notice>تعذر تحميل أقسام المنتجات الإضافية.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></View>;
 return <View className="gap-5">{q.data?.map(s=><Shelf key={s.id+':'+s.revision} client={client} section={s} region={region} currency={currency} render={render} onBrowse={onBrowse} extended={extended} signalsEnabled={signalsEnabled}/>)}</View>;
}
