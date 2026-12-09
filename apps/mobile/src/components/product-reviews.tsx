import {useState} from 'react';
import {View} from 'react-native';
import {useQuery,useInfiniteQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadProductReviews,loadProductReviewSummary} from '@overback/api';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice} from './ui';
import {Skeleton} from './design-primitives';
import {BottomSheet} from './overlays';
type Bucket={rating:number;count:string};
export function ProductReviews({client,product,buckets}:{client:SupabaseClient;product:string;buckets?:Bucket[]}){
 const {colors}=useTheme(),[open,setOpen]=useState(false);
 const summary=useQuery({queryKey:['product-reviews',product,'summary'],queryFn:({signal})=>loadProductReviewSummary(client,product,signal)});
 const reviews=useInfiniteQuery({queryKey:['product-reviews',product,'pages'],initialPageParam:0,queryFn:({signal,pageParam})=>loadProductReviews(client,product,pageParam,signal),getNextPageParam:(last,pages)=>last.more&&pages.length<=1000?pages.length:undefined,enabled:open&&summary.isSuccess&&summary.data.count!=='0'});
 const total=Number(summary.data?.count??0),histogram=total>0&&buckets?.length===5&&buckets.reduce((n,b)=>n+Number(b.count),0)===total?[...buckets].sort((a,b)=>b.rating-a.rating):null;
 const average=Number(summary.data?.average??0);
 return <Surface><SectionHeading title="تقييمات المشترين"/>
 {summary.isPending?<Skeleton style={{height:70}}/>:summary.isError?<><Notice>تعذر تحميل التقييمات.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void summary.refetch()}/></>:!total?<AppText className="text-sm text-right leading-[22px]" style={{color:colors.muted}}>لا توجد تقييمات منشورة حتى الآن.</AppText>:<>
 <View className="flex-row-reverse items-center gap-4">
 <View className="items-center gap-1"><AppText className="text-[32px] leading-[40px]" style={{color:colors.text,fontWeight:'700'}}>{summary.data.average}</AppText><AppText className="text-sm" style={{color:colors.warning}}>{'★'.repeat(Math.round(average))+'☆'.repeat(5-Math.round(average))}</AppText><AppText className="text-xs" style={{color:colors.muted}}>{summary.data.count+' تقييم'}</AppText></View>
 {histogram&&<View className="flex-1 gap-1">{histogram.map(b=><View key={b.rating} className="flex-row-reverse items-center gap-2"><AppText className="text-xs" style={{color:colors.muted}}>{b.rating} ★</AppText><View className="flex-1 h-1.5 rounded-full overflow-hidden" style={{backgroundColor:colors.border}}><View className="h-full rounded-full" style={{backgroundColor:colors.warning,width:(Math.min(100,Number(b.count)/total*100)+'%') as `${number}%`}}/></View></View>)}</View>}
 </View><Button label="عرض جميع التقييمات" variant="ghost" onPress={()=>setOpen(true)}/>
 </>}
 <BottomSheet open={open} title="تقييمات المشترين" onClose={()=>setOpen(false)}>
 {reviews.isPending?<Skeleton style={{height:90}}/>:reviews.isError?<><Notice>تعذر تحميل التقييمات.</Notice><Button label="إعادة المحاولة" onPress={()=>void reviews.refetch()}/></>:reviews.data?.pages.flatMap((page,p)=>page.rows.map((r,i)=><View key={p+':'+i} className="gap-1.5 border-b py-3" style={{borderColor:colors.border}}><AppText className="text-sm text-right" style={{color:colors.warning,fontWeight:'700'}}>{'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+' · مشتري موثّق'}</AppText><AppText className="text-sm text-right leading-[24px]" style={{color:colors.text}}>{r.body}</AppText><AppText className="text-xs text-right" style={{color:colors.muted}}>{r.date}</AppText></View>))}
 {reviews.hasNextPage&&<Button label="عرض المزيد" variant="secondary" busy={reviews.isFetchingNextPage} disabled={reviews.isFetchingNextPage} onPress={()=>void reviews.fetchNextPage()}/>}
 </BottomSheet>
 </Surface>;
}
