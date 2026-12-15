import {Pressable,View,type ImageSourcePropType,Image} from 'react-native';
import {useEffect,useState,type ReactNode} from 'react';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {Price} from './price';
import {theme} from '@overback/theme';
import {MotionPressable,SelectionIndicator} from './motion';
export function CheckoutSteps({phase}:{phase:1|2|3}){
 const {colors}=useTheme();
 return <View accessibilityLabel={'الخطوة '+phase+' من 3'} className="flex-row-reverse items-start gap-2 py-1">{['التوصيل','الدفع','التأكيد'].map((label,i)=>{const done=i+1<phase,active=i+1===phase;return <View key={label} className="flex-1 items-center gap-1"><View className="w-full flex-row-reverse items-center gap-1"><View className="flex-1 h-0.5" style={{backgroundColor:done?theme.brand.accent:colors.border,opacity:i===0?0:1}}/><View className="size-8 rounded-full items-center justify-center border" style={{backgroundColor:done?theme.brand.accent:active?theme.brand.primary:colors.surface,borderColor:done?theme.brand.accent:active?theme.brand.primary:colors.border}}>{done?<Icon name="check" size={16} color={theme.brand.ink}/>:<AppText style={{fontWeight:'700',color:active?theme.brand.onPrimary:colors.muted}}>{i+1}</AppText>}</View><View className="flex-1 h-0.5" style={{backgroundColor:done?theme.brand.accent:colors.border,opacity:i===2?0:1}}/></View><AppText style={{fontSize:12,fontWeight:active?'700':'400',color:active?colors.link:colors.muted,textAlign:'center'}}>{label}</AppText></View>})}</View>;
}
export function ChoiceCard({title,description,selected=false,disabled=false,onPress,leading,readOnly=false}:{title:string;description?:string;selected?:boolean;disabled?:boolean;onPress:()=>void;leading?:ReactNode;readOnly?:boolean}){
 const {colors}=useTheme();
 return <MotionPressable accessibilityRole="radio" accessibilityLabel={title+(description?'، '+description:'')} accessibilityState={{checked:selected,disabled:disabled||readOnly}} disabled={disabled||readOnly} onPress={onPress} style={{flexDirection:'row-reverse',alignItems:'center',gap:10,minHeight:52,padding:10,borderRadius:10,borderWidth:1,borderColor:selected?colors.link:colors.border,backgroundColor:colors.surface,opacity:disabled?.55:1}}>
 {leading}<View style={{flex:1,minWidth:0,gap:4}}><AppText style={{fontWeight:'700',fontSize:14,color:colors.text,textAlign:'right'}}>{title}</AppText>{description&&<AppText style={{fontSize:13,color:colors.muted,textAlign:'right',lineHeight:18}}>{description}</AppText>}</View><View style={{width:22,height:22,borderRadius:11,borderWidth:1.5,borderColor:selected?colors.link:colors.border,alignItems:'center',justifyContent:'center'}}><SelectionIndicator selected={selected} color={colors.link+'18'}/>{selected&&<Icon name="check" size={16} color={colors.link}/>}</View></MotionPressable>;
}
export function AmountRow({label,value,total=false}:{label:string;value:string;total?:boolean}){
 const {colors}=useTheme();
 return <View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center',gap:8,...(total?{paddingTop:8,borderTopWidth:1,borderColor:colors.border}:{})}}><AppText style={{flex:1,color:total?colors.text:colors.muted,fontWeight:total?'700':'400',textAlign:'right'}}>{label}</AppText>{/^\d[\d,.]*\s+(?:ر\.ي|ر\.س|دولار)$/.test(value)?<Price label={value} size={total?18:14} style={{flexShrink:1,textAlign:'left',color:total?colors.link:colors.text}}/>:<AppText style={{flexShrink:1,color:total?colors.link:colors.text,fontWeight:'700',fontSize:total?18:14,textAlign:'left'}}>{value}</AppText>}</View>;
}
/** Shared image loading: use the platform HTTP/image cache, bounded layout and fallback.
 * Do not save authenticated receipts or signed private URLs through this public catalog component.
 */
export function ProductImage({source,label,fit='contain'}:{source?:ImageSourcePropType;label?:string;fit?:'contain'|'cover'}){
 const {colors}=useTheme(),[failed,setFailed]=useState(false),[loading,setLoading]=useState(!!source);
 const identity=typeof source==='object'&&source!==null&&!Array.isArray(source)&&'uri' in source?source.uri:source;
 useEffect(()=>{setFailed(false);setLoading(!!source)},[identity]);
 const resolved=typeof source==='object'&&source!==null&&!Array.isArray(source)&&'uri' in source?{...source,cache:'default' as const}:source;
 if(!source||failed)return <View className="flex-1 items-center justify-center"><Icon name="package" size={40} color={colors.muted}/></View>;
 return <View className="flex-1 w-full overflow-hidden items-center justify-center">
 {loading&&<View pointerEvents="none" className="absolute inset-0 items-center justify-center" style={{backgroundColor:colors.background}}><Icon name="package" size={28} color={colors.muted}/></View>}
 <Image source={resolved} accessibilityLabel={label} resizeMode={fit} onLoadStart={()=>setLoading(true)} onLoadEnd={()=>setLoading(false)} onError={()=>{setFailed(true);setLoading(false)}} className="w-full h-full" fadeDuration={100}/>
 </View>;
}
