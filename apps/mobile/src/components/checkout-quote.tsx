import {useRef,useState} from 'react';
import {checkoutTestEnabled} from '../lib/checkout-config';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {checkoutKeys,loadAddresses,saveAddress,requestCheckoutQuote,reserveCheckout,loadActiveCheckout,orderKeys} from '@overback/api';
import {addressInputSchema} from '@overback/validation';
import {View,ActivityIndicator} from 'react-native';
import {ChoiceCard,PriceSummary} from './commerce-ui';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import type {CartLine} from '../lib/cart';
import type {Currency} from '../state/catalog-state';
import {Surface,SectionHeading} from './store-layout';
import {Field,Button,Notice} from './ui';
export function CheckoutQuote({regionId,currency,lines}:{regionId:string;currency:Currency;lines:CartLine[]}){
 const {colors}=useTheme();const user=useAuthStore(s=>s.session?.user.id),queryClient=useQueryClient();
 const [areaId,setAreaId]=useState(''),[addressId,setAddressId]=useState('');
 const [recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState(''),[adding,setAdding]=useState(false);
 const addressesQuery=useQuery({queryKey:checkoutKeys.addresses(user,regionId),enabled:!!user,staleTime:0,gcTime:0,queryFn:({signal})=>loadAddresses(getAuthClient(),user!,regionId,signal)});
 const areas=addressesQuery.data?.areas??[],addresses=addressesQuery.data?.addresses??[];
 const key=JSON.stringify([user,regionId,currency,addressId,lines]);
 const input=addressInputSchema.safeParse({area_id:areaId,recipient,phone,details});
 const saveMutation=useMutation({mutationFn:async()=>{if(!input.success||!user)throw Error('address invalid');await saveAddress(getAuthClient(),input.data)},onSuccess:async()=>{setAdding(false);setRecipient('');setPhone('');setDetails('');setAreaId('');await queryClient.invalidateQueries({queryKey:checkoutKeys.addresses(user,regionId)})},gcTime:0});
 const quoteMutation=useMutation({mutationFn:async()=>({key,value:await requestCheckoutQuote(getAuthClient(),addressId,regionId,currency,lines)}),gcTime:0});
 const hold=useQuery({queryKey:orderKeys.hold(user??''),enabled:!!user&&checkoutTestEnabled,queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal),staleTime:0,gcTime:0});
 const attempt=useRef<{key:string;id:string}|null>(null);
 const reservation=useMutation({mutationFn:async()=>{if(!checkoutTestEnabled||!user||useAuthStore.getState().session?.user.id!==user||!current||hold.data!==null||hold.isFetching||hold.isError)throw Error('checkout not available');if(attempt.current?.key!==key){const id=globalThis.crypto?.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=Math.floor(Math.random()*16);return (c==='x'?n:(n&3)|8).toString(16)});attempt.current={key,id};}return reserveCheckout(getAuthClient(),attempt.current.id,addressId,currency,lines,current);},onSettled:async()=>{if(user)await queryClient.invalidateQueries({queryKey:orderKeys.hold(user)});await queryClient.invalidateQueries({queryKey:['catalog']});},gcTime:0});
 const busy=saveMutation.isPending||quoteMutation.isPending||reservation.isPending;
 const error=reservation.isError?'تعذر تأكيد الحجز. حدّث الحالة قبل إعادة المحاولة.':saveMutation.isError?'تعذر حفظ العنوان. تحقق من الاسم والهاتف والتفاصيل.':quoteMutation.isError?'تعذر تأكيد السعر أو الكميات أو التوصيل. حدّث السلة وتحقق من العنوان.':addressesQuery.isError?'تعذر تحميل العناوين ومناطق التوصيل.':'';
 const eligible=addresses.filter(a=>areas.some(x=>x.id===a.area_id));
 const selectedAddress=eligible.find(a=>a.id===addressId);
 const current=quoteMutation.data?.key===key&&!quoteMutation.isPending&&!addressesQuery.isError&&!addressesQuery.isFetching&&selectedAddress?quoteMutation.data.value:null;
 return <Surface><SectionHeading title="العنوان والتوصيل"/>
 {!!error&&<Notice>{error}</Notice>}
 {addressesQuery.isPending?<View accessibilityRole="progressbar" style={{padding:20}}><ActivityIndicator color={colors.link}/></View>:addressesQuery.isError?<Button label="تحديث مناطق التوصيل" variant="secondary" disabled={busy} onPress={()=>void addressesQuery.refetch()}/>:<>
 {!areas.length?<Notice>لا توجد مناطق توصيل مفعّلة لهذه المنطقة حالياً.</Notice>:<>
 <AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>اختر عنوان الاستلام</AppText>{!eligible.length&&<Notice>أضف عنواناً في إحدى مناطق التوصيل المتاحة.</Notice>}<View accessibilityRole="radiogroup" style={{gap:8}}>{eligible.map(a=><ChoiceCard key={a.id} title={a.recipient} subtitle={(areas.find(x=>x.id===a.area_id)?.name_ar??'')+' — '+a.details} selected={addressId===a.id} disabled={busy} onPress={()=>{setAddressId(a.id);setAdding(false);quoteMutation.reset()}}/>)}</View>
 <Button label={adding?'إلغاء إضافة عنوان':'إضافة عنوان'} variant="secondary" disabled={busy} onPress={()=>setAdding(v=>!v)}/>
 {adding&&<View style={{gap:8}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>منطقة التوصيل</AppText><View accessibilityRole="radiogroup" style={{gap:8}}>{areas.map(a=><ChoiceCard key={a.id} title={a.name_ar} selected={areaId===a.id} disabled={busy} onPress={()=>setAreaId(a.id)}/>)}</View>
 <Field label="اسم المستلم" value={recipient} maxLength={100} editable={!busy} onChangeText={setRecipient}/>
 <Field label="رقم الهاتف" value={phone} keyboardType="phone-pad" maxLength={16} editable={!busy} onChangeText={setPhone}/>
 <Field label="تفاصيل العنوان" value={details} maxLength={500} editable={!busy} multiline onChangeText={setDetails}/>
 <Button label="حفظ العنوان" busy={busy} disabled={!input.success||!areas.some(a=>a.id===areaId)} onPress={()=>{quoteMutation.reset();saveMutation.mutate()}}/></View>}
 <Button label="تحقق من الإجمالي والتوصيل" busy={busy} disabled={!selectedAddress||addressesQuery.isFetching||adding} onPress={()=>{saveMutation.reset();quoteMutation.mutate()}}/>
 {current&&<><PriceSummary currency={currency} products={current.products_display} delivery={current.delivery_display} total={current.total_display} title="السعر المؤكد من الخادم"/><Notice>هذا عرض سعر فقط؛ لم تُحجز الكميات بعد.</Notice></>}
 </>}
 </>}
 {checkoutTestEnabled?<Button label="حجز الكميات ومتابعة الطلب" busy={busy} disabled={!current||hold.isFetching||hold.isError||hold.data!==null||adding} onPress={()=>reservation.mutate()}/>:<Button label="تأكيد الطلب — غير مفعّل بعد" disabled/>}
 </Surface>;
}
