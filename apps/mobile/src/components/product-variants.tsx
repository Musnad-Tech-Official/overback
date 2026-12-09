import {useState} from 'react';
import {View,Pressable} from 'react-native';
import {variantAttributeFields,variantAttributeLabels,variantAttributeRowSchema} from '@overback/validation';
import type {Offer} from '@overback/types';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
type Attribute=ReturnType<typeof variantAttributeRowSchema.parse>;
const fields=variantAttributeFields;
export function ProductVariants({variants,attributes,selectedId,disabled,onSelect}:{variants:Offer[];attributes:Attribute[];selectedId:string;disabled:boolean;onSelect:(id:string)=>void}){
 const [showAll,setShowAll]=useState(false);
 const {colors}=useTheme(),selected=attributes.find(a=>a.id===selectedId),rows=variants.map(offer=>({offer,attr:attributes.find(a=>a.id===offer.variant_id)}));
 if(variants.length<2)return null;
 const activeFields=fields.filter(key=>rows.some(r=>!!r.attr?.[key]));
 const complete=!!selected&&activeFields.length>0&&rows.every(r=>r.attr&&activeFields.every(key=>!!r.attr?.[key]));
 const unique=new Set(rows.map(r=>JSON.stringify(activeFields.map(key=>r.attr?.[key])))).size===rows.length;
 const structured=complete&&unique;
 function option(label:string,checked:boolean,blocked:boolean,onPress:()=>void,key:string,swatch?:string){
  return <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:checked,disabled:blocked||disabled}} disabled={blocked||disabled} onPress={onPress} className="min-h-11 min-w-11 rounded-xl border px-3 flex-row-reverse gap-1.5 justify-center items-center" style={{backgroundColor:checked?colors.link:colors.surface,borderColor:checked?colors.link:colors.border,opacity:blocked?.45:1}} >{swatch&&<View className="size-5 rounded-full border" style={{backgroundColor:swatch,borderColor:checked?'#FFFFFF':colors.border}}/>}<AppText className="text-sm" style={{color:checked?'#FFFFFF':colors.text,fontWeight:checked?'700':'400'}}>{label}</AppText></Pressable>;
 }
 return <View className="gap-3" testID="product-variants">
 {structured?activeFields.map(field=>{
 const values=[...new Set(rows.map(r=>r.attr?.[field]).filter((v):v is string=>!!v))];
 return <View key={field} className="gap-1.5"><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>{variantAttributeLabels[field]+': '+(selected?.[field]??'')}</AppText>
 <View className="flex-row-reverse flex-wrap gap-2">{values.map(value=>{
 const match=rows.find(r=>r.offer.in_stock&&r.attr?.[field]===value&&activeFields.every(k=>k===field||r.attr?.[k]===selected?.[k]));
 return option(value,selected?.[field]===value,!match,()=>{if(match)onSelect(match.offer.variant_id)},field+':'+value,field==='color_ar'&&/^#[0-9a-f]{6}$/i.test(value)?value:undefined);
 })}</View></View>;
 }):null}
 {structured&&<Pressable accessibilityRole="button" accessibilityState={{expanded:showAll}} onPress={()=>setShowAll(v=>!v)} className="min-h-11 justify-center"><AppText className="text-xs text-right" style={{color:colors.link}}>{showAll?'إخفاء كل التركيبات':'عرض كل التركيبات'}</AppText></Pressable>}
 {(!structured||showAll||!variants.find(v=>v.variant_id===selectedId)?.in_stock)&&<View className="gap-1.5"><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>{structured?'كل التركيبات المتاحة':'الخيارات المتاحة'}</AppText><View className="flex-row-reverse flex-wrap gap-2">{variants.map(v=>option(v.variant_name+(v.in_stock?'':' — غير متوفر'),v.variant_id===selectedId,!v.in_stock,()=>onSelect(v.variant_id),v.variant_id))}</View></View>}
 {structured&&<AppText className="text-xs text-right" style={{color:colors.muted}}>تظهر التركيبات غير المتوفرة باللون الباهت.</AppText>}
 </View>;
}
