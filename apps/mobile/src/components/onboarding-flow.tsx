import {useState,useRef} from 'react';
import Animated from 'react-native-reanimated';
import {enterPanel,AnimatedDot} from './motion';
import {View,Pressable,ScrollView,useWindowDimensions} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {BrandMark} from './brand';
import {Button} from './ui';
import {OnboardingArt,type IntroArt} from './onboarding-art';

const slides:{art:IntroArt;title:string;description:string}[]=[
 {art:'discover',title:'كل ما تحتاجه، في مكان واحد',description:'اكتشف تشكيلة متنوعة من المنتجات والأقسام في متجر أوفر باك.'},
 {art:'browse',title:'اعثر على ما يعجبك بسهولة',description:'تصفّح الأقسام وابحث عن المنتجات، واحفظ اختياراتك في المفضلة والسلة.'},
 {art:'delivery',title:'من منطقتك إلى باب منزلك',description:'حدد منطقة التوصيل، وتابع حالة طلبك من التجهيز وحتى الاستلام.'},
 {art:'start',title:'جاهز لتبدأ التسوّق؟',description:'تصفّح كضيف بحرية، وأنشئ حساباً عندما تكون جاهزاً لإتمام طلبك.'}
];

export function OnboardingFlow({onComplete,preview=false}:{onComplete:()=>void;preview?:boolean}){
 const {colors,mode}=useTheme(),{width,height}=useWindowDimensions(),insets=useSafeAreaInsets();
 const [step,setStep]=useState(0),touch=useRef<{x:number;y:number}|null>(null);
 const slide=slides[step]!,last=step===slides.length-1;
 const usableHeight=Math.max(0,height-insets.top-insets.bottom);
 const compact=usableHeight<700;
 const artWidth=Math.max(1,Math.min(460,width-insets.left-insets.right-8));
 const artHeight=Math.min(artWidth*260/320,Math.max(100,usableHeight*.52));
 function move(delta:number){setStep(i=>Math.max(0,Math.min(slides.length-1,i+delta)))}
 return <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}>
  <View className="w-full max-w-[520px] flex-1 self-center">
   <View className="flex-row-reverse items-center justify-between px-5 py-2">
    <View className="flex-row-reverse items-center gap-1.5"><BrandMark size={38} inverse={mode==='dark'}/><AppText className="text-xl" style={{fontWeight:'700',color:colors.text}}>أوفر باك</AppText></View>
    <Pressable accessibilityRole="button" onPress={onComplete} className="min-h-11 justify-center px-2"><AppText className="text-sm" style={{color:colors.muted,fontWeight:'700'}}>{preview?'إغلاق المعاينة':'تخطي'}</AppText></Pressable>
   </View>
   <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerClassName="grow justify-center py-2"
    onTouchStart={e=>{touch.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY}}}
    onTouchCancel={()=>{touch.current=null}}
    onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const dx=e.nativeEvent.pageX-start.x,dy=e.nativeEvent.pageY-start.y;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx>0?1:-1)}}>
    <Animated.View key={step} entering={enterPanel} className={compact?'gap-3':'gap-6'}>
     <View testID="onboarding-illustration" className="self-center" style={{width:artWidth,height:artHeight}}><OnboardingArt kind={slide.art}/></View>
     <View className="items-center gap-2 px-6">
      <AppText accessibilityRole="header" className={compact?'text-[26px] leading-[34px] text-center':'text-[30px] leading-[39px] text-center'} style={{color:colors.text,fontWeight:'700',writingDirection:'rtl'}}>{slide.title}</AppText>
      <AppText accessibilityLiveRegion="polite" className="text-base leading-[25px] text-center max-w-[360px]" style={{color:colors.muted,writingDirection:'rtl'}}>{slide.description}</AppText>
     </View>
    </Animated.View>
   </ScrollView>
   <View className="gap-2 px-5 pt-1 pb-4">
    <View accessibilityLabel={'الصفحة '+(step+1)+' من '+slides.length} className="flex-row-reverse justify-center items-center">{slides.map((s,i)=><Pressable key={s.art} accessibilityRole="button" accessibilityLabel={'الصفحة '+(i+1)} accessibilityState={{selected:step===i}} onPress={()=>setStep(i)} className="min-w-11 min-h-11 items-center justify-center"><AnimatedDot selected={step===i} active={theme.brand.primary} inactive={colors.border}/></Pressable>)}</View>
    <View className="flex-row-reverse items-center gap-3">
     <View className="flex-1 min-w-0"><Button label={last?'ابدأ التسوّق':'التالي'} onPress={()=>last?onComplete():move(1)}/></View>
     {step>0&&<View className="w-[88px]"><Button label="السابق" variant="ghost" onPress={()=>move(-1)}/></View>}
    </View>
   </View>
  </View>
 </SafeAreaView>;
}
