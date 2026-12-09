import {View,ScrollView,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import {BrandMark} from '../src/components/brand';
import {Button} from '../src/components/ui';
import {enterPanel} from '../src/components/motion';
import {AppText} from '../src/theme/typography';
import {useTheme} from '../src/theme/theme-provider';
import {useIntroStore} from '../src/state/app-state';

export default function Welcome(){
 const {colors,mode}=useTheme(),{width,height}=useWindowDimensions(),complete=useIntroStore(s=>s.complete);
 const logoSize=Math.min(220,Math.max(136,Math.min(width*.55,height*.28)));
 return <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}>
  <ScrollView className="flex-1" contentContainerClassName="grow justify-center px-6 py-8" showsVerticalScrollIndicator={false}>
   <Animated.View entering={enterPanel} testID="welcome-screen" className="w-full max-w-[440px] self-center grow justify-center gap-10">
    <View className="items-center gap-4">
     <View className="items-center justify-center rounded-full p-6" style={{backgroundColor:colors.surface}}><BrandMark size={logoSize} inverse={mode==='dark'}/></View>
     <View className="items-center gap-1">
      <AppText accessibilityRole="header" className="text-[36px] leading-[45px] text-center" style={{color:colors.text,fontWeight:'700'}}>أوفر باك</AppText>
      <AppText className="text-xl text-center" style={{color:colors.link,fontWeight:'700'}}>overback</AppText>
     </View>
     <AppText className="max-w-[340px] text-base leading-[26px] text-center" style={{color:colors.muted}}>متجرك للتسوق بسهولة. اكتشف المنتجات التي تناسبك، واطلبها من منطقتك وتابعها حتى تصل إليك.</AppText>
    </View>
    <View className="gap-3 w-full">
     <Button label="تسجيل الدخول" onPress={()=>complete('login')}/>
     <Button label="المتابعة كضيف" variant="outline" onPress={()=>complete('guest')}/>
    </View>
   </Animated.View>
  </ScrollView>
 </SafeAreaView>;
}
