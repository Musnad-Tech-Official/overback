import {useState} from 'react';
import {View} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadAddresses,saveAddress,checkoutKeys} from '@overback/api';
import {addressInputSchema} from '@overback/validation';
import {getAuthClient} from '../lib/auth-client';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Button,Field,Notice} from './ui';
import {Chip} from './design-primitives';
import {Surface} from './store-layout';
import {EmptyState} from './storefront';
export function CustomerAddresses({userId,regionId,regionName,onChooseRegion}:{userId:string;regionId:string|null;regionName?:string;onChooseRegion:()=>void}){
 const {colors}=useTheme(),qc=useQueryClient(),[adding,setAdding]=useState(false),[area,setArea]=useState(''),[recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState(''),[remove,setRemove]=useState<string|null>(null);
 const query=useQuery({queryKey:checkoutKeys.addresses(userId,regionId??''),enabled:!!regionId,queryFn:({signal})=>loadAddresses(getAuthClient(),userId,regionId!,signal),gcTime:0,staleTime:0});
 const input=addressInputSchema.safeParse({area_id:area,recipient,phone,details});
 const refresh=()=>qc.invalidateQueries({queryKey:['checkout','addresses',userId]});
 const add=useMutation({mutationFn:async()=>{if(!input.success||!query.data?.areas.some(a=>a.id===area))throw Error('invalid');await saveAddress(getAuthClient(),input.data)},onSuccess:async()=>{setAdding(false);setArea('');setRecipient('');setPhone('');setDetails('');await refresh()},gcTime:0});
 const archive=useMutation({mutationFn:async(id:string)=>{const {data,error}=await getAuthClient().from('customer_addresses').update({active:false}).eq('id',id).eq('user_id',userId).select('id').maybeSingle();if(error||!data)throw Error('archive failed')},onSuccess:async()=>{setRemove(null);await refresh()},gcTime:0});
 const busy=add.isPending||archive.isPending;
 if(!regionId)return <EmptyState title="اختر منطقة التسوق" description="حدد منطقتك لإدارة عناوين التوصيل." icon="pin" action={{label:'اختيار المنطقة',onPress:onChooseRegion}}/>;
 const areas=query.data?.areas??[],addresses=(query.data?.addresses??[]).filter(a=>areas.some(x=>x.id===a.area_id));
 const label=(v:string)=><AppText style={{color:colors.muted,textAlign:'right',fontSize:13,lineHeight:20}}>{v}</AppText>;
 return <View style={{gap:12}}><Surface><View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center',gap:8}}><AppText style={{color:colors.text,fontWeight:'700'}}>{regionName??'منطقة التسوق'}</AppText><Button label="تغيير" variant="ghost" disabled={busy} onPress={onChooseRegion}/></View>{label('العناوين المتاحة في منطقة التسوق الحالية.')}</Surface>
 {query.isPending?<Notice>جارٍ تحميل العناوين…</Notice>:query.isError?<Button label="إعادة تحميل العناوين" variant="secondary" onPress={()=>void query.refetch()}/>:<>
 {!addresses.length&&!adding&&<EmptyState title="لا توجد عناوين محفوظة" description="أضف عنواناً لاستخدامه عند إتمام الطلب." icon="pin"/>}
 {addresses.map(a=><Surface key={a.id}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{a.recipient}</AppText>{label(areas.find(x=>x.id===a.area_id)?.name_ar??'')}{label(a.details)}{remove===a.id?<><Notice>إخفاء العنوان من قائمة عناوينك؟ لن تتغير الطلبات السابقة.</Notice><Button label="تأكيد الإزالة" variant="danger" busy={archive.isPending} onPress={()=>archive.mutate(a.id)}/><Button label="إلغاء" variant="ghost" disabled={busy} onPress={()=>setRemove(null)}/></>:<Button label="إزالة العنوان" variant="ghost" disabled={busy} onPress={()=>setRemove(a.id)}/>}</Surface>)}
 {areas.length>0?<Button label={adding?'إلغاء إضافة عنوان':'+ عنوان جديد'} variant={adding?'secondary':'primary'} disabled={busy} onPress={()=>setAdding(v=>!v)}/>:<Notice>لا توجد مناطق توصيل مفعّلة حالياً.</Notice>}
 {adding&&<Surface><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>منطقة التوصيل</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{areas.map(a=><Chip key={a.id} label={a.name_ar} selected={area===a.id} disabled={busy} onPress={()=>setArea(a.id)}/>)}</View><Field label="اسم المستلم" value={recipient} onChangeText={setRecipient} maxLength={100} editable={!busy} style={{textAlign:'right'}}/><Field label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={16} editable={!busy}/><Field label="تفاصيل العنوان" value={details} onChangeText={setDetails} maxLength={500} multiline editable={!busy} style={{textAlign:'right'}}/><Button label="حفظ العنوان" busy={add.isPending} disabled={!input.success||!areas.some(a=>a.id===area)||busy} onPress={()=>add.mutate()}/></Surface>}
 </>}{(add.isError||archive.isError)&&<Notice>تعذر حفظ العملية. تحقق من الاتصال وأعد المحاولة.</Notice>}</View>;
}
