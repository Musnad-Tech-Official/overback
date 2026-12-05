import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {checkoutKeys,loadAddresses,saveAddress,requestCheckoutQuote} from '@overback/api';
import {addressInputSchema} from '@overback/validation';
import {View} from 'react-native';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {formatCatalogPrice} from '../lib/catalog';
import type {CartLine} from '../lib/cart';
import type {Currency} from '../state/catalog-state';
import {Surface,SectionHeading} from './store-layout';
import {Field,Button,Notice} from './ui';
export function CheckoutQuote({regionId,currency,lines}:{regionId:string;currency:Currency;lines:CartLine[]}){
 const user=useAuthStore(s=>s.session?.user.id),queryClient=useQueryClient();
 const [areaId,setAreaId]=useState(''),[addressId,setAddressId]=useState('');
 const [recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState(''),[adding,setAdding]=useState(false);
 const addressesQuery=useQuery({queryKey:checkoutKeys.addresses(user,regionId),enabled:!!user,staleTime:0,gcTime:0,queryFn:({signal})=>loadAddresses(getAuthClient(),user!,regionId,signal)});
 const areas=addressesQuery.data?.areas??[],addresses=addressesQuery.data?.addresses??[];
 const key=JSON.stringify([user,regionId,currency,addressId,lines]);
 const input=addressInputSchema.safeParse({area_id:areaId,recipient,phone,details});
 const saveMutation=useMutation({mutationFn:async()=>{if(!input.success||!user)throw Error('address invalid');await saveAddress(getAuthClient(),input.data)},onSuccess:async()=>{setAdding(false);setRecipient('');setPhone('');setDetails('');setAreaId('');await queryClient.invalidateQueries({queryKey:checkoutKeys.addresses(user,regionId)})},gcTime:0});
 const quoteMutation=useMutation({mutationFn:async()=>({key,value:await requestCheckoutQuote(getAuthClient(),addressId,regionId,currency,lines)}),gcTime:0});
 const busy=saveMutation.isPending||quoteMutation.isPending;
 const error=saveMutation.isError?'تعذر حفظ العنوان. تحقق من الاسم والهاتف والتفاصيل.':quoteMutation.isError?'تعذر تأكيد السعر أو الكميات أو التوصيل. حدّث السلة وتحقق من العنوان.':addressesQuery.isError?'تعذر تحميل العناوين ومناطق التوصيل.':'';
 const current=quoteMutation.data?.key===key&&!quoteMutation.isPending?quoteMutation.data.value:null;
 return <Surface><SectionHeading title="العنوان والتوصيل"/>
 {!!error&&<Notice>{error}</Notice>}
 {addressesQuery.isPending||addressesQuery.isError?<Button label="تحديث مناطق التوصيل" variant="secondary" disabled={busy} onPress={()=>void addressesQuery.refetch()}/>:<>
 {!areas.length?<Notice>لا توجد مناطق توصيل مفعّلة لهذه المنطقة حالياً.</Notice>:<>
 {addresses.filter(a=>areas.some(x=>x.id===a.area_id)).map(a=><Button key={a.id} label={a.recipient+' — '+a.details} disabled={busy} variant={addressId===a.id?'primary':'secondary'} onPress={()=>{setAddressId(a.id);setAdding(false);quoteMutation.reset()}}/>)}
 <Button label={adding?'إلغاء إضافة عنوان':'إضافة عنوان'} variant="secondary" disabled={busy} onPress={()=>setAdding(v=>!v)}/>
 {adding&&<View style={{gap:8}}>{areas.map(a=><Button key={a.id} label={a.name_ar} disabled={busy} variant={areaId===a.id?'primary':'secondary'} onPress={()=>setAreaId(a.id)}/>)}
 <Field label="اسم المستلم" value={recipient} maxLength={100} editable={!busy} onChangeText={setRecipient}/>
 <Field label="رقم الهاتف" value={phone} keyboardType="phone-pad" maxLength={16} editable={!busy} onChangeText={setPhone}/>
 <Field label="تفاصيل العنوان" value={details} maxLength={500} editable={!busy} multiline onChangeText={setDetails}/>
 <Button label="حفظ العنوان" busy={busy} disabled={!input.success||!areas.some(a=>a.id===areaId)} onPress={()=>{quoteMutation.reset();saveMutation.mutate()}}/></View>}
 <Button label="تحقق من الإجمالي والتوصيل" busy={busy} disabled={!addresses.some(a=>a.id===addressId&&areas.some(x=>x.id===a.area_id))||adding} onPress={()=>{saveMutation.reset();quoteMutation.mutate()}}/>
 {current&&<Notice>{'المنتجات: '+formatCatalogPrice(current.products_display,currency)+'\nالتوصيل: '+formatCatalogPrice(current.delivery_display,currency)+'\nالإجمالي: '+formatCatalogPrice(current.total_display,currency)+'\nهذا عرض سعر فقط، لا يحجز المخزون.'}</Notice>}
 </>}
 </>}
 <Button label="تأكيد الطلب — غير مفعّل بعد" disabled/>
 </Surface>;
}
