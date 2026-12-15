import {useState} from 'react';
import {View,Pressable} from 'react-native';
import {variantAttributeFields,variantAttributeLabels,variantAttributeRowSchema,customVariantAttributeRowSchema} from '@overback/validation';
import type {Offer} from '@overback/types';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {resolveVariantOption} from '../lib/variant-selection';
import {formatCatalogPrice} from '../lib/catalog';
type Attribute=ReturnType<typeof variantAttributeRowSchema.parse>;
type CustomAttribute=ReturnType<typeof customVariantAttributeRowSchema.parse>;
const fields=variantAttributeFields;
export function ProductVariants({variants,attributes,customAttributes=[],presentation=[],selectedId,disabled,onSelect}:{variants:Offer[];attributes:Attribute[];customAttributes?:CustomAttribute[];presentation?:{id:string;color_hex:string|null;max_quantity:number}[];selectedId:string;disabled:boolean;onSelect:(id:string)=>void}){
 const [showAll,setShowAll]=useState(false),[changed,setChanged]=useState<{id:string;message:string}|null>(null);
 const {colors}=useTheme(),selected=attributes.find(a=>a.id===selectedId),rows=variants.map(offer=>({offer,attr:attributes.find(a=>a.id===offer.variant_id)}));
 if(!variants.length||(variants.length===1&&variants[0]?.variant_id===selectedId))return null;
 const available=(o:Offer)=>o.in_stock&&(presentation.length===0||presentation.some(v=>v.id===o.variant_id&&v.max_quantity>0));
 const colorFor=(value:string)=>{const colorsFor=[...new Set(rows.filter(r=>r.attr?.color_ar===value).map(r=>presentation.find(v=>v.id===r.offer.variant_id)?.color_hex??null))];return colorsFor.length===1&&colorsFor[0]?colorsFor[0]:/^#[0-9a-f]{6}$/i.test(value)?value:undefined};
 const activeFields=fields.filter(key=>rows.some(r=>!!r.attr?.[key]));
 const complete=!!selected&&activeFields.length>0&&rows.every(r=>r.attr&&activeFields.every(key=>!!r.attr?.[key]));
 const unique=new Set(rows.map(r=>JSON.stringify(activeFields.map(key=>r.attr?.[key])))).size===rows.length;
 const structured=complete&&unique;
 const choices=rows.map(r=>({id:r.offer.variant_id,available:available(r.offer),values:r.attr??{color_ar:null,size_ar:null,capacity_ar:null,material_ar:null}}));
 const chosen=choices.find(r=>r.id===selectedId);
 const customRows=variants.map(offer=>({id:offer.variant_id,available:available(offer),pairs:customAttributes.find(a=>a.id===offer.variant_id)?.custom_attributes??[]}));
 const customFields=customRows[0]?.pairs.map(p=>p.name)??[];
 const customChoices=customRows.map(r=>({id:r.id,available:r.available,values:Object.fromEntries(r.pairs.map(p=>[p.name,p.value]))}));
 const customChosen=customChoices.find(r=>r.id===selectedId);
 const customStructured=!!customChosen&&customFields.length>0&&new Set(customFields).size===customFields.length&&customRows.every(r=>r.pairs.length===customFields.length&&r.pairs.every((p,i)=>p.name===customFields[i]))&&new Set(customChoices.map(r=>JSON.stringify(customFields.map(k=>r.values[k])))).size===customChoices.length;
 function option(label:string,checked:boolean,blocked:boolean,onPress:()=>void,key:string,swatch?:string){
  return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label+(blocked?' — غير متوفر':'')} accessibilityState={{selected:checked,disabled:blocked||disabled}} disabled={blocked||disabled} onPress={onPress} className="min-h-11 min-w-11 rounded-xl border px-3 flex-row-reverse gap-1.5 justify-center items-center" style={{backgroundColor:checked?colors.link:colors.surface,borderColor:checked?colors.link:colors.border,opacity:blocked?.45:1}} >{swatch&&<View className="size-5 rounded-full border" style={{backgroundColor:swatch,borderColor:checked?'#FFFFFF':colors.border}}/>}<AppText className="text-sm" style={{color:checked?'#FFFFFF':colors.text,fontWeight:checked?'700':'400'}}>{label}</AppText></Pressable>;
 }
 return <View className="gap-3" testID="product-variants">
 {customStructured?customFields.map(field=>{
 const values=[...new Set(customChoices.map(r=>r.values[field]).filter((v):v is string=>!!v))];
 return <View key={field} className="gap-1.5"><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>{field+': '+(customChosen?.values[field]??'')}</AppText><View className="flex-row-reverse flex-wrap gap-2">{values.map(value=>{
 const match=resolveVariantOption(customChoices,customFields,customChosen,field,value);
 return option(value,customChosen?.values[field]===value,!match,()=>{if(!match||match.id===selectedId)return;const changes=customFields.filter(k=>k!==field&&match.values[k]!==customChosen?.values[k]).map(k=>k+': '+match.values[k]);setChanged(changes.length?{id:match.id,message:'تم تحديث '+changes.join('، ')+' لتوفر هذا الخيار. راجع السعر والاختيارات قبل الإضافة.'}:null);onSelect(match.id)},field+':'+value);
 })}</View></View>;
 }):structured?activeFields.map(field=>{
 const values=[...new Set(rows.map(r=>r.attr?.[field]).filter((v):v is string=>!!v))];
 return <View key={field} className="gap-1.5"><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>{variantAttributeLabels[field]+': '+(selected?.[field]??'')}</AppText>
 <View className="flex-row-reverse flex-wrap gap-2">{values.map(value=>{
 const match=resolveVariantOption(choices,activeFields,chosen,field,value);
 return option(value,selected?.[field]===value,!match,()=>{if(!match||match.id===selectedId)return;const changes=activeFields.filter(k=>k!==field&&match.values[k]!==selected?.[k]).map(k=>variantAttributeLabels[k]+': '+match.values[k]);setChanged(changes.length?{id:match.id,message:'تم تحديث '+changes.join('، ')+' لتوفر هذا الخيار. راجع السعر والاختيارات قبل الإضافة.'}:null);onSelect(match.id)},field+':'+value,field==='color_ar'?colorFor(value):undefined);
 })}</View></View>;
 }):null}
 {(structured||customStructured)&&changed?.id===selectedId&&<AppText accessibilityLiveRegion="polite" className="text-xs text-right" style={{color:colors.muted}}>{changed.message}</AppText>}
 {(structured||customStructured)&&<Pressable accessibilityRole="button" accessibilityState={{expanded:showAll}} onPress={()=>setShowAll(v=>!v)} className="min-h-11 justify-center"><AppText className="text-xs text-right" style={{color:colors.link}}>{showAll?'إخفاء الخيارات الكاملة':'عرض كل الخيارات والأسعار'}</AppText></Pressable>}
 {(!(structured||customStructured)||showAll||!variants.some(v=>v.variant_id===selectedId&&available(v)))&&<View className="gap-1.5"><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>{structured||customStructured?'كل الخيارات والأسعار':'اختر النوع المناسب'}</AppText><View className="flex-row-reverse flex-wrap gap-2">{variants.map(v=>option(v.variant_name+' · '+formatCatalogPrice(v.display_price,v.currency_code)+(available(v)?'':' — غير متوفر'),v.variant_id===selectedId,!available(v),()=>{setChanged(null);onSelect(v.variant_id)},v.variant_id,presentation.find(p=>p.id===v.variant_id)?.color_hex??undefined))}</View></View>}
 {(structured||customStructured)&&<AppText className="text-xs text-right" style={{color:colors.muted}}>الخيارات الباهتة غير متوفرة حالياً. يتغير السعر والصورة حسب اختيارك.</AppText>}
 </View>;
}
