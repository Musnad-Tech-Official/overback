import {useEffect,useState} from 'react';
import {View} from 'react-native';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {formatCatalogPrice} from '../lib/catalog';
import type {CartLine} from '../lib/cart';
import type {Currency} from '../state/catalog-state';
import {Surface,SectionHeading} from './store-layout';
import {Field,Button,Notice} from './ui';
type Area={id:string;name_ar:string;region_id:string};
type Address={id:string;area_id:string;recipient:string;details:string};
type Quote={region_id:string;currency:Currency;products_display:string;delivery_display:string;total_display:string;reserved:false};
export function CheckoutQuote({regionId,currency,lines}:{regionId:string;currency:Currency;lines:CartLine[]}){
 const user=useAuthStore(s=>s.session?.user.id);
 const [areas,setAreas]=useState<Area[]>([]),[addresses,setAddresses]=useState<Address[]>([]),[areaId,setAreaId]=useState(''),[addressId,setAddressId]=useState('');
 const [recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState(''),[adding,setAdding]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const [loaded,setLoaded]=useState(''),[quote,setQuote]=useState<{key:string;value:Quote}|null>(null);
 const scope=JSON.stringify([user,regionId,reload]),key=JSON.stringify([scope,currency,addressId,lines]);
 useEffect(()=>{let live=true;setError('');setLoaded('');setAddressId('');setAreaId('');setQuote(null);
 void(async()=>{try{if(!user)return;const c=getAuthClient();const [a,d]=await Promise.all([c.from('delivery_areas').select('id,name_ar,region_id').eq('region_id',regionId).eq('active',true).order('name_ar'),c.from('customer_addresses').select('id,area_id,recipient,details').eq('user_id',user).eq('active',true).order('created_at',{ascending:false}).limit(100)]);if(a.error||d.error)throw Error('load');if(live){setAreas(a.data??[]);setAddresses(d.data??[]);setLoaded(scope);}}catch{if(live)setError('تعذر تحميل العناوين ومناطق التوصيل.');}})();return()=>{live=false};},[scope,user,regionId]);
 async function save(){if(busy||loaded!==scope||!areaId)return;setBusy(true);setError('');
 try{const {error}=await getAuthClient().from('customer_addresses').insert({area_id:areaId,recipient:recipient.trim(),phone:phone.trim(),details:details.trim()});if(error)throw error;setAdding(false);setRecipient('');setPhone('');setDetails('');setReload(n=>n+1);}catch{setError('تعذر حفظ العنوان. تحقق من الاسم والهاتف والتفاصيل.');}finally{setBusy(false);}}
 async function requestQuote(){if(busy||loaded!==scope||!addressId)return;setBusy(true);setError('');setQuote(null);
 try{const {data,error}=await getAuthClient().rpc('overback_checkout_quote',{p_address:addressId,p_currency:currency,p_lines:lines.map(l=>({variant_id:l.variantId,quantity:l.quantity}))});if(error||!data||data.region_id!==regionId||data.currency!==currency||data.reserved!==false||![data.products_display,data.delivery_display,data.total_display].every(x=>typeof x==='string'&&/^\d+(\.\d{1,2})?$/.test(x)))throw Error('quote');setQuote({key,value:data as Quote});}catch{setError('تعذر تأكيد السعر أو الكميات أو التوصيل. حدّث السلة وتحقق من العنوان.');}finally{setBusy(false);}}
 const current=quote?.key===key?quote.value:null;
 return <Surface><SectionHeading title="العنوان والتوصيل"/>
 {!!error&&<Notice>{error}</Notice>}
 {loaded!==scope?<Button label="تحديث مناطق التوصيل" variant="secondary" disabled={busy} onPress={()=>setReload(n=>n+1)}/>:<>
 {!areas.length?<Notice>لا توجد مناطق توصيل مفعّلة لهذه المنطقة حالياً.</Notice>:<>
 {addresses.filter(a=>areas.some(x=>x.id===a.area_id)).map(a=><Button key={a.id} label={a.recipient+' — '+a.details} disabled={busy} variant={addressId===a.id?'primary':'secondary'} onPress={()=>{setAddressId(a.id);setAdding(false);setQuote(null)}}/>)}
 <Button label={adding?'إلغاء إضافة عنوان':'إضافة عنوان'} variant="secondary" disabled={busy} onPress={()=>setAdding(v=>!v)}/>
 {adding&&<View style={{gap:8}}>{areas.map(a=><Button key={a.id} label={a.name_ar} disabled={busy} variant={areaId===a.id?'primary':'secondary'} onPress={()=>setAreaId(a.id)}/>)}
 <Field label="اسم المستلم" value={recipient} maxLength={100} editable={!busy} onChangeText={setRecipient}/>
 <Field label="رقم الهاتف" value={phone} keyboardType="phone-pad" maxLength={16} editable={!busy} onChangeText={setPhone}/>
 <Field label="تفاصيل العنوان" value={details} maxLength={500} editable={!busy} multiline onChangeText={setDetails}/>
 <Button label="حفظ العنوان" busy={busy} disabled={!areaId||!recipient.trim()||!/^\+?[0-9]{7,15}$/.test(phone.trim())||details.trim().length<5} onPress={()=>void save()}/></View>}
 <Button label="تحقق من الإجمالي والتوصيل" busy={busy} disabled={!addressId||adding} onPress={()=>void requestQuote()}/>
 {current&&<Notice>{'المنتجات: '+formatCatalogPrice(current.products_display,currency)+'\nالتوصيل: '+formatCatalogPrice(current.delivery_display,currency)+'\nالإجمالي: '+formatCatalogPrice(current.total_display,currency)+'\nهذا عرض سعر فقط، لا يحجز المخزون.'}</Notice>}
 </>}
 </>}
 <Button label="تأكيد الطلب — غير مفعّل بعد" disabled/>
 </Surface>;
}
