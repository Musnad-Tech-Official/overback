import {useState,useEffect,useRef} from 'react';
import {View} from 'react-native';
import {AddressKindPicker,addressKindsEnabled,type AddressKind} from './address-kind-picker';
import {ChoiceCard} from './commerce-primitives';
import {Button,Field} from './ui';
export type AddressFields={area:string;kind:AddressKind;recipient:string;phone:string;details:string};
export function AddressForm({value,areas,onChange,busy=false}:{value:AddressFields;areas:{id:string;name_ar:string}[];onChange:(patch:Partial<AddressFields>)=>void;busy?:boolean}){
 const [showAreas,setShowAreas]=useState(false);
 return <View className="gap-2.5">
 <Button icon="pin" size="compact" label={areas.find(a=>a.id===value.area)?.name_ar??'اختر منطقة التوصيل'} variant="outline" disabled={busy} onPress={()=>setShowAreas(v=>!v)}/>
 {showAreas&&areas.map(a=><ChoiceCard key={a.id} title={a.name_ar} selected={a.id===value.area} disabled={busy} onPress={()=>{onChange({area:a.id});setShowAreas(false)}}/>)}
 {addressKindsEnabled&&<AddressKindPicker value={value.kind} onChange={kind=>onChange({kind})} disabled={busy}/>}
 <Field icon="account" label="اسم المستلم" placeholder="اسم الشخص الذي سيستلم الطلب" value={value.recipient} onChangeText={recipient=>onChange({recipient})} error={value.recipient&&!value.recipient.trim()?'أدخل اسماً صالحاً':undefined} maxLength={100} editable={!busy} direction="rtl"/>
 <Field icon="smartphone" placeholder="7XXXXXXXX" label="رقم الهاتف" value={value.phone} onChangeText={phone=>onChange({phone:phone.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))})} error={value.phone&&!/^\+?[0-9]{7,15}$/.test(value.phone.trim())?'أدخل رقم هاتف صحيحاً':undefined} keyboardType="phone-pad" maxLength={16} editable={!busy}/>
 <Field icon="pin" label="تفاصيل العنوان" placeholder="الشارع، المبنى، وأقرب معلم" value={value.details} onChangeText={details=>onChange({details})} error={value.details&&value.details.trim().length<5?'أضف تفاصيل كافية للوصول':undefined} maxLength={500} multiline editable={!busy} direction="rtl"/>
 </View>;
}

/** Compare to the original prefills, not to an empty form. */
export function useAddressDraftDirty(open:boolean,value:AddressFields,makeDefault=false){
 const original=useRef<string|null>(null),snapshot=JSON.stringify([value.area,value.kind,value.recipient,value.phone,value.details,makeDefault]);
 useEffect(()=>{if(open)original.current=snapshot;else original.current=null},[open]);
 return open&&original.current!==null&&original.current!==snapshot;
}
