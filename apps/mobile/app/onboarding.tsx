import {useState} from 'react';
import {View,Pressable,ScrollView,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme} from '@overback/theme';
import {AppText} from '../src/theme/typography';
import {useTheme} from '../src/theme/theme-provider';
import {useIntroStore} from '../src/state/app-state';
import {BrandMark} from '../src/components/brand';
import {Button} from '../src/components/ui';
import {OnboardingArt,type IntroArt} from '../src/components/onboarding-art';
const slides:{art:IntroArt;kicker:string;title:string;description:string}[]=[
 {art:'discover',kicker:'تسوّق بطريقتك',title:'كل ما تحتاجه، في مكان واحد',description:'اكتشف تشكيلة متنوعة من المنتجات والأقسام في متجر أوفر باك.'},
 {art:'browse',kicker:'اختيار أسهل',title:'اعثر على ما يعجبك بسهولة',description:'تصفّح الأقسام وابحث عن المنتجات، واحفظ اختياراتك في المفضلة والسلة.'},
 {art:'delivery',kicker:'أقرب إليك',title:'من منطقتك إلى باب منزلك',description:'حدد منطقة التوصيل، وتابع حالة طلبك من التجهيز وحتى الاستلام.'},
 {art:'start',kicker:'تجربة مريحة',title:'جاهز لتبدأ التسوّق؟',description:'تصفّح كضيف بحرية، وأنشئ حساباً عندما تكون جاهزاً لإتمام طلبك.'}
];
export default function Onboarding(){
 const {colors,mode}=useTheme(),{height}=useWindowDimensions();
 const complete=useIntroStore(s=>s.complete),[step,setStep]=useState(0);const slide=slides[step]!,last=step===slides.length-1;
 return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
 <View style={{width:'100%',maxWidth:500,alignSelf:'center',flex:1,paddingHorizontal:22}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',paddingVertical:8}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:5}}><BrandMark size={38} inverse={mode==='dark'}/><AppText style={{fontSize:21,fontWeight:'700',color:colors.text}}>overback</AppText></View>
 <Pressable accessibilityRole="button" onPress={complete} style={{minHeight:44,justifyContent:'center',paddingHorizontal:8}}><AppText style={{color:colors.muted,fontSize:14,fontWeight:'700'}}>تخطي</AppText></Pressable></View>
 <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{flexGrow:1,justifyContent:'center',gap:14,paddingVertical:12}}>
 <View style={{height:Math.max(160,Math.min(300,height*.37)),width:'100%',maxWidth:370,alignSelf:'center'}}><OnboardingArt kind={slide.art}/></View>
 <AppText style={{color:colors.link,fontSize:14,fontWeight:'700',textAlign:'center'}}>{slide.kicker}</AppText>
 <AppText accessibilityRole="header" style={{color:colors.text,fontSize:28,fontWeight:'700',lineHeight:36,textAlign:'center'}}>{slide.title}</AppText>
 <AppText accessibilityLiveRegion="polite" style={{color:colors.muted,fontSize:16,lineHeight:25,textAlign:'center'}}>{slide.description}</AppText>
 </ScrollView>
 <View style={{gap:12,paddingBottom:16,paddingTop:6}}>
 <View accessibilityLabel={'الصفحة '+(step+1)+' من '+slides.length} style={{flexDirection:'row-reverse',justifyContent:'center',alignItems:'center',gap:6}}>{slides.map((s,i)=><Pressable key={s.art} accessibilityRole="button" accessibilityLabel={'الصفحة '+(i+1)} accessibilityState={{selected:step===i}} onPress={()=>setStep(i)} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><View style={{width:step===i?28:8,height:8,borderRadius:4,backgroundColor:step===i?theme.brand.primary:colors.border}}/></Pressable>)}</View>
 <Button label={last?'ابدأ التسوّق':'التالي'} onPress={()=>last?complete():setStep(i=>Math.min(slides.length-1,i+1))}/>
 {step>0&&<Button label="السابق" variant="ghost" onPress={()=>setStep(i=>Math.max(0,i-1))}/>}
 </View></View></SafeAreaView>;
}
