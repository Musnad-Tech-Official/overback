import type {ReactNode} from 'react';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadHomeProductSections,loadOffers,type HomeProductSection} from '@overback/api';
import {representativeOffers} from '../lib/discovery';
import type {Offer} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {ProductGrid,SectionHeading} from './store-layout';
import {Button,Notice} from './ui';
import {Skeleton} from './design-primitives';
function Shelf({client,section,region,currency,render,onBrowse}:{client:SupabaseClient;section:HomeProductSection;region:string;currency:Currency;render:(offer:Offer)=>ReactNode;onBrowse:(section:HomeProductSection)=>void}){
 const options={regionId:region,currency,category:section.category_id,search:'',sort:'new' as const,inStock:section.in_stock_only,favorites:null};
 const q=useQuery({queryKey:['catalog','home-section-offers',options],queryFn:({signal})=>loadOffers(client,options,0,signal),staleTime:30000});
 const offers=representativeOffers(q.data?.rows??[]).slice(0,6);
 if(q.isPending)return <View className="gap-2"><SectionHeading title={section.title}/><Skeleton style={{height:140}}/></View>;
 if(q.isError)return <View className="gap-2"><SectionHeading title={section.title}/><Button label="إعادة تحميل القسم" variant="outline" onPress={()=>void q.refetch()}/></View>;
 if(!offers.length)return null;
 return <View className="gap-3"><SectionHeading title={section.title} action={{label:'عرض الكل',onPress:()=>onBrowse(section)}}/><ProductGrid>{offers.map(render)}</ProductGrid></View>;
}
export function ManagedHomeSections({client,region,currency,render,onBrowse}:{client:SupabaseClient;region:string;currency:Currency;render:(offer:Offer)=>ReactNode;onBrowse:(section:HomeProductSection)=>void}){
 const q=useQuery({queryKey:['catalog','home-product-sections',region],queryFn:({signal})=>loadHomeProductSections(client,region,signal),staleTime:30000,refetchInterval:60000});
 if(q.isPending)return <Skeleton style={{height:140}}/>;
 if(q.isError)return <View className="gap-2"><Notice>تعذر تحميل أقسام المنتجات الإضافية.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></View>;
 return <View className="gap-5">{q.data?.map(s=><Shelf key={s.id+':'+s.revision} client={client} section={s} region={region} currency={currency} render={render} onBrowse={onBrowse}/>)}</View>;
}
