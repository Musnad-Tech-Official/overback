import {AppText as Text} from '../src/theme/typography';
import {View,useWindowDimensions} from 'react-native';
import {useRouter} from 'expo-router';
import {theme} from '@overback/theme';
import {useTheme} from '../src/theme/theme-provider';
import {Screen,Card,Heading,Button} from '../src/components/ui';
import {Brand} from '../src/components/brand';
import {ThemePicker} from '../src/components/design-primitives';
export default function Home(){
 const {colors}=useTheme();const router=useRouter();const {width}=useWindowDimensions();
 return <Screen><Card>
 <View className="w-full" style={{gap:20}}>
 <Brand/>
 <View style={{backgroundColor:theme.brand.primary,borderRadius:24,padding:width<380?18:24,gap:12}}>
 <Text style={{color:theme.brand.accent,fontWeight:'700',textAlign:'right'}}>مرحباً بك في أوفر باك</Text>
 <Text style={{color:theme.brand.onPrimary,fontSize:30,fontWeight:'700',lineHeight:40,textAlign:'right'}}>كل ما تحتاجه، في مكان واحد</Text>
 <Text style={{color:theme.brand.onPrimary,textAlign:'right',lineHeight:24}}>تجربة تسوّق يمنية حديثة.</Text>
 </View>
 <Heading>حسابك في أوفر باك</Heading>
 <Text style={{color:colors.muted,textAlign:'right',lineHeight:24}}>تصفح المتجر عند توفر المنتجات، أو سجّل الدخول لإدارة حسابك.</Text>
 <Button label="تسجيل الدخول / حسابي" onPress={()=>router.push('/login')}/>
 <ThemePicker/>
 </View></Card></Screen>;
}
