import {Pressable,View,type ImageSourcePropType,Image} from 'react-native';
import {useEffect,useState,type ReactNode} from 'react';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {MotionPressable,SelectionIndicator} from './motion';
export function CheckoutSteps({phase}:{phase:1|2|3}){
 const {colors}=useTheme();
 return <View accessibilityLabel={'الخطوة '+phase+' من 3'} style={{flexDirection:'row-reverse',justifyContent:'space-between',gap:8,paddingVertical:6}}>
 {['التوصيل','الدفع','التأكيد'].map((label,i)=><View key={label} style={{flex:1,alignItems:'center',gap:6}}><View style={{height:4,width:'100%',borderRadius:4,backgroundColor:i<phase?colors.link:colors.border}}/><AppText style={{fontSize:12,fontWeight:i+1===phase?'700':'400',color:i<phase?colors.link:colors.muted,textAlign:'center'}}>{i+1+'. '+label}</AppText></View>)}
 </View>;
}
export function ChoiceCard({title,description,selected=false,disabled=false,onPress,leading,readOnly=false}:{title:string;description?:string;selected?:boolean;disabled?:boolean;onPress:()=>void;leading?:ReactNode;readOnly?:boolean}){
 const {colors}=useTheme();
 return <MotionPressable accessibilityRole="radio" accessibilityLabel={title+(description?'، '+description:'')} accessibilityState={{checked:selected,disabled:disabled||readOnly}} disabled={disabled||readOnly} onPress={onPress} style={{flexDirection:'row-reverse',alignItems:'center',gap:10,minHeight:52,padding:10,borderRadius:10,borderWidth:1,borderColor:selected?colors.link:colors.border,backgroundColor:colors.surface,opacity:disabled?.55:1}}>
 {leading}<View style={{flex:1,minWidth:0,gap:4}}><AppText style={{fontWeight:'700',fontSize:14,color:colors.text,textAlign:'right'}}>{title}</AppText>{description&&<AppText style={{fontSize:13,color:colors.muted,textAlign:'right',lineHeight:18}}>{description}</AppText>}</View><View style={{width:22,height:22,borderRadius:11,borderWidth:1.5,borderColor:selected?colors.link:colors.border,alignItems:'center',justifyContent:'center'}}><SelectionIndicator selected={selected} color={colors.link+'18'}/>{selected&&<Icon name="check" size={16} color={colors.link}/>}</View></MotionPressable>;
}
export function AmountRow({label,value,total=false}:{label:string;value:string;total?:boolean}){
 const {colors}=useTheme();
 return <View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center',gap:8,...(total?{paddingTop:8,borderTopWidth:1,borderColor:colors.border}:{})}}><AppText style={{flex:1,color:total?colors.text:colors.muted,fontWeight:total?'700':'400',textAlign:'right'}}>{label}</AppText><AppText style={{flexShrink:1,color:total?colors.link:colors.text,fontWeight:'700',fontSize:total?18:14,textAlign:'left'}}>{value}</AppText></View>;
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
