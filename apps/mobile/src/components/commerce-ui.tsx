import {useEffect,useState,type ReactNode} from 'react';
import {Image,Pressable,View} from 'react-native';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
import {formatCatalogPrice} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {Surface} from './store-layout';
export function ProductImage({uri,label}:{uri?:string|null;label:string}){
 const {colors}=useTheme(),[failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[uri]);
 return <View style={{flex:1,width:'100%',alignItems:'center',justifyContent:'center'}}>
 {uri&&!failed?<Image accessibilityLabel={label} source={{uri}} resizeMode="contain" onError={()=>setFailed(true)} style={{width:'100%',height:'100%'}}/>:<Icon name="package" size={36} color={colors.muted}/>}
 </View>;
}
export function ChoiceCard({title,subtitle,selected=false,disabled=false,onPress,leading}:{title:string;subtitle?:string;selected?:boolean;disabled?:boolean;onPress:()=>void;leading?:ReactNode}){
 const {colors}=useTheme();
 return <Pressable accessibilityRole="radio" accessibilityState={{checked:selected,disabled}} accessibilityLabel={title+(subtitle?'، '+subtitle:'')} disabled={disabled} onPress={onPress} style={({pressed})=>({minHeight:64,flexDirection:'row-reverse',alignItems:'center',gap:12,borderWidth:1,borderColor:selected?colors.link:colors.border,borderRadius:14,padding:12,backgroundColor:colors.surface,opacity:disabled?.5:pressed?.8:1})}>
 {leading}<View style={{flex:1,minWidth:0,gap:4}}><AppText style={{fontWeight:'700',color:colors.text,textAlign:'right',fontSize:16}}>{title}</AppText>{!!subtitle&&<AppText style={{color:colors.muted,textAlign:'right',lineHeight:21}}>{subtitle}</AppText>}</View>
 <View style={{width:22,height:22,borderRadius:11,borderWidth:2,borderColor:selected?colors.link:colors.border,alignItems:'center',justifyContent:'center'}}>{selected&&<View style={{width:10,height:10,borderRadius:5,backgroundColor:colors.link}}/>}</View></Pressable>;
}
export function CheckoutSteps({step}:{step:0|1|2}){
 const {colors}=useTheme();
 return <View accessibilityLabel={['السلة','العنوان والتوصيل','الدفع'][step]} style={{flexDirection:'row-reverse',alignItems:'center',gap:8}}>
 {['السلة','العنوان','الدفع'].map((name,i)=><View key={name} style={{flex:1,gap:5,alignItems:'center'}}><View style={{height:4,borderRadius:2,alignSelf:'stretch',backgroundColor:i<=step?colors.link:colors.border}}/><AppText style={{fontSize:12,fontWeight:i===step?'700':'400',color:i===step?colors.link:colors.muted}}>{name}</AppText></View>)}</View>;
}
export function PriceSummary({currency,products,delivery,total,title='ملخص الطلب'}:{currency:Currency;products:string;delivery:string;total:string;title?:string}){
 const {colors}=useTheme();const row=(label:string,value:string,last=false)=><View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center',gap:8,...(last?{borderTopWidth:1,borderColor:colors.border,paddingTop:12}:{})}}><AppText style={{flexShrink:1,color:last?colors.text:colors.muted,fontWeight:last?'700':'400',textAlign:'right'}}>{label}</AppText><AppText style={{color:last?colors.link:colors.text,fontSize:last?21:15,fontWeight:'700',textAlign:'left',flexShrink:1}}>{formatCatalogPrice(value,currency)}</AppText></View>;
 return <Surface><AppText accessibilityRole="header" style={{color:colors.text,fontSize:18,fontWeight:'700',textAlign:'right'}}>{title}</AppText>{row('المنتجات',products)}{row('التوصيل',delivery)}{row('الإجمالي',total,true)}</Surface>;
}
