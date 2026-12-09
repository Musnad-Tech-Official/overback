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
 return <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}>
 <KeyboardAvoidingView className="flex-1" behavior={Platform.OS==='ios'?'padding':undefined}>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName={"grow "+(wide?"justify-center p-8":"justify-start p-3")}>
 <View className={"w-full max-w-[980px] self-center "+(wide?"flex-row-reverse gap-6 items-center":"flex-col items-stretch")}>
 {wide&&<View className="flex-1 min-h-[490px] rounded-3xl p-6 justify-center gap-3" style={{backgroundColor:theme.brand.primary}}>
 <View className="h-[270px]"><OnboardingArt kind="discover"/></View>
 <AppText style={{fontSize:28,lineHeight:36,fontWeight:'700',color:'#FFFFFF',textAlign:'center'}}>تسوّق بطريقتك</AppText>
 <AppText style={{fontSize:16,lineHeight:24,color:'#FFFFFF',textAlign:'center'}}>كل ما تحتاجه، في مكان واحد.</AppText>
 </View>}
 <View className={"self-center gap-4 rounded-2xl max-w-[480px] "+(wide?"flex-1 p-7":"w-full p-4")} style={{backgroundColor:colors.surface}}>
 <View className="flex-row-reverse items-center justify-between gap-2">
 <View className="flex-row-reverse items-center gap-1.5"><BrandMark size={34} inverse={mode==='dark'}/><AppText className="text-lg" style={{fontWeight:'700',color:colors.text}}>أوفر باك</AppText></View>
 <Link href="/" asChild><Pressable accessibilityRole="link" className="min-h-11 flex-row-reverse items-center gap-1 px-1.5"><AppText style={{fontSize:13,color:colors.link,fontWeight:'700'}}>{backLabel}</AppText><Icon name="chevron" size={17} color={colors.link}/></Pressable></Link>
 </View>
 <View className="items-center pt-1"><BrandMark size={72} inverse={mode==='dark'}/></View><View className="gap-1.5"><AppText accessibilityRole="header" style={{color:colors.text,fontSize:24,lineHeight:32,fontWeight:'700',textAlign:'right'}}>{title}</AppText>{description&&<AppText style={{fontSize:14,lineHeight:21,color:colors.muted,textAlign:'right'}}>{description}</AppText>}</View>
 <View className="gap-3">{children}</View>
 {footer&&<View className="border-t pt-2.5 gap-1.5" style={{borderColor:colors.border}}>{footer}</View>}
 </View></View>
 </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

export function AuthAction({label,onPress,disabled=false}:{label:string;onPress:()=>void;disabled?:boolean}){
 const {colors}=useTheme();return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} className="min-h-11 justify-center items-center px-2" style={{opacity:disabled?.5:1}}><AppText style={{fontSize:14,color:colors.link,fontWeight:'700',textAlign:'center'}}>{label}</AppText></Pressable>;
}
