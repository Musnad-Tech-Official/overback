import type {ReactNode} from 'react';
import {View,ScrollView,KeyboardAvoidingView,Platform,Pressable,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Link} from 'expo-router';
import {theme} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {BrandMark} from './brand';
import {Icon,type IconName} from './icons';
import {OnboardingArt} from './onboarding-art';

export function AuthLayout({title,description,children,footer,backLabel='العودة إلى المتجر'}:{title:string;description?:string;children:ReactNode;footer?:ReactNode;backLabel?:string}){
 const {colors,mode}=useTheme(),{width}=useWindowDimensions(),wide=width>=900;
 return <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}>
 <KeyboardAvoidingView className="flex-1" behavior={Platform.OS==='ios'?'padding':undefined}>
 <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName={"grow "+(wide?"justify-center p-8":"justify-start px-4 py-2")}>
 <View className={"w-full max-w-[980px] self-center "+(wide?"flex-row-reverse gap-8 items-center":"flex-col items-stretch")}>
 {wide&&<View className="flex-1 min-h-[490px] rounded-3xl p-6 justify-center gap-3" style={{backgroundColor:theme.brand.primary}}>
 <View className="h-[270px]"><OnboardingArt kind="discover"/></View>
 <AppText style={{fontSize:28,lineHeight:36,fontWeight:'700',color:theme.brand.onPrimary,textAlign:'center'}}>تسوّق بطريقتك</AppText>
 <AppText style={{fontSize:16,lineHeight:24,color:theme.brand.onPrimary,textAlign:'center'}}>كل ما تحتاجه، في مكان واحد.</AppText>
 </View>}
 <View testID="auth-form-layout" className={"self-center gap-3 max-w-[440px] "+(wide?"flex-1 px-4 py-3":"w-full")}>
 <View className="flex-row-reverse items-center"><Link href="/" asChild><Pressable accessibilityRole="link" accessibilityLabel={backLabel} className="size-11 items-center justify-center rounded-xl"><Icon name="arrow-right" size={22} color={colors.text}/></Pressable></Link></View>
 <View testID="auth-brand" className="items-center gap-1"><BrandMark size={68} inverse={mode==='dark'}/><AppText accessibilityRole="header" style={{color:colors.text,fontSize:25,lineHeight:32,fontWeight:'700',textAlign:'center'}}>{title}</AppText>{description&&<AppText style={{fontSize:14,lineHeight:20,color:colors.muted,textAlign:'center'}}>{description}</AppText>}</View>
 <View className="gap-3">{children}</View>
 {footer&&<View className="gap-2">{footer}</View>}
 </View></View>
 </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}

export function AuthAction({label,onPress,disabled=false,icon,align='center',accent=false}:{label:string;onPress:()=>void;disabled?:boolean;icon?:IconName;align?:'center'|'end';accent?:boolean}){
 const {colors}=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} className={"min-h-11 flex-row-reverse items-center gap-1.5 px-1 "+(align==='end'?"self-end justify-end":"justify-center")} style={{opacity:disabled?.5:1}}>{icon&&<Icon name={icon} size={17} color={colors.link}/>}<AppText style={{fontSize:14,color:colors.link,fontWeight:'700',textAlign:'center',backgroundColor:accent?theme.brand.accent:undefined,paddingHorizontal:accent?6:0,borderRadius:theme.radius.small,...(accent?{color:theme.brand.ink}:{})}}>{label}</AppText></Pressable>;
}
