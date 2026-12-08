import {useState,useRef} from 'react';
import {useAuthStore} from '../state/app-state';
import {View} from 'react-native';
import {ConfirmDialog} from './overlays';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadAddresses,saveAddress,replaceCustomerAddress,checkoutKeys,addressPreferenceKeys,loadDefaultAddress,setDefaultAddress} from '@overback/api';
import {addressInputSchema} from '@overback/validation';
import {getAuthClient} from '../lib/auth-client';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Button,Field,Notice} from './ui';
import {Chip} from './design-primitives';
import {Surface} from './store-layout';
import {EmptyState} from './storefront';
export function CustomerAddresses({userId,regionId,regionName,onChooseRegion}:{userId:string;regionId:string|null;regionName?:string;onChooseRegion:()=>void}){
 const {colors}=useTheme(),qc=useQueryClient(),[adding,setAdding]=useState(false),[area,setArea]=useState(''),[recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState(''),[remove,setRemove]=useState<string|null>(null),[editing,setEditing]=useState<string|null>(null);
 const editEnabled=process.env.EXPO_PUBLIC_OVERBACK_ADDRESS_EDIT_ENABLED==='true',defaultEnabled=process.env.EXPO_PUBLIC_OVERBACK_ADDRESS_DEFAULT_ENABLED==='true',lock=useRef(false);
 const assertUser=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const reset=()=>{setAdding(false);setEditing(null);setArea('');setRecipient('');setPhone('');setDetails('')};
 const query=useQuery({queryKey:checkoutKeys.addresses(userId,regionId??''),enabled:!!regionId,queryFn:({signal})=>loadAddresses(getAuthClient(),userId,regionId!,signal),gcTime:0,staleTime:0});
 const preferred=useQuery({queryKey:addressPreferenceKeys.own(userId,regionId??''),enabled:defaultEnabled&&!!regionId,queryFn:({signal})=>{assertUser();return loadDefaultAddress(getAuthClient(),userId,regionId!,signal)},gcTime:0,staleTime:0});
 const preference=useMutation({mutationFn:async(id:string)=>{assertUser();if(!regionId||!defaultEnabled)throw Error('unavailable');return setDefaultAddress(getAuthClient(),userId,regionId,id)},onSuccess:id=>{assertUser();qc.setQueryData(addressPreferenceKeys.own(userId,regionId!),id)},gcTime:0});
 const input=addressInputSchema.safeParse({area_id:area,recipient,phone,details});
 const refresh=()=>Promise.all([qc.invalidateQueries({queryKey:['checkout','addresses',userId]}),qc.invalidateQueries({queryKey:['address-default',userId]})]);
 const add=useMutation({mutationFn:async()=>{assertUser();if(!input.success||!query.data?.areas.some(a=>a.id===area))throw Error('invalid');if(editing){if(!editEnabled)throw Error('edit disabled');await replaceCustomerAddress(getAuthClient(),editing,input.data)}else await saveAddress(getAuthClient(),input.data)},onSuccess:async()=>{reset();await refresh()},onSettled:()=>{lock.current=false},gcTime:0});
 const archive=useMutation({mutationFn:async(id:string)=>{assertUser();const {data,error}=await getAuthClient().from('customer_addresses').update({active:false}).eq('id',id).eq('user_id',userId).select('id').maybeSingle();if(error||!data)throw Error('archive failed')},onSuccess:async()=>{setRemove(null);await refresh()},gcTime:0});
 const busy=add.isPending||archive.isPending||preference.isPending;
 if(!regionId)return <EmptyState title="اختر منطقة التسوق" description="حدد منطقتك لإدارة عناوين التوصيل." icon="pin" action={{label:'اختيار المنطقة',onPress:onChooseRegion}}/>;
 const areas=query.data?.areas??[],addresses=(query.data?.addresses??[]).filter(a=>areas.some(x=>x.id===a.area_id));
 const label=(v:string)=><AppText style={{color:colors.muted,textAlign:'right',fontSize:13,lineHeight:20}}>{v}</AppText>;
 return <View style={{gap:12}}><Surface><View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center',gap:8}}><AppText style={{color:colors.text,fontWeight:'700'}}>{regionName??'منطقة التسوق'}</AppText><Button label="تغيير" variant="ghost" disabled={busy} onPress={onChooseRegion}/></View></Surface>
 {query.isPending?<Notice>جارٍ تحميل العناوين…</Notice>:query.isError?<Button label="إعادة تحميل العناوين" variant="secondary" onPress={()=>void query.refetch()}/>:<>
 {!addresses.length&&!adding&&<EmptyState title="لا توجد عناوين محفوظة" description="أضف عنواناً لاستخدامه عند إتمام الطلب." icon="pin"/>}
 {defaultEnabled&&preferred.isError&&<Button label="إعادة تحميل العنوان الافتراضي" variant="ghost" onPress={()=>void preferred.refetch()}/>}
 {addresses.map(a=><Surface key={a.id}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{a.recipient}</AppText>{label(areas.find(x=>x.id===a.area_id)?.name_ar??'')}{label(a.details)}{defaultEnabled&&preferred.data===a.id&&<Notice tone="success">العنوان الافتراضي لهذه المنطقة</Notice>}{!!a.phone&&<AppText selectable style={{color:colors.muted,textAlign:'right',writingDirection:'ltr'}}>{a.phone}</AppText>}{defaultEnabled&&preferred.isSuccess&&preferred.data!==a.id&&<Button label="تعيين كعنوان افتراضي" variant="ghost" disabled={busy||adding||preferred.isFetching} onPress={()=>preference.mutate(a.id)}/>}
 <View className="flex-row-reverse flex-wrap items-center gap-2">{editEnabled&&<Button label="تعديل العنوان" variant="outline" disabled={busy||adding||!a.phone} onPress={()=>{add.reset();setEditing(a.id);setArea(a.area_id);setRecipient(a.recipient);setPhone(a.phone??'');setDetails(a.details);setAdding(true)}}/>}<Button label="إزالة العنوان" icon="trash" variant="ghost" disabled={busy||adding} onPress={()=>setRemove(a.id)}/></View></Surface>)}
 {areas.length>0?<Button label={adding?'إلغاء التغييرات':'+ عنوان جديد'} variant={adding?'secondary':'primary'} disabled={busy} onPress={()=>{if(adding)reset();else{add.reset();setEditing(null);setAdding(true)}}}/>:<Notice>لا توجد مناطق توصيل مفعّلة حالياً.</Notice>}
 {adding&&<Surface><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{editing?'تعديل العنوان':'عنوان جديد'}</AppText><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>منطقة التوصيل</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{areas.map(a=><Chip key={a.id} label={a.name_ar} selected={area===a.id} disabled={busy} onPress={()=>setArea(a.id)}/>)}</View><Field label="اسم المستلم" value={recipient} onChangeText={setRecipient} maxLength={100} editable={!busy} style={{textAlign:'right'}}/><Field label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={16} editable={!busy}/><Field label="تفاصيل العنوان" value={details} onChangeText={setDetails} maxLength={500} multiline editable={!busy} style={{textAlign:'right'}}/><Button label="حفظ العنوان" busy={add.isPending} disabled={!input.success||!areas.some(a=>a.id===area)||busy} onPress={()=>{if(lock.current)return;lock.current=true;add.mutate()}}/></Surface>}
 </>}<ConfirmDialog open={!!remove} title="إزالة العنوان" message="لن تتغير عناوين الطلبات السابقة." confirmLabel="إزالة" danger busy={archive.isPending} onClose={()=>setRemove(null)} onConfirm={()=>{if(remove&&!archive.isPending)archive.mutate(remove)}}/>{(add.isError||archive.isError||preference.isError)&&<Notice>تعذر حفظ العملية. تحقق من الاتصال ومن عدم وجود حجز شراء نشط، ثم حدّث العناوين قبل المحاولة.</Notice>}</View>;
}
