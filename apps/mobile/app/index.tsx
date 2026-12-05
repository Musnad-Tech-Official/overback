import {AppText as Text,useAppFont} from '../src/theme/typography';
import {View,Pressable} from 'react-native';
import {Link} from 'expo-router';
import {theme} from '@overback/theme';
import {useTheme} from '../src/theme/theme-provider';
import {Screen,Card,Heading} from '../src/components/ui';
export default function Home(){
 const {colors,preference,setPreference}=useTheme();
 const fontFamily=useAppFont();
 return <Screen><Card>
 <View className="w-full" style={{gap:12}}>
 <View style={{alignSelf:'flex-end',backgroundColor:theme.brand.primary,borderRadius:18,padding:16}}><Text style={{color:theme.brand.onPrimary,fontSize:22,fontWeight:'700'}}>overback</Text></View>
 <Heading>أوفر باك</Heading>
 <Text style={{color:colors.muted,textAlign:'right',fontSize:16,lineHeight:24}}>كل ما تحتاجه، في مكان واحد.</Text>
 <Text style={{color:colors.muted,textAlign:'right'}}>المتجر قيد التجهيز.</Text>
 <Link href="/login" style={{backgroundColor:theme.brand.primary,color:theme.brand.onPrimary,fontFamily,textAlign:'center',padding:14,borderRadius:theme.radius.medium}}>تسجيل الدخول / حسابي</Link>
 <Text style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>مظهر التطبيق</Text>
 <View style={{flexDirection:'row-reverse',gap:8,flexWrap:'wrap'}}>{([['system','النظام'],['light','فاتح'],['dark','داكن']] as const).map(([value,label])=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:preference===value}} onPress={()=>setPreference(value)} style={{padding:12,minHeight:48,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:preference===value?theme.brand.primary:colors.background}}><Text style={{color:preference===value?theme.brand.onPrimary:colors.text}}>{label}</Text></Pressable>)}</View>
 </View></Card></Screen>;
}
