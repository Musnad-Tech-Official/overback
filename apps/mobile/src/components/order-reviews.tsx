import {useState,useRef} from 'react';
import {View,Pressable} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadMyReviewOptions,loadMyReviewOptionsV2,submitProductReview,changeOwnReview} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {getAuthClient} from '../lib/auth-client';
import {Surface} from './store-layout';
import {Button,Field,Notice} from './ui';
import {ConfirmDialog} from './overlays';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
const labels={pending:'بانتظار المراجعة',approved:'منشور',rejected:'غير منشور'} as const;
const enabled=process.env.EXPO_PUBLIC_OVERBACK_REVIEW_CONTROLS_ENABLED==='true';
const uuid=()=>globalThis.crypto?.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=Math.floor(Math.random()*16);return(c==='x'?n:(n&3)|8).toString(16)});
type Existing={review_id:string;revision:string};
type Draft={product:string;existing?:Existing;rating:number;body:string};
type Action={kind:'submit';draft:Draft}|{kind:'edit'|'withdraw';draft:Draft;operation:string};
export function OrderReviews({order,userId}:{order:string;userId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),lock=useRef(false);
 const [open,setOpen]=useState(false),[draft,setDraft]=useState<Draft|null>(null),[confirm,setConfirm]=useState<Draft|null>(null),[uncertain,setUncertain]=useState<Action|null>(null);
 const own=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const key=['own-review-options',userId,order,enabled] as const;
 const options=useQuery({queryKey:key,enabled:open,queryFn:async({signal})=>{own();const rows=enabled?await loadMyReviewOptionsV2(getAuthClient(),userId,order,signal):(await loadMyReviewOptions(getAuthClient(),order,signal)).map(r=>({...r,review_id:null,revision:null,body:null,withdrawn:false}));own();return rows},gcTime:0,staleTime:0});
 const change=useMutation({mutationFn:async(action:Action)=>{own();const d=action.draft;if(action.kind==='submit')return submitProductReview(getAuthClient(),{order,product:d.product,rating:d.rating,body:d.body});if(!enabled||!d.existing)throw Error('review controls unavailable');const payload={userId,reviewId:d.existing.review_id,expected:d.existing.revision,operation:action.operation};return changeOwnReview(getAuthClient(),action.kind==='edit'?{...payload,action:'edit',rating:d.rating,body:d.body}:{...payload,action:'withdraw'})},onSuccess:async(_,action)=>{own();setDraft(null);setConfirm(null);setUncertain(null);await Promise.all([qc.invalidateQueries({queryKey:['own-review-options',userId]}),qc.invalidateQueries({queryKey:['product-reviews',action.draft.product]})])},onError:async(_,action)=>{if(useAuthStore.getState().session?.user.id!==userId)return;setUncertain(action);setConfirm(null);await options.refetch()},onSettled:()=>{lock.current=false},gcTime:0});
 const run=(action:Action)=>{if(lock.current||change.isPending)return;lock.current=true;change.mutate(action)};
 const current=options.data?.find(r=>r.product_id===draft?.product);
 const busy=change.isPending||!!uncertain;
 return <Surface><Button label={open?'إخفاء تقييم المنتجات':'تقييم المنتجات المستلمة'} variant="secondary" disabled={busy} onPress={()=>setOpen(v=>!v)}/>
 {open&&(options.isPending?<Notice>جارٍ تحميل المنتجات…</Notice>:options.isError?<Button label="إعادة تحميل التقييمات" variant="secondary" onPress={()=>void options.refetch()}/>:<>
 {!options.data?.length&&<Notice>لا توجد منتجات مؤهلة.</Notice>}
 {options.data?.map(r=>{const existing=r.review_id&&r.revision?{review_id:r.review_id,revision:r.revision}:undefined;const input={product:r.product_id,existing,rating:r.rating??0,body:r.body??''};return <View key={r.product_id} className="gap-2 py-3" style={{borderBottomWidth:1,borderColor:colors.border}}><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>{r.product_name}</AppText>{r.status?<><Notice>{r.withdrawn?'تم سحب تقييمك':'تقييمك: '+r.rating+'/5 — '+labels[r.status]}</Notice>{enabled&&existing&&<>{!r.withdrawn&&<AppText style={{color:colors.text,textAlign:'right'}}>{r.body}</AppText>}<View className="flex-row-reverse flex-wrap gap-2"><Button label={r.withdrawn?'إعادة كتابة التقييم':'تعديل التقييم'} variant="outline" disabled={!!draft||busy||options.isFetching} onPress={()=>{change.reset();setDraft(input)}}/>{!r.withdrawn&&<Button label="سحب التقييم" variant="ghost" disabled={!!draft||busy||options.isFetching} onPress={()=>setConfirm(input)}/>}</View></>}</>:<Button label="أضف تقييمك" variant="secondary" disabled={!!draft||busy} onPress={()=>{change.reset();setDraft(input)}}/>}</View>})}
 {current&&draft&&!uncertain&&<View className="gap-3"><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>{current.product_name}</AppText><View className="flex-row-reverse flex-wrap gap-2">{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="radio" accessibilityLabel={n+' من 5 نجوم'} accessibilityState={{checked:draft.rating===n,disabled:busy}} disabled={busy} onPress={()=>setDraft({...draft,rating:n})} className="w-11 h-11 items-center justify-center"><AppText style={{fontSize:32,color:n<=draft.rating?colors.link:colors.muted}}>{n<=draft.rating?'★':'☆'}</AppText></Pressable>)}</View><Field label="مراجعتك للمنتج" value={draft.body} onChangeText={body=>setDraft({...draft,body})} multiline maxLength={1000} editable={!busy} style={{textAlign:'right',minHeight:100}}/><Notice>لا تكتب بيانات شخصية. {draft.existing?'سيختفي التقييم السابق حتى تتم مراجعة التعديل.':'يخضع التقييم للمراجعة قبل النشر.'}</Notice><Button label={draft.existing?'حفظ التعديل':'إرسال التقييم'} busy={change.isPending} disabled={draft.rating<1||draft.body.trim().length<3||options.isFetching} onPress={()=>run(draft.existing?{kind:'edit',draft,operation:uuid()}:{kind:'submit',draft})}/><Button label="إلغاء" variant="secondary" disabled={busy} onPress={()=>setDraft(null)}/></View>}
 </>)}
 {uncertain&&<><Notice tone="warning">لم نتأكد من حفظ العملية. أعد إرسالها كما هي أو اعتمد الحالة المحفوظة على الخادم.</Notice><Button label="إعادة إرسال العملية" busy={change.isPending} disabled={options.isFetching} onPress={()=>run(uncertain)}/><Button label="اعتماد الحالة المحفوظة" variant="secondary" disabled={change.isPending} busy={options.isFetching} onPress={async()=>{const r=await options.refetch();if(r.isSuccess){setUncertain(null);setDraft(null);change.reset();}}}/></>}
 <ConfirmDialog open={!!confirm} title="سحب التقييم" message="سيختفي تقييمك من صفحة المنتج. يمكنك كتابة تقييم جديد يخضع للمراجعة. يبقى السجل الإداري محفوظاً." confirmLabel="سحب" danger busy={change.isPending} onClose={()=>setConfirm(null)} onConfirm={()=>{if(confirm)run({kind:'withdraw',draft:confirm,operation:uuid()})}}/>
 </Surface>;
}
