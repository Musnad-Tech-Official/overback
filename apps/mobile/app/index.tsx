import {AppText as Text} from '../src/theme/typography';
import { View, StyleSheet, Pressable } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@overback/theme';
import {useTheme} from '../src/theme/theme-provider';
export default function Home() {
 const {colors,preference,setPreference} = useTheme();
 return <SafeAreaView style={[styles.root,{backgroundColor:colors.background}]}><View className="w-full" style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text accessibilityRole="header" style={[styles.title,{color:colors.text}]}>أوفر باك</Text><Text style={[styles.body,{color:colors.muted}]}>كل ما تحتاجه، في مكان واحد.</Text><Text style={[styles.body,{color:colors.muted}]}>المتجر قيد التجهيز.</Text><Link href="/login" style={[styles.body,{color:colors.text}]}>تسجيل الدخول / حسابي</Link><View accessibilityRole="none" style={{flexDirection:'row-reverse',gap:8,flexWrap:'wrap'}}>{([['system','النظام'],['light','فاتح'],['dark','داكن']] as const).map(([value,label])=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:preference===value}} onPress={()=>setPreference(value)} style={{padding:12,minHeight:48,borderRadius:12,borderWidth:1,borderColor:colors.border,backgroundColor:preference===value?theme.brand.primary:colors.background}}><Text style={{color:preference===value?theme.brand.onPrimary:colors.text}}>{label}</Text></Pressable>)}</View></View></SafeAreaView>;
}
const styles = StyleSheet.create({root:{flex:1,justifyContent:'center',padding:24},panel:{padding:24,borderRadius:theme.radius.large,borderWidth:1,maxWidth:theme.control.maxFormWidth,alignSelf:'center',gap:12},title:{fontSize:32,fontWeight:'700',textAlign:'right',writingDirection:'rtl'},body:{fontSize:16,textAlign:'right',writingDirection:'rtl'}});
