import {useState} from 'react';
import {View,Pressable,type GestureResponderEvent} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {formatCatalogPrice} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {Field} from './ui';

function PriceTrack({label,lower,upper,value,onChange,currency}:{label:string;lower:number;upper:number;value:number;onChange:(v:string)=>void;currency:Currency}){
 const {colors}=useTheme(),[width,setWidth]=useState(0);
 const span=upper-lower,step=Math.max(currency==='YER'?1:.01,Math.round(span/100*(currency==='YER'?1:100))/(currency==='YER'?1:100));
 const current=Math.min(upper,Math.max(lower,value)),ratio=span>0?(current-lower)/span:0;
 const set=(n:number)=>onChange(Math.min(upper,Math.max(lower,n)).toFixed(currency==='YER'?0:2));
 const move=(e:GestureResponderEvent)=>{if(width>0&&span>0)set(lower+Math.round((1-Math.max(0,Math.min(width,e.nativeEvent.locationX))/width)*span/step)*step)};
 return <View className="gap-1"><View className="flex-row-reverse justify-between items-center"><AppText style={{color:colors.text}}>{label}</AppText><AppText style={{color:colors.link}}>{formatCatalogPrice(current.toFixed(currency==='YER'?0:2),currency)}</AppText></View>
 <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{min:Math.round(lower*100),max:Math.round(upper*100),now:Math.round(current*100),text:formatCatalogPrice(current.toFixed(currency==='YER'?0:2),currency)}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>set(current+(e.nativeEvent.actionName==='increment'?step:-step))} onLayout={e=>setWidth(e.nativeEvent.layout.width)} onStartShouldSetResponder={()=>true} onResponderGrant={move} onResponderMove={move} className="h-11 justify-center">
 <View pointerEvents="none" className="h-1.5 rounded-full" style={{backgroundColor:colors.border}}><View className="absolute right-0 h-full rounded-full" style={{width:`${ratio*100}%` as `${number}%`,backgroundColor:colors.link}}/><View className="absolute size-5 rounded-full" style={{right:Math.max(0,Math.min(width-20,width*ratio-10)),top:-7,backgroundColor:colors.link}}/></View>
 </View><View className="flex-row-reverse gap-2 justify-between"><Pressable accessibilityRole="button" accessibilityLabel={'تقليل '+label} onPress={()=>set(current-step)} className="min-h-11 px-3 justify-center rounded-lg" style={{backgroundColor:colors.background}}><AppText style={{color:colors.link}}>−</AppText></Pressable><Pressable accessibilityRole="button" accessibilityLabel={'زيادة '+label} onPress={()=>set(current+step)} className="min-h-11 px-3 justify-center rounded-lg" style={{backgroundColor:colors.background}}><AppText style={{color:colors.link}}>+</AppText></Pressable></View></View>;
}
export function CatalogPriceRange({min,max,onMin,onMax,bounds,currency}:{min:string;max:string;onMin:(v:string)=>void;onMax:(v:string)=>void;bounds?:{min_price:string|null;max_price:string|null};currency:Currency}){
 const {colors}=useTheme(),lower=Number(bounds?.min_price),upper=Number(bounds?.max_price),usable=!!bounds?.min_price&&!!bounds?.max_price&&Number.isFinite(lower)&&Number.isFinite(upper)&&upper>lower;
 return <View className="gap-2"><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>نطاق السعر ({currency==='YER'?'ر.ي':currency==='SAR'?'ر.س':'دولار'})</AppText>{usable&&<><PriceTrack label="الحد الأدنى" lower={lower} upper={upper} value={min&&Number.isFinite(Number(min))?Number(min):lower} onChange={v=>{onMin(v);if(max&&Number(v)>Number(max))onMax(v)}} currency={currency}/><PriceTrack label="الحد الأعلى" lower={lower} upper={upper} value={max&&Number.isFinite(Number(max))?Number(max):upper} onChange={v=>{onMax(v);if(min&&Number(v)<Number(min))onMin(v)}} currency={currency}/></>}<View className="flex-row-reverse gap-2"><View className="flex-1"><Field label="من" value={min} onChangeText={onMin} keyboardType="decimal-pad" maxLength={15}/></View><View className="flex-1"><Field label="إلى" value={max} onChangeText={onMax} keyboardType="decimal-pad" maxLength={15}/></View></View></View>;
}
