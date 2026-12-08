import {useState,useRef} from 'react';
import {View,Pressable} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadMyReviewOptions,submitProductReview} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {getAuthClient} from '../lib/auth-client';
import {Surface} from './store-layout';
import {Button,Field,Notice} from './ui';
import {Chip} from './design-primitives';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
const labels={pending:'بانتظار المراجعة',approved:'منشور',rejected:'غير منشور'} as const;
export function OrderReviews({order,userId}:{order:string;userId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),lock=useRef(false);
 const [open,setOpen]=useState(false),[product,setProduct]=useState<string|null>(null),[rating,setRating]=useState(0),[body,setBody]=useState(''),[uncertain,setUncertain]=useState(false);
 const options=useQuery({queryKey:['own-review-options',userId,order],enabled:open,queryFn:({signal})=>loadMyReviewOptions(getAuthClient(),order,signal),gcTime:0,staleTime:0});
 const submit=useMutation({mutationFn:async(input:{product:string;rating:number;body:string})=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');return submitProductReview(getAuthClient(),{order,...input})},onSuccess:async(_,input)=>{setProduct(null);setRating(0);setBody('');setUncertain(false);await Promise.all([qc.invalidateQueries({queryKey:['own-review-options',userId]}),qc.invalidateQueries({queryKey:['product-reviews',input.product]})])},onError:async()=>{setUncertain(true);await options.refetch()},onSettled:()=>{lock.current=false},gcTime:0});
 const current=options.data?.find(r=>r.product_id===product);
 return <Surface><Button label={open?'إخفاء تقييم المنتجات':'تقييم المنتجات المستلمة'} variant="secondary" disabled={submit.isPending} onPress={()=>setOpen(v=>!v)}/>
 {open&&(options.isPending?<Notice>جارٍ تحميل المنتجات…</Notice>:options.isError?<Button label="إعادة تحميل التقييمات" variant="secondary" onPress={()=>void options.refetch()}/>:<>
 {!options.data?.length&&<Notice>لا توجد منتجات مؤهلة.</Notice>}
 {options.data?.map(r=><View key={r.product_id} style={{gap:8,paddingVertical:8,borderBottomWidth:1,borderColor:colors.border}}><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>{r.product_name}</AppText>{r.status?<Notice>{'تقييمك: '+r.rating+'/5 — '+labels[r.status]}</Notice>:<Button label="أضف تقييمك" variant="secondary" disabled={!!product||submit.isPending} onPress={()=>{setProduct(r.product_id);setRating(0);setBody('');setUncertain(false)}}/>}</View>)}
 {current&&current.status===null&&<View style={{gap:10}}><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>{current.product_name}</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={n+' من 5 نجوم'} accessibilityState={{checked:rating===n,disabled:submit.isPending||uncertain}} disabled={submit.isPending||uncertain} onPress={()=>setRating(n)} className="w-11 h-11 items-center justify-center"><AppText style={{fontSize:32,color:n<=rating?colors.link:colors.muted}}>{n<=rating?'★':'☆'}</AppText></Pressable>)}</View><Field label="مراجعتك للمنتج" value={body} onChangeText={setBody} multiline maxLength={1000} editable={!submit.isPending&&!uncertain} style={{textAlign:'right',minHeight:100}}/><Notice>لا تكتب رقم هاتف أو عنوان أو معلومات شخصية. يخضع التقييم للمراجعة قبل النشر.</Notice>{uncertain&&<Notice>لم نتأكد من التسجيل. أعد إرسال التقييم نفسه أو حدّث الحالة.</Notice>}<Button label={uncertain?'إعادة إرسال التقييم':'إرسال التقييم'} busy={submit.isPending} disabled={rating<1||body.trim().length<3||options.isFetching} onPress={()=>{if(lock.current||rating<1||body.trim().length<3)return;lock.current=true;submit.mutate({product:current.product_id,rating,body:body.trim()})}}/><Button label="رجوع" variant="secondary" disabled={submit.isPending||uncertain} onPress={()=>setProduct(null)}/>{uncertain&&<Button label="تحديث الحالة" variant="secondary" busy={options.isFetching} onPress={()=>void options.refetch()}/>}</View>}
 {current?.status&&<Button label="تم" variant="secondary" onPress={()=>{setProduct(null);setUncertain(false)}}/>}
 </>)}
 </Surface>;
}
