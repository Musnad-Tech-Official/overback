import type {ReactNode} from 'react';
import {View,ScrollView,Pressable,useWindowDimensions,StyleSheet} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Brand,BrandMark} from './brand';
import {Icon,type IconName} from './icons';
export function StoreLayout({children,footer}:{children:ReactNode;footer?:ReactNode}){
 const {colors}=useTheme();
 return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}><View style={styles.content}>{children}</View></ScrollView>
 {footer&&<View style={{backgroundColor:colors.surface,borderColor:colors.border,borderTopWidth:1}}>{footer}</View>}
 </SafeAreaView>;
}
export function IconAction({icon,label,onPress}:{icon:IconName;label:string;onPress:()=>void}){
 const {colors}=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>[styles.action,{borderColor:colors.border,backgroundColor:colors.surface,opacity:pressed?.7:1}]}><Icon name={icon} color={colors.text}/></Pressable>;
}
export function StoreHeader({onAccount,extra}:{onAccount:()=>void;extra?:ReactNode}){
 return <View style={styles.header}><Brand/><View style={{flexDirection:'row-reverse',alignItems:'center',gap:8}}>{extra}<IconAction icon="account" label="حسابي" onPress={onAccount}/></View></View>;
}
export function HeroBanner({title,subtitle,kicker='أوفر باك',action}:{title:string;subtitle:string;kicker?:string;action?:ReactNode}){
 const {width}=useWindowDimensions(),compact=width<460;
 return <View style={[styles.hero,{padding:compact?20:32,minHeight:compact?190:240}]}><View style={{position:'absolute',left:-40,bottom:-65,width:220,height:220,borderRadius:110,backgroundColor:'#FFFFFF12'}}/><View style={{position:'absolute',left:compact?2:24,bottom:compact?0:12,opacity:.9}}><BrandMark size={compact?96:160} inverse/></View><View style={{alignSelf:'stretch',gap:10,paddingLeft:compact?72:150}}><AppText style={{color:theme.brand.accent,fontWeight:'700',fontSize:15,textAlign:'right'}}>{kicker}</AppText><AppText style={{color:theme.brand.onPrimary,fontSize:compact?25:36,lineHeight:compact?34:46,fontWeight:'700',textAlign:'right'}}>{title}</AppText><AppText style={{color:theme.brand.onPrimary,textAlign:'right',lineHeight:23,fontSize:15}}>{subtitle}</AppText>{action}</View></View>;
}
export function SectionHeading({title,action}:{title:string;action?:{label:string;onPress:()=>void}}){
 const {colors}=useTheme();return <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:12}}><AppText accessibilityRole="header" style={{color:colors.text,fontSize:21,fontWeight:'700',textAlign:'right',flexShrink:1}}>{title}</AppText>{action&&<Pressable accessibilityRole="button" onPress={action.onPress} style={{minHeight:44,justifyContent:'center'}}><AppText style={{color:colors.link,fontWeight:'700'}}>{action.label}</AppText></Pressable>}</View>;
}
export function Surface({children}:{children:ReactNode}){
 const {colors}=useTheme();return <View style={{padding:16,gap:12,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,borderRadius:20,minWidth:0}}>{children}</View>;
}
export function ProductGrid({children}:{children:ReactNode[]}){
 const {width}=useWindowDimensions();const cols=width>=1000?4:width>=650?3:width>=340?2:1;
 const maxWidth=Math.min(width-32,1160);const itemWidth=Math.floor((maxWidth-12*(cols-1))/cols);
 return <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:12}}>{children.map((child,i)=><View key={i} style={{width:itemWidth,maxWidth:'100%'}}>{child}</View>)}</View>;
}
const styles=StyleSheet.create({scroll:{flexGrow:1,paddingHorizontal:16,paddingBottom:24},content:{width:'100%',maxWidth:1160,alignSelf:'center',gap:20},header:{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8,paddingVertical:12},action:{width:48,height:48,borderWidth:1,borderRadius:16,alignItems:'center',justifyContent:'center'},hero:{backgroundColor:theme.brand.primary,borderRadius:24,overflow:'hidden',justifyContent:'center'}});
