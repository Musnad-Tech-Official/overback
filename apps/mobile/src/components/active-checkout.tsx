import {readPendingSubmission,rememberPendingSubmission,clearPendingSubmission} from '../lib/pending-checkout';
import {useEffect,useState,useRef,type ReactNode} from 'react';
import {Platform,View} from 'react-native';
import {useRouter} from 'expo-router';
import {PaymentLogo} from './payment-logo';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadActiveCheckout,findCustomerOrderByHold,loadAddresses,checkoutKeys,loadPendingCustomerTransfers,releaseCheckout,placeCodOrder,placeTransferOrder,placeLiveCouponOrder,loadPaymentDestinations,transferKeys,orderKeys} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {nativeTransferTestEnabled} from '../lib/checkout-config';
import {useCheckoutReadiness} from '../lib/use-checkout-readiness';
import {formatCatalogPrice} from '../lib/catalog';
import {useShopping} from './shopping-provider';
import {StoreLayout,Surface,SectionHeading,StickyActionBar} from './store-layout';
import {Button,Notice} from './ui';
import {loadPublicSavedPreviews} from '../lib/saved-product-preview';
import {CheckoutSteps,ChoiceCard,AmountRow,ProductImage} from './commerce-primitives';
import {ConfirmDialog,useToast} from './overlays';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
function checkoutFailure(error:unknown){
 const message=typeof error==='object'&&error!==null&&'message' in error?error.message:null;
 switch(message){
  case 'pending_transfer_limit':return 'بلغت الحد المسموح للطلبات قيد مراجعة التحويل. اختر الدفع عند الاستلام أو تابع الطلبات السابقة.';
  case 'pending_transfer_exists':return 'لديك طلب تحويل سابق بانتظار الإيصال أو المراجعة. تابعه أو اختر الدفع عند الاستلام.';
  case 'payment_destination_unavailable':return 'طريقة التحويل المختارة لم تعد متاحة لهذه المنطقة والعملة. حدّث طرق الدفع واختر طريقة أخرى.';
  case 'hold_unavailable':return 'الحجز لم يعد متاحاً. حدّث الحجز وتحقق من طلباتي قبل إنشاء حجز جديد.';
  case 'order_payment_conflict':return 'تم تسجيل طلب لهذا الحجز بطريقة دفع مختلفة. راجع طلباتي قبل المتابعة.';
  default:return 'لم نتأكد من نتيجة إرسال الطلب. حدّث الحجز وراجع طلباتي قبل إعادة الطلب.';
 }
}
const liveCouponEnabled=process.env.EXPO_PUBLIC_OVERBACK_LIVE_COUPONS_ENABLED==='true';
export function ActiveCheckout({userId,quoteContent,header}:{userId:string;quoteContent:(notice:ReactNode)=>ReactNode;header:ReactNode}){
 const router=useRouter(),qc=useQueryClient(),[completed,setCompleted]=useState<string|null>(null),[confirm,setConfirm]=useState<string|null>(null),[cancelHold,setCancelHold]=useState<string|null>(null),[destinationId,setDestinationId]=useState<string|null>(null);
 const readiness=useCheckoutReadiness(userId),shopping=useShopping(),toast=useToast();
 const {colors}=useTheme(),lock=useRef(false),[now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[]);
 const pending=useQuery({queryKey:['checkout','pending-transfers',userId],enabled:readiness.enabled,queryFn:({signal})=>loadPendingCustomerTransfers(getAuthClient(),userId,signal),staleTime:0,refetchInterval:15000,refetchIntervalInBackground:false,gcTime:0});
 const awaiting=pending.data?.find(t=>t.status==='awaiting_proof'),submitted=pending.data?.filter(t=>t.status==='submitted')??[];
 const previous=awaiting??submitted[0];
 const multiTransfer=process.env.EXPO_PUBLIC_OVERBACK_MULTI_TRANSFER_ENABLED==='true';
 const transferBlocked=!!awaiting||submitted.length>=(multiTransfer?3:1);
 const pendingNotice=previous&&transferBlocked?<View className="gap-1"><Notice tone="warning">{awaiting?'لديك طلب بانتظار إيصال الدفع. أكمله قبل طلب تحويل جديد.':'بلغت حد طلبات التحويل قيد المراجعة ('+submitted.length+'/'+(multiTransfer?3:1)+').'} {'يمكنك الدفع عند الاستلام.'}</Notice><Button icon="package" label={'متابعة الطلب #'+previous.order_id.slice(0,8)} variant="ghost" size="small" onPress={()=>router.push({pathname:'/my-shop',params:{section:'orders',target:previous.order_id}})}/></View>:null;
 const run=(fn:()=>void)=>{if(lock.current)return;lock.current=true;fn()};
 const q=useQuery({queryKey:orderKeys.hold(userId),queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal,liveCouponEnabled?userId:undefined),staleTime:0,gcTime:0});
 const transferEnabled=readiness.enabled&&(Platform.OS==='web'||nativeTransferTestEnabled);
 const destinations=useQuery({queryKey:transferKeys.destinations(userId,q.data?.quote.region_id??'',q.data?.quote.currency??'YER'),enabled:transferEnabled&&!!q.data,queryFn:({signal})=>loadPaymentDestinations(getAuthClient(),q.data!.quote.region_id,q.data!.quote.currency,signal),staleTime:0,gcTime:0});
 const refresh=async()=>{await Promise.all([qc.invalidateQueries({queryKey:['checkout','pending-transfers',userId]}),qc.invalidateQueries({queryKey:orderKeys.hold(userId)}),qc.invalidateQueries({queryKey:['catalog']}),qc.invalidateQueries({queryKey:orderKeys.own(userId)})]);};
 const release=useMutation({mutationFn:(id:string)=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');return releaseCheckout(getAuthClient(),id)},onSuccess:async()=>{setConfirm(null);setCancelHold(null);await refresh()},onSettled:()=>{lock.current=false},gcTime:0});
 const finishOrder=async({id,lines}:{id:string;lines:NonNullable<typeof q.data>['quote']['lines']})=>{
  setCompleted(id);setConfirm(null);setDestinationId(null);
  if(useAuthStore.getState().session?.user.id===userId){router.replace({pathname:'/checkout-result',params:{order:id}});try{await shopping.removePurchased(lines)}catch{if(useAuthStore.getState().session?.user.id===userId)toast({message:'تم إنشاء الطلب. تعذر تأكيد تحديث السلة؛ راجعها قبل الشراء مرة أخرى.',tone:'warning'})}}
  await refresh();
 };
 const recoveryKey=['checkout','restart-recovery',userId] as const;
 const recovery=useQuery({queryKey:recoveryKey,queryFn:async({signal})=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');const hold=await readPendingSubmission(userId);const order=hold?await findCustomerOrderByHold(getAuthClient(),userId,hold,signal):null;return {hold,order}},networkMode:'always',retry:false,staleTime:Infinity,gcTime:0,refetchOnWindowFocus:false});
 const [recoveryBusy,setRecoveryBusy]=useState(false);
 const acknowledgeRecovery=async()=>{if(lock.current||!recovery.data?.hold||useAuthStore.getState().session?.user.id!==userId)return;lock.current=true;setRecoveryBusy(true);try{const result=await recovery.refetch();if(result.isError||!result.data?.hold||useAuthStore.getState().session?.user.id!==userId)throw Error('recovery uncertain');if(result.data.order){router.replace({pathname:'/checkout-result',params:{order:result.data.order}})}else{const active=await q.refetch();if(active.isError||useAuthStore.getState().session?.user.id!==userId)throw Error('hold uncertain');}if(useAuthStore.getState().session?.user.id!==userId)return;await clearPendingSubmission(userId,result.data.hold);qc.setQueryData(recoveryKey,{hold:null,order:null})}catch{toast({message:'تعذر التحقق من العملية السابقة. حاول مجدداً.',tone:'warning'})}finally{lock.current=false;setRecoveryBusy(false)}};
 const place=useMutation({mutationFn:async({h,destination}:{h:NonNullable<typeof q.data>;destination:string|null})=>{if(!readiness.enabled||useAuthStore.getState().session?.user.id!==userId||(destination&&!transferEnabled))throw Error('checkout unavailable');await rememberPendingSubmission(userId,h.hold_id);if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed');return {id:h.coupon?await placeLiveCouponOrder(getAuthClient(),userId,h.hold_id,destination,h.quote):destination?await placeTransferOrder(getAuthClient(),h.hold_id,destination):await placeCodOrder(getAuthClient(),h.hold_id),lines:h.quote.lines}},onSuccess:async(result,{h})=>{await finishOrder(result);await clearPendingSubmission(userId,h.hold_id).catch(()=>{})},onError:async(_error,{h})=>{if(useAuthStore.getState().session?.user.id!==userId)return;try{const id=await qc.fetchQuery({queryKey:['checkout','recover-order',userId,h.hold_id],queryFn:({signal})=>findCustomerOrderByHold(getAuthClient(),userId,h.hold_id,signal),staleTime:0,gcTime:0,retry:false,networkMode:'always'});if(id&&useAuthStore.getState().session?.user.id===userId){await finishOrder({id,lines:h.quote.lines});await clearPendingSubmission(userId,h.hold_id).catch(()=>{})}}catch{/* remain uncertain; require explicit reconciliation before retry */}},onSettled:()=>{lock.current=false},gcTime:0});
 const h=q.data,busy=release.isPending||place.isPending||recoveryBusy,chosen=destinations.data?.find(d=>d.id===destinationId);
 // Do not discard an uncertain submission when switching payment methods.
 const recoverAttempt=async(changePayment=false)=>{
  if(lock.current||useAuthStore.getState().session?.user.id!==userId)return;
  lock.current=true;setRecoveryBusy(true);
  try{
   const attempt=place.variables;
   if(place.isError&&attempt){
    const id=await qc.fetchQuery({queryKey:['checkout','recover-order',userId,attempt.h.hold_id],queryFn:({signal})=>findCustomerOrderByHold(getAuthClient(),userId,attempt.h.hold_id,signal),staleTime:0,gcTime:0,retry:false,networkMode:'always'});
    if(useAuthStore.getState().session?.user.id!==userId)return;
    if(id){await finishOrder({id,lines:attempt.h.quote.lines});await clearPendingSubmission(userId,attempt.h.hold_id);return}
    const next=await q.refetch();
    if(next.isError||next.data?.hold_id!==attempt.h.hold_id||useAuthStore.getState().session?.user.id!==userId)throw Error('hold uncertain');
    // A successful read of the same still-active hold is required before clearing its recovery marker.
    await clearPendingSubmission(userId,attempt.h.hold_id);
    if(useAuthStore.getState().session?.user.id!==userId)return;
    qc.setQueryData(recoveryKey,{hold:null,order:null});
   }else{
    const next=await q.refetch();if(next.isError)throw Error('hold uncertain');
   }
   if(useAuthStore.getState().session?.user.id!==userId)return;
   await refresh();
   if(useAuthStore.getState().session?.user.id!==userId)return;
   if(changePayment){setConfirm(null);setDestinationId(null);}
   else if(transferEnabled&&destinationId){const updated=await destinations.refetch();if(updated.isError)throw Error('payment destinations unavailable');}
   place.reset();release.reset();
  }catch{if(useAuthStore.getState().session?.user.id===userId)toast({message:'تعذر التحقق من العملية السابقة. أعد المحاولة قبل إرسال طلب جديد.',tone:'warning'})}
  finally{lock.current=false;setRecoveryBusy(false)}
 };
 const reviewAddresses=useQuery({queryKey:checkoutKeys.addresses(userId,h?.quote.region_id??''),enabled:!!h&&confirm===h.hold_id,queryFn:({signal})=>loadAddresses(getAuthClient(),userId,h!.quote.region_id,signal),staleTime:0,gcTime:0});
 const reviewItems=useQuery({queryKey:['catalog','checkout-review',userId,h?.hold_id],enabled:!!h&&confirm===h.hold_id,queryFn:({signal})=>loadPublicSavedPreviews(getAuthClient(),h!.quote.lines.map(l=>l.variant_id),signal),staleTime:0,gcTime:0});
 const reviewAddress=reviewAddresses.data?.addresses.find(a=>a.id===h?.quote.address_id&&reviewAddresses.data?.areas.some(area=>area.id===a.area_id));
 const seconds=h?Math.max(0,Math.ceil((Date.parse(h.expires_at)-now)/1000)):0;
 const expired=!!h&&(!Number.isFinite(seconds)||seconds<=0);
 const countdown=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 const paymentConfirm=confirm===h?.hold_id;
 useEffect(()=>{if(!h||paymentConfirm||busy||expired||!readiness.enabled||!destinations.isSuccess||destinations.data?.length||place.isError||!transferEnabled)return;setDestinationId(null);setConfirm(h.hold_id)},[h?.hold_id,paymentConfirm,busy,expired,readiness.enabled,destinations.isSuccess,destinations.data?.length,place.isError,transferEnabled]);
 if(!place.isPending&&!completed&&(recovery.isPending||recovery.isError||recovery.data?.hold))return <StoreLayout header={header}><Surface>{recovery.isPending?<Notice>جارٍ التحقق من عملية الشراء السابقة…</Notice>:recovery.isError?<><Notice tone="warning">تعذر التحقق من العملية السابقة. لن يبدأ طلب جديد قبل التحقق.</Notice><Button label="إعادة التحقق" onPress={()=>void recovery.refetch()}/></>:<><Notice tone="warning">{recovery.data?.order?'تم العثور على طلبك السابق. راجع السلة قبل شراء جديد؛ لم نخصم منها مرة أخرى تلقائياً.':'يوجد إرسال سابق غير مؤكد. تحقق من حالة الطلب والحجز قبل متابعة الشراء.'}</Notice><Button label={recovery.data?.order?'عرض الطلب السابق':'التحقق والمتابعة'} busy={recoveryBusy} onPress={()=>void acknowledgeRecovery()}/></>}</Surface></StoreLayout>;
 if(q.isPending)return <StoreLayout header={header}><Surface><Notice>{q.fetchStatus==='paused'?'لا يوجد اتصال. تحقق من الإنترنت ثم أعد المحاولة.':'جارٍ التحقق من الحجز…'}</Notice>{q.fetchStatus==='paused'&&<Button label="إعادة المحاولة" variant="secondary" onPress={()=>void q.refetch()}/>}</Surface></StoreLayout>;
 if(q.isError)return <StoreLayout header={header}><Surface><Notice>تعذر التحقق من الحجز. أعد المحاولة قبل إنشاء طلب آخر.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void q.refetch()}/></Surface></StoreLayout>;
 if(!h&&!completed&&!place.isError&&!release.isError)return <>{quoteContent(null)}</>;
 const footer=h&&paymentConfirm&&!completed&&readiness.enabled&&!expired?<StickyActionBar><AmountRow label="الإجمالي" value={formatCatalogPrice(h.quote.total_display,h.quote.currency)} total/><Button label="تأكيد الطلب" busy={busy} disabled={expired||!reviewAddress||reviewAddresses.isFetching||place.isError||q.isFetching||q.fetchStatus==='paused'||!!destinationId&&(!chosen||destinations.isFetching||destinations.isError||transferBlocked||!pending.isSuccess||pending.isFetching)} onPress={()=>run(()=>place.mutate({h,destination:destinationId}))}/></StickyActionBar>:undefined;
 return <StoreLayout header={header} footer={footer}><View className="gap-3">{h&&<CheckoutSteps phase={paymentConfirm?3:2}/>} <View className="gap-3 rounded-2xl p-4" style={{backgroundColor:colors.surface}}><View className="flex-row-reverse items-center gap-2"><Icon name="wallet" size={22} color={colors.link}/><SectionHeading title={h?paymentConfirm?'تأكيد الطلب':'طريقة الدفع':'حالة الطلب'}/></View>
 {completed&&<Button label="متابعة الطلب والدفع" onPress={()=>router.replace({pathname:'/checkout-result',params:{order:completed}})}/>}
 {place.isError&&<><Notice tone="warning">{checkoutFailure(place.error)}</Notice><Button label="مراجعة طلباتي" variant="secondary" disabled={busy} onPress={()=>router.push({pathname:'/my-shop',params:{section:'orders'}})}/>{!h&&<Button label="العودة إلى السلة" variant="outline" onPress={()=>router.replace('/cart')}/>}</>}
 {release.isError&&<Notice>تعذر تأكيد إلغاء الحجز. حدّث الحالة.</Notice>}
 {h&&<>{readiness.message&&<Notice>{readiness.message}</Notice>}{readiness.state==='failed'&&<Button label="إعادة التحقق من توفر الشراء" variant="secondary" onPress={()=>void readiness.refetch()}/>}<View className="gap-3 p-3 rounded-xl" style={{backgroundColor:colors.background}}><AmountRow label="المنتجات" value={formatCatalogPrice(h.quote.products_display,h.quote.currency)}/><AmountRow label="التوصيل" value={formatCatalogPrice(h.quote.delivery_display,h.quote.currency)}/>{h.coupon&&<Notice>{`تم تطبيق الكوبون ${h.coupon.code}. السعر قبل الخصم: ${formatCatalogPrice(h.coupon.base_quote.total_display,h.quote.currency)}`}</Notice>}<AmountRow label="إجمالي الطلب" value={formatCatalogPrice(h.quote.total_display,h.quote.currency)} total/><AppText style={{color:colors.muted,textAlign:'right',fontSize:13}}>{expired?'انتهت مدة تثبيت السعر والتوفر':'السعر والكميات محفوظة مؤقتاً · '+countdown}</AppText></View>
 {expired&&<Notice tone="warning">انتهت مهلة الحجز. ألغِ الحجز القديم وأعد مراجعة الأسعار والكميات قبل المتابعة.</Notice>}{readiness.enabled&&!expired&&<>{confirm===h.hold_id?<><AppText style={{color:colors.text,fontSize:14,textAlign:'right',lineHeight:21}}>{destinationId?'في الخطوة التالية ستظهر بيانات التحويل ورفع الإيصال مباشرة. هذه نسخة اختبارية؛ لا تحول أموالاً حقيقية.':'ستدفع قيمة الطلب عند الاستلام.'}</AppText>{destinationId&&transferBlocked&&pendingNotice}{chosen&&<ChoiceCard title={chosen.provider} description={chosen.beneficiary+' · '+chosen.currency_code} leading={<PaymentLogo path={chosen.logo_path} provider={chosen.provider}/>} selected readOnly onPress={()=>{}}/>}<Surface><SectionHeading title="عنوان التوصيل"/>{reviewAddress?<><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>{reviewAddress.recipient}</AppText><AppText className="text-right text-sm" style={{color:colors.muted}}>{(reviewAddresses.data?.areas.find(a=>a.id===reviewAddress.area_id)?.name_ar??'')+' — '+reviewAddress.details}</AppText></>:<Notice>{reviewAddresses.isFetching?'جارٍ تحميل العنوان…':'تعذر عرض العنوان. أعد التحقق قبل تأكيد الطلب.'}</Notice>}{!reviewAddress&&!reviewAddresses.isFetching&&<Button label="إعادة التحقق من العنوان" variant="outline" onPress={()=>void reviewAddresses.refetch()}/>}</Surface><Surface><SectionHeading title={'المنتجات ('+h.quote.lines.length+')'}/>{h.quote.lines.map(line=>{const p=reviewItems.data?.find(v=>v.id===line.variant_id);return <View key={line.variant_id} className="flex-row-reverse items-center gap-2"><View className="size-12 rounded-lg overflow-hidden" style={{backgroundColor:colors.background}}><ProductImage source={p?.image?{uri:p.image}:undefined}/></View><View className="flex-1 min-w-0"><AppText className="text-right text-sm" style={{color:colors.text}}>{p?.name??('خيار '+line.variant_id.slice(0,8))}</AppText><AppText className="text-right text-xs" style={{color:colors.muted}}>{(p?.variant??'')+' × '+line.quantity+' · '+formatCatalogPrice(line.unit_display,h.quote.currency)+' للقطعة'}</AppText></View></View>})}{reviewItems.isError&&<Button label="إعادة تحميل أسماء المنتجات" variant="ghost" onPress={()=>void reviewItems.refetch()}/>}</Surface><Button label="تغيير طريقة الدفع" variant="ghost" disabled={busy} onPress={()=>{if(place.isError){void recoverAttempt(true);return}setConfirm(null);setDestinationId(null)}}/></>:<><SectionHeading title="اختر طريقة الدفع"/><ChoiceCard title="الدفع عند الاستلام" description="ادفع قيمة الطلب عند استلامه" leading={<Icon name="wallet" color={colors.link} size={24}/>} disabled={busy||q.isFetching} onPress={()=>{setDestinationId(null);setConfirm(h.hold_id)}}/>{transferEnabled&&!!destinations.data?.length&&pendingNotice}{transferEnabled&&destinations.data?.map(d=><ChoiceCard key={d.id} title={d.provider} description={d.beneficiary+' · '+d.currency_code} leading={<PaymentLogo path={d.logo_path} provider={d.provider}/>} disabled={busy||q.isFetching||destinations.isFetching||destinations.isError||transferBlocked||!pending.isSuccess||pending.isFetching} onPress={()=>{setDestinationId(d.id);setConfirm(h.hold_id)}}/>)}{transferEnabled&&destinations.isPending&&<Notice>جارٍ تحميل طرق التحويل…</Notice>}{transferEnabled&&pending.isError&&<Button label="إعادة التحقق من التحويلات السابقة" variant="secondary" onPress={()=>void pending.refetch()}/>}{transferEnabled&&destinations.isError&&<Button label="تحديث طرق التحويل" variant="secondary" onPress={()=>void destinations.refetch()}/>}</>}</>}
 <Button label="تعديل العنوان أو الكوبون" variant="ghost" busy={busy} disabled={q.isFetching} onPress={()=>setCancelHold(h.hold_id)}/><ConfirmDialog open={cancelHold===h.hold_id} title="تعديل تفاصيل الشراء" message="سيتم تحرير الكميات المحجوزة وإعادة مراجعة السعر والتوفر. تبقى المنتجات في السلة." danger confirmLabel="إلغاء الحجز" busy={busy} onClose={()=>setCancelHold(null)} onConfirm={()=>{if(!q.isFetching&&cancelHold===h.hold_id)run(()=>release.mutate(h.hold_id))}}/></>}
 {(place.isError||release.isError||q.isFetching)&&<Button label="تحديث الحجز" variant="outline" disabled={busy||q.isFetching} onPress={()=>void recoverAttempt()}/>}
 </View></View></StoreLayout>;
}
