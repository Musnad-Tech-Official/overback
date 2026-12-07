import {useState} from 'react';
import {Platform,View} from 'react-native';
import {PaymentLogo} from './payment-logo';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadActiveCheckout,releaseCheckout,placeCodOrder,placeTransferOrder,loadPaymentDestinations,transferKeys,orderKeys} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {checkoutTestEnabled,nativeTransferTestEnabled} from '../lib/checkout-config';
import {formatCatalogPrice} from '../lib/catalog';
import {useCartState,hydrateCart} from '../state/cart-state';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice} from './ui';
export function ActiveCheckout({userId}:{userId:string}){
 const qc=useQueryClient(),[completed,setCompleted]=useState<string|null>(null),[confirm,setConfirm]=useState(false),[destinationId,setDestinationId]=useState<string|null>(null);
 const q=useQuery({queryKey:orderKeys.hold(userId),queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal),staleTime:0,gcTime:0});
 const transferEnabled=checkoutTestEnabled&&(Platform.OS==='web'||nativeTransferTestEnabled);
 const destinations=useQuery({queryKey:transferKeys.destinations(userId,q.data?.quote.region_id??'',q.data?.quote.currency??'YER'),enabled:transferEnabled&&!!q.data,queryFn:({signal})=>loadPaymentDestinations(getAuthClient(),q.data!.quote.region_id,q.data!.quote.currency,signal),staleTime:0,gcTime:0});
 const refresh=async()=>{await Promise.all([qc.invalidateQueries({queryKey:orderKeys.hold(userId)}),qc.invalidateQueries({queryKey:['catalog']}),qc.invalidateQueries({queryKey:orderKeys.own(userId)})]);};
 const release=useMutation({mutationFn:(id:string)=>releaseCheckout(getAuthClient(),id),onSuccess:async()=>{setConfirm(false);await refresh()},gcTime:0});
 const place=useMutation({mutationFn:async({h,destination}:{h:NonNullable<typeof q.data>;destination:string|null})=>{if(!checkoutTestEnabled||useAuthStore.getState().session?.user.id!==userId||(destination&&!transferEnabled))throw Error('checkout unavailable');return {id:destination?await placeTransferOrder(getAuthClient(),h.hold_id,destination):await placeCodOrder(getAuthClient(),h.hold_id),lines:h.quote.lines}},onSuccess:async({id,lines})=>{
  setCompleted(id);setConfirm(false);setDestinationId(null);
  await hydrateCart();
  if(useAuthStore.getState().session?.user.id===userId){
   for(const line of lines){const state=useCartState.getState();const existing=state.lines.find(l=>l.variantId===line.variant_id);if(existing&&existing.quantity===line.quantity)state.setQuantity(line.variant_id,0);}
  }
  await refresh();
 },gcTime:0});
 const h=q.data,busy=release.isPending||place.isPending,chosen=destinations.data?.find(d=>d.id===destinationId);
 if(q.isPending)return <Notice>جارٍ التحقق من الحجز…</Notice>;
 if(q.isError)return <Surface><Notice>تعذر التحقق من الحجز. أعد المحاولة قبل إنشاء طلب آخر.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void q.refetch()}/></Surface>;
 if(!h&&!completed&&!place.isError&&!release.isError)return null;
 return <Surface><SectionHeading title="الحجز والطلب"/>
 {completed&&<Notice>تم إنشاء الطلب بنجاح. يمكنك متابعته من طلباتي.</Notice>}
 {place.isError&&<Notice>لم نتأكد من نتيجة إرسال الطلب. حدّث الحجز وراجع طلباتي قبل إعادة الطلب.</Notice>}
 {release.isError&&<Notice>تعذر تأكيد إلغاء الحجز. حدّث الحالة.</Notice>}
 {h&&<><Notice>{'الإجمالي المحجوز: '+formatCatalogPrice(h.quote.total_display,h.quote.currency)+'\nعدد البنود: '+h.quote.lines.length+'\nينتهي الحجز: '+new Date(h.expires_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</Notice>
 {checkoutTestEnabled&&<>{confirm?<><Notice>{destinationId?'إنشاء طلب تحويل يدوي. ستجد تعليمات التحويل والإيصال في طلباتي. هذه نسخة اختبارية؛ لا تحول أموالاً حقيقية.':'تأكيد طلب دفع عند الاستلام بالقيمة المحجوزة أعلاه؟'}</Notice>{chosen&&<><PaymentLogo path={chosen.logo_path} provider={chosen.provider}/><Notice>{chosen.provider+' · '+chosen.beneficiary+' · '+chosen.currency_code}</Notice></>}<Button label="إرسال الطلب" busy={busy} disabled={!!destinationId&&(!chosen||destinations.isFetching||destinations.isError)} onPress={()=>place.mutate({h,destination:destinationId})}/><Button label="رجوع" variant="secondary" disabled={busy} onPress={()=>{setConfirm(false);setDestinationId(null)}}/></>:<><Button label="الدفع عند الاستلام" disabled={busy||q.isFetching} onPress={()=>{setDestinationId(null);setConfirm(true)}}/>{transferEnabled&&destinations.data?.map(d=><View key={d.id} style={{flexDirection:'row',alignItems:'center',gap:8}}><PaymentLogo path={d.logo_path} provider={d.provider}/><View style={{flex:1}}><Button label={'تحويل يدوي — '+d.provider} variant="secondary" disabled={busy||q.isFetching||destinations.isFetching||destinations.isError} onPress={()=>{setDestinationId(d.id);setConfirm(true)}}/></View></View>)}{transferEnabled&&destinations.isError&&<Button label="تحديث طرق التحويل" variant="secondary" onPress={()=>void destinations.refetch()}/>}</>}</>}
 <Button label="إلغاء الحجز" variant="danger" busy={busy} onPress={()=>release.mutate(h.hold_id)}/></>}
 <Button label="تحديث الحجز" variant="secondary" disabled={busy} onPress={()=>void refresh()}/>
 </Surface>;
}
