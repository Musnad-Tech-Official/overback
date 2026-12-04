import { View, Text, StyleSheet, useColorScheme } from 'react-native';
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { theme } from '@overback/theme';
export default function Home() {
 const colors = useColorScheme() === 'dark' ? theme.dark : theme.light;
 return <SafeAreaView style={[styles.root,{backgroundColor:colors.background}]}><View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text accessibilityRole="header" style={[styles.title,{color:colors.text}]}>أوفر باك</Text><Text style={[styles.body,{color:colors.muted}]}>كل ما تحتاجه، في مكان واحد.</Text><Text style={[styles.body,{color:colors.muted}]}>المتجر قيد التجهيز.</Text><Link href="/login" style={[styles.body,{color:colors.text}]}>تسجيل الدخول / حسابي</Link></View></SafeAreaView>;
}
const styles = StyleSheet.create({root:{flex:1,justifyContent:'center',padding:24},panel:{padding:24,borderRadius:theme.radius.large,borderWidth:1,width:'100%',maxWidth:520,alignSelf:'center',gap:12},title:{fontSize:32,fontWeight:'700',textAlign:'right',writingDirection:'rtl'},body:{fontSize:16,textAlign:'right',writingDirection:'rtl'}});
