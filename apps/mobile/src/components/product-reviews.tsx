import {useState} from 'react';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadProductReviews,loadProductReviewSummary} from '@overback/api';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice} from './ui';
import {Skeleton} from './design-primitives';
export function ProductReviews({client,product}:{client:SupabaseClient;product:string}){
 const {colors}=useTheme(),[page,setPage]=useState(0);
 const summary=useQuery({queryKey:['product-reviews',product,'summary'],queryFn:({signal})=>loadProductReviewSummary(client,product,signal)});
 const reviews=useQuery({queryKey:['product-reviews',product,page],queryFn:()=>loadProductReviews(client,product,page)});
 const retry=()=>{void summary.refetch();void reviews.refetch()};
 return <Surface><SectionHeading title="تقييمات المشترين"/>
 {summary.isPending||reviews.isPending?<Skeleton style={{height:90}}/>:summary.isError||reviews.isError?<><Notice>تعذر تحميل التقييمات.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={retry}/></>:<>
 {summary.data&&<AppText style={{color:colors.text,fontWeight:'700',textAlign:'right',fontSize:20}}>{summary.data.count==='0'?'لا توجد تقييمات منشورة':summary.data.average+' / 5 — '+summary.data.count+' تقييم'}</AppText>}
 {reviews.data?.rows.map((r,i)=><View key={page+':'+i} style={{gap:6,borderBottomWidth:1,borderColor:colors.border,paddingVertical:12}}><AppText style={{color:colors.link,textAlign:'right',fontWeight:'700'}}>{'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+' · مشتري موثّق'}</AppText><AppText style={{color:colors.text,textAlign:'right',lineHeight:24}}>{r.body}</AppText><AppText style={{color:colors.muted,textAlign:'right'}}>{r.date}</AppText></View>)}
 {page>0&&<Button label="السابق" variant="secondary" onPress={()=>setPage(p=>p-1)}/>}
 {reviews.data?.more&&<Button label="التالي" variant="secondary" onPress={()=>setPage(p=>p+1)}/>}
 </>}
 </Surface>;
}
