import {useState} from 'react';
import {View} from 'react-native';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {useRouter} from 'expo-router';
import {useAuthStore} from '../state/app-state';
import {getAuthClient} from '../lib/auth-client';
import {checkoutTestEnabled} from '../lib/checkout-config';
import {formatCatalogPrice} from '../lib/catalog';
import type {CartLine} from '../lib/cart';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {useShopping} from './shopping-provider';
import {Surface,SectionHeading} from './store-layout';
import {AmountRow} from './commerce-primitives';
import {Field,Button,Notice} from './ui';

type Point={location:string;hours:string};
type Item={variant_id:string;quantity:number;product_name:string;variant_name:string;unit_display:string};
type Review=Point&{request:string;quote:{lines:Item[];total_display:string}};
const labels={pending:'قيد التجهيز',ready:'جاهز للاستلام',cancelled:'ملغي',expired:'انتهت المهلة',collected:'تم الاستلام'};
type Order=Point&{id:string;items:Item[];status:keyof typeof labels;code:string|null;total:string;expires_at:string};
function current(user:string){return !!user&&useAuthStore.getState().session?.user.id===user}
async function rpc<T>(user:string,input:Record<string,unknown>){
 if(!current(user))throw Error('session');
 const {data,error}=await getAuthClient().rpc('overback_store_pickup',{p_input:input});
 if(error||!current(user))throw Error(error?.message??'session');
 return data as T;
}
export function usePickupPoint(user:string|undefined,region:string,currency:string){
 return useQuery({queryKey:['pickup-point',user,region],enabled:!!user&&checkoutTestEnabled&&currency==='YER',
  queryFn:()=>rpc<Point|null>(user!,{action:'point',region}),retry:1,staleTime:60000});
}
function Items({items,total}:{items:Item[];total:string}){
 const {colors}=useTheme();
 return <View className="gap-2">{items.map(i=><AppText key={i.variant_id} style={{color:colors.text}}>{i.product_name} · {i.variant_name} · {i.quantity} × {formatCatalogPrice(i.unit_display,'YER')}</AppText>)}
 <AmountRow label="النقد المطلوب عند الاستلام" value={formatCatalogPrice(total,'YER')}/></View>;
}
export function PickupReview({user,region,lines,onBack}:{user:string;region:string;lines:CartLine[];onBack:()=>void}){
 const [phone,setPhone]=useState(''),{colors}=useTheme(),shopping=useShopping(),cache=useQueryClient(),router=useRouter();
 const input={region,lines:lines.map(l=>({variant_id:l.variantId,quantity:l.quantity}))};
 const review=useQuery({queryKey:['pickup-review',user,input],queryFn:()=>rpc<Review>(user,{...input,action:'quote'}),retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false,gcTime:0});
 const orders=()=>router.replace({pathname:'/my-shop',params:{section:'orders'}});
 const reserve=useMutation({mutationFn:async(r:Review)=>{
  const saved=await rpc<{id:string}>(user,{...input,...r,action:'reserve',phone});
  if(!saved?.id)throw Error('unknown');
  return r;
 },retry:false,onSuccess:async r=>{
  if(!current(user))return;
  void cache.invalidateQueries({queryKey:['pickups',user]});
  try{await shopping.removePurchased(r.quote.lines)}catch{/* ShoppingStatusPanel exposes write failures. */}
  if(current(user))orders();
 }});
 const valid=/^[+]?[0-9]{7,15}$/.test(phone),r=review.data;
 return <View className="gap-3">
 <Button label="العودة إلى التوصيل" variant="outline" disabled={reserve.isPending} onPress={onBack}/>
 <Surface><SectionHeading title="استلام من المتجر"/>
 {review.isPending?<Notice>جارٍ مراجعة الكميات والأسعار…</Notice>:review.isError||!r?<><Notice tone="warning">تعذّر حجز هذه المنتجات. راجع الكميات وتوفر نقطة الاستلام.</Notice><Button label="إعادة المراجعة" onPress={()=>void review.refetch()}/></>:<>
 <AppText style={{color:colors.text}}>{r.location}{'\n'}{r.hours}</AppText>
 <Notice>نحجز الكمية لمدة ٢٤ ساعة من الآن. انتظر ظهور رمز الاستلام في طلباتي قبل التوجه للمتجر. لا تُضاف رسوم توصيل ولا تُطبق قسائم التوصيل أو خصومات الطلب الإلكتروني.</Notice>
 <Items items={r.quote.lines} total={r.quote.total_display}/>
 <Field label="رقم التواصل" direction="ltr" keyboardType="phone-pad" value={phone} editable={!reserve.isPending} maxLength={16} onChangeText={v=>setPhone(v.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15)).replace(/[ -]/g,''))} error={phone&&!valid?'أدخل رقمًا من ٧ إلى ١٥ رقمًا':undefined}/>
 {reserve.isError&&<><Notice tone="warning">{reserve.error.message==='active_pickup'?'لديك حجز قائم. أكمله أو ألغِه أولًا.':'تعذّر تأكيد الحجز. راجع طلباتي قبل إعادة المحاولة أو تحديث السعر.'}</Notice>
 <Button label="مراجعة طلباتي" onPress={orders} variant="secondary"/>
 <Button label="تحديث الأسعار" onPress={()=>{reserve.reset();void review.refetch()}} variant="outline"/></>}
 <Button label="تأكيد حجز الاستلام" disabled={!valid||review.isFetching||reserve.isSuccess} busy={reserve.isPending} onPress={()=>reserve.mutate(r)}/>
 </>}</Surface></View>;
}
export function PickupHistory({user}:{user:string}){
 const [page,setPage]=useState(0),[confirm,setConfirm]=useState(''),cache=useQueryClient(),{colors}=useTheme();
 const history=useQuery({queryKey:['pickups',user,page],enabled:checkoutTestEnabled,queryFn:()=>rpc<Order[]>(user,{action:'mine',page}),refetchInterval:q=>q.state.data?.some(o=>['ready','pending'].includes(o.status))?30000:false});
 const cancel=useMutation({mutationFn:(id:string)=>rpc(user,{action:'cancel',id}),onSuccess:async()=>{setConfirm('');await cache.invalidateQueries({queryKey:['pickups',user]})}});
 if(!checkoutTestEnabled||history.isPending||!current(user))return null;
 if(history.isError)return <Button label="إعادة تحميل حجوزات الاستلام" variant="secondary" onPress={()=>void history.refetch()}/>;
 if(!history.data.length&&!page)return null;
 return <View className="gap-3"><SectionHeading title="استلام من المتجر" action={{label:'تحديث',onPress:()=>void history.refetch()}}/>
 {history.data.slice(0,20).map(o=>{
  const active=['ready','pending'].includes(o.status);
  return <Surface key={o.id}><SectionHeading title={labels[o.status]+' · '+o.id.slice(0,8)}/>
   <Items items={o.items} total={o.total}/>
   {active&&<><AppText style={{color:colors.text}}>{o.location}{'\n'}{o.hours}</AppText>
    <Notice>ينتهي الحجز {new Date(o.expires_at).toLocaleString('ar',{timeZone:'Asia/Aden'})} بتوقيت اليمن</Notice>
    {o.code?<><Notice tone="success">أعطِ الرمز للموظف عند استلام المنتجات فقط</Notice><AppText selectable className="text-center text-2xl font-bold" style={{color:colors.text}}>{o.code}</AppText></>:<Notice>سيظهر الرمز هنا عند جاهزية الحجز.</Notice>}
    {confirm===o.id?<>{cancel.isError&&<Notice tone="warning">تعذّر الإلغاء. حدّث حالة الحجز.</Notice>}
     <Button label="تأكيد الإلغاء وتحرير الكمية" variant="danger" busy={cancel.isPending} onPress={()=>cancel.mutate(o.id)}/>
     <Button label="الاحتفاظ بالحجز" variant="outline" disabled={cancel.isPending} onPress={()=>setConfirm('')}/></>:<Button label="إلغاء حجز الاستلام" variant="outline" onPress={()=>setConfirm(o.id)}/>}</>}
  </Surface>})}
 {page>0&&<Button label="الحجوزات الأحدث" variant="secondary" onPress={()=>setPage(page-1)}/>}
 {history.data.length>20&&<Button label="الحجوزات الأقدم" variant="secondary" onPress={()=>setPage(page+1)}/>}
 <SectionHeading title="طلبات التوصيل"/></View>;
}
