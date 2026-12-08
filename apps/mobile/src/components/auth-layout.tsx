import type {ReactNode} from 'react';
import {View,ScrollView,KeyboardAvoidingView,Platform,Pressable,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Link} from 'expo-router';
import {theme} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {BrandMark} from './brand';
import {Icon} from './icons';
import {OnboardingArt} from './onboarding-art';

export function AuthLayout({title,description,children,footer,backLabel='المتجر'}:{title:string;description?:string;children:ReactNode;footer?:ReactNode;backLabel?:string}){
 const {colors,mode}=useTheme(),{width}=useWindowDimensions(),wide=width>=900;
 return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
 <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,justifyContent:'center',padding:wide?32:16}}>
 <View style={{width:'100%',maxWidth:980,alignSelf:'center',flexDirection:wide?'row-reverse':'column',gap:wide?24:0,alignItems:wide?'center':'stretch'}}>
 {wide&&<View style={{flex:1,minHeight:490,borderRadius:24,backgroundColor:theme.brand.primary,padding:24,justifyContent:'center',gap:12}}>
 <View style={{height:270}}><OnboardingArt kind="discover"/></View>
 <AppText style={{fontSize:28,lineHeight:36,fontWeight:'700',color:'#FFFFFF',textAlign:'center'}}>تسوّق بطريقتك</AppText>
 <AppText style={{fontSize:16,lineHeight:24,color:'#FFFFFF',textAlign:'center'}}>كل ما تحتاجه، في مكان واحد.</AppText>
 </View>}
 <View className="self-center gap-4 rounded-3xl" style={{flex:wide?1:undefined,width:wide?undefined:'100%',maxWidth:480,padding:wide?28:20,backgroundColor:colors.surface}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:6}}><BrandMark size={38} inverse={mode==='dark'}/><AppText style={{fontSize:22,fontWeight:'700',color:colors.text}}>overback</AppText></View>
 <Link href="/" asChild><Pressable accessibilityRole="link" style={{minHeight:44,flexDirection:'row-reverse',alignItems:'center',gap:4,paddingHorizontal:6}}><AppText style={{fontSize:13,color:colors.link,fontWeight:'700'}}>{backLabel}</AppText><Icon name="chevron" size={17} color={colors.link}/></Pressable></Link>
 </View>
 <View style={{gap:6,paddingTop:10}}><AppText accessibilityRole="header" style={{color:colors.text,fontSize:24,lineHeight:32,fontWeight:'700',textAlign:'right'}}>{title}</AppText>{description&&<AppText style={{fontSize:14,lineHeight:21,color:colors.muted,textAlign:'right'}}>{description}</AppText>}</View>
 <View className="gap-3">{children}</View>
 {footer&&<View style={{borderTopWidth:1,borderColor:colors.border,paddingTop:10,gap:6}}>{footer}</View>}
 </View></View>
 </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

export function AuthAction({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){
 const {colors}=useTheme();return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:8,opacity:disabled?.5:1}}><AppText style={{fontSize:14,color:colors.link,fontWeight:'700',textAlign:'center'}}>{label}</AppText></Pressable>;
}
