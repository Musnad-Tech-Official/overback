import {useState,useRef} from 'react';
import Animated from 'react-native-reanimated';
import {enterPanel,AnimatedDot} from './motion';
import {View,Pressable,ScrollView,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {BrandMark} from './brand';
import {Button} from './ui';
import {OnboardingArt,type IntroArt} from './onboarding-art';
const slides:{art:IntroArt;kicker:string;title:string;description:string}[]=[
 {art:'discover',kicker:'تسوّق بطريقتك',title:'كل ما تحتاجه، في مكان واحد',description:'اكتشف تشكيلة متنوعة من المنتجات والأقسام في متجر أوفر باك.'},
 {art:'browse',kicker:'اختيار أسهل',title:'اعثر على ما يعجبك بسهولة',description:'تصفّح الأقسام وابحث عن المنتجات، واحفظ اختياراتك في المفضلة والسلة.'},
 {art:'delivery',kicker:'أقرب إليك',title:'من منطقتك إلى باب منزلك',description:'حدد منطقة التوصيل، وتابع حالة طلبك من التجهيز وحتى الاستلام.'},
 {art:'start',kicker:'تجربة مريحة',title:'جاهز لتبدأ التسوّق؟',description:'تصفّح كضيف بحرية، وأنشئ حساباً عندما تكون جاهزاً لإتمام طلبك.'}
];
export function OnboardingFlow({onComplete,preview=false}:{onComplete:()=>void;preview?:boolean}){
 const {colors,mode}=useTheme(),{height}=useWindowDimensions();
 const [step,setStep]=useState(0),touch=useRef<{x:number;y:number}|null>(null);const slide=slides[step]!,last=step===slides.length-1;
 return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
 <View className="w-full flex-1 self-center px-6" style={{maxWidth:500}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',paddingVertical:8}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:5}}><BrandMark size={38} inverse={mode==='dark'}/><AppText style={{fontSize:21,fontWeight:'700',color:colors.text}}>overback</AppText></View>
 <Pressable accessibilityRole="button" onPress={onComplete} style={{minHeight:44,justifyContent:'center',paddingHorizontal:8}}><AppText style={{color:colors.muted,fontSize:14,fontWeight:'700'}} >{preview?'إغلاق المعاينة':'تخطي'}</AppText></Pressable></View>
 <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{flexGrow:1,justifyContent:'center',paddingVertical:12}} onTouchStart={e=>{touch.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY}}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const dx=e.nativeEvent.pageX-start.x,dy=e.nativeEvent.pageY-start.y;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5)setStep(i=>Math.max(0,Math.min(slides.length-1,i+(dx>0?1:-1))))}}><Animated.View key={step} entering={enterPanel} className="gap-4">
 <View style={{height:Math.max(160,Math.min(300,height*.37)),width:'100%',maxWidth:370,alignSelf:'center'}}><OnboardingArt kind={slide.art}/></View>
 <AppText style={{color:colors.link,fontSize:14,fontWeight:'700',textAlign:'center'}}>{slide.kicker}</AppText>
 <AppText accessibilityRole="header" style={{color:colors.text,fontSize:28,fontWeight:'700',lineHeight:36,textAlign:'center'}}>{slide.title}</AppText>
 <AppText accessibilityLiveRegion="polite" style={{color:colors.muted,fontSize:16,lineHeight:25,textAlign:'center'}}>{slide.description}</AppText>
 </Animated.View></ScrollView>
 <View style={{gap:12,paddingBottom:16,paddingTop:6}}>
 <View accessibilityLabel={'الصفحة '+(step+1)+' من '+slides.length} style={{flexDirection:'row-reverse',justifyContent:'center',alignItems:'center',gap:6}}>{slides.map((s,i)=><Pressable key={s.art} accessibilityRole="button" accessibilityLabel={'الصفحة '+(i+1)} accessibilityState={{selected:step===i}} onPress={()=>setStep(i)} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><AnimatedDot selected={step===i} active={theme.brand.primary} inactive={colors.border}/></Pressable>)}</View>
 <Button label={last?'ابدأ التسوّق':'التالي'} onPress={()=>last?onComplete():setStep(i=>Math.min(slides.length-1,i+1))}/>
 {step>0&&<Button label="السابق" variant="ghost" onPress={()=>setStep(i=>Math.max(0,i-1))}/>}
 </View></View></SafeAreaView>;
}
