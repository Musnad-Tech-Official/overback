import {useRef,useState} from 'react';
import {View,Pressable,Platform,type GestureResponderEvent,type ViewProps} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {formatCatalogPrice} from '../lib/catalog';
import {normalizePriceInput,clamp,rangeValues,priceAtRatio,nearestThumb,constrainedPrice,type PriceThumb} from '../lib/price-range';
import type {Currency} from '../state/catalog-state';
import {Field} from './ui';

const inset=14;
function DualPriceTrack({min,max,lower,upper,onMin,onMax,currency}:{min:string;max:string;lower:number;upper:number;onMin:(v:string)=>void;onMax:(v:string)=>void;currency:Currency}){
 const {colors}=useTheme(),[width,setWidth]=useState(0),[active,setActive]=useState<PriceThumb|null>(null);
 const drag=useRef<{thumb:PriceThumb;startX:number;localX:number}|null>(null),last=useRef<PriceThumb>('min');
 const values=rangeValues(min,max,lower,upper),decimals=currency==='YER'?0:2,span=upper-lower,trackWidth=Math.max(0,width-2*inset);
 const step=Math.max(10**(-decimals),Math.round(span*10**decimals/100)/10**decimals);
 const ratio=(v:number)=>(v-lower)/span;
 const position=(v:number)=>inset+trackWidth*(1-ratio(v));
 const price=(v:number)=>formatCatalogPrice(v.toFixed(decimals),currency);
 const change=(thumb:PriceThumb,value:number)=>{last.current=thumb;const next=constrainedPrice(thumb,value,values.min,values.max,lower,upper).toFixed(decimals);if(thumb==='min')onMin(next);else onMax(next)};
 const valueAt=(x:number)=>priceAtRatio(1-clamp((x-inset)/Math.max(1,trackWidth),0,1),lower,upper,decimals);
 const start=(e:GestureResponderEvent)=>{if(trackWidth<=0)return;const x=e.nativeEvent.locationX,v=valueAt(x),thumb=nearestThumb(v,values.min,values.max,last.current);drag.current={thumb,startX:e.nativeEvent.pageX,localX:x};setActive(thumb);change(thumb,v)};
 const move=(e:GestureResponderEvent)=>{const d=drag.current;if(d)change(d.thumb,valueAt(d.localX+e.nativeEvent.pageX-d.startX))};
 const end=()=>{drag.current=null;setActive(null)};
 const adjust=(thumb:PriceThumb,delta:number)=>change(thumb,values[thumb]+delta);
 const thumbLabel=(t:PriceThumb)=>t==='min'?'الحد الأدنى':'الحد الأعلى';
 const keyboard=(t:PriceThumb)=>Platform.OS==='web'?{onKeyDown:(e:Parameters<NonNullable<ViewProps['onKeyDown']>>[0])=>{const k=(e as unknown as {key?:string}).key??(e.nativeEvent as unknown as {key?:string})?.key;if(!k)return;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(k))return;e.preventDefault();if(k==='Home'||k==='End')change(t,k==='Home'?lower:upper);else adjust(t,k==='ArrowLeft'||k==='ArrowUp'?step:-step)}}:{};
 return <View testID="dual-price-range" className="gap-2">
 <View className="flex-row-reverse justify-between"><AppText style={{color:colors.link}}>{price(values.min)}</AppText><AppText style={{color:colors.link}}>{price(values.max)}</AppText></View>
 <View testID="price-range-track" className="h-12 justify-center" onLayout={e=>setWidth(e.nativeEvent.layout.width)} onStartShouldSetResponder={()=>true} onResponderGrant={start} onResponderMove={move} onResponderRelease={end} onResponderTerminate={end} onResponderTerminationRequest={()=>false} style={Platform.OS==='web'?({touchAction:'none'} as never):undefined}>
 <View pointerEvents="none" className="absolute h-1.5 rounded-full" style={{left:inset,right:inset,backgroundColor:colors.border}}/><View pointerEvents="none" className="absolute h-1.5 rounded-full" style={{left:position(values.max),width:Math.max(0,position(values.min)-position(values.max)),backgroundColor:colors.link}}/>
 {(['min','max'] as const).map(t=><View key={t} pointerEvents="none" className="absolute size-6 rounded-full" style={{left:position(values[t])-12,backgroundColor:colors.link,borderWidth:2,borderColor:colors.surface,zIndex:active===t?2:1}}/>)}
 </View>
 <View className="flex-row-reverse gap-2">{(['min','max'] as const).map(t=><View key={t} className="flex-1 gap-1"><View accessible focusable accessibilityRole="adjustable" accessibilityLabel={thumbLabel(t)} accessibilityValue={{min:Math.round((t==='min'?lower:values.min)*10**decimals),max:Math.round((t==='min'?values.max:upper)*10**decimals),now:Math.round(values[t]*10**decimals),text:price(values[t])}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={e=>adjust(t,e.nativeEvent.actionName==='increment'?step:-step)} {...keyboard(t)}><AppText className="text-center text-xs" style={{color:colors.muted}}>{thumbLabel(t)}</AppText></View><View className="flex-row-reverse gap-1">{([-1,1] as const).map(sign=><Pressable key={sign} accessibilityRole="button" accessibilityLabel={(sign<0?'تقليل ':'زيادة ')+thumbLabel(t)} onPress={()=>adjust(t,sign*step)} className="flex-1 min-h-11 items-center justify-center rounded-lg" style={{backgroundColor:colors.background}}><AppText style={{color:colors.link}}>{sign<0?'−':'+'}</AppText></Pressable>)}</View></View>)}</View>
 </View>;
}
export function CatalogPriceRange({min,max,onMin,onMax,bounds,currency}:{min:string;max:string;onMin:(v:string)=>void;onMax:(v:string)=>void;bounds?:{min_price:string|null;max_price:string|null};currency:Currency}){
 const {colors}=useTheme(),lower=Number(bounds?.min_price),upper=Number(bounds?.max_price),usable=!!bounds?.min_price&&!!bounds?.max_price&&Number.isFinite(lower)&&Number.isFinite(upper)&&upper>lower;
 return <View className="gap-2"><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>نطاق السعر ({currency==='YER'?'ر.ي':currency==='SAR'?'ر.س':'دولار'})</AppText>{usable&&<DualPriceTrack min={min} max={max} lower={lower} upper={upper} onMin={onMin} onMax={onMax} currency={currency}/>}<View className="flex-row-reverse gap-2"><View className="flex-1"><Field label="من" value={min} onChangeText={v=>onMin(normalizePriceInput(v))} keyboardType="decimal-pad" maxLength={15}/></View><View className="flex-1"><Field label="إلى" value={max} onChangeText={v=>onMax(normalizePriceInput(v))} keyboardType="decimal-pad" maxLength={15}/></View></View></View>;
}
