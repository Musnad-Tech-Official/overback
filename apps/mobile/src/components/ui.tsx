import {useEffect,useState} from 'react';
import {Icon,type IconName} from './icons';
import {MotionPressable} from './motion';
import type {ReactNode} from 'react';
import {ActivityIndicator,Pressable,ScrollView,View,StyleSheet,type PressableProps,type TextInputProps} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {AppText,AppTextInput} from '../theme/typography';
export function Screen({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>{children}</ScrollView></SafeAreaView>;
}
export function Card({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>{children}</View>;
}
export function Heading({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <AppText accessibilityRole="header" style={[styles.heading,{color:colors.text}]}>{children}</AppText>;
}
export function Field({label,style,secureTextEntry=false,...props}:TextInputProps&{label:string}){
 const {colors}=useTheme();
 const [visible,setVisible]=useState(false),[focused,setFocused]=useState(false);
 useEffect(()=>{if(!props.value||props.editable===false)setVisible(false);},[props.value,props.editable]);
 return <View style={{gap:6}}><AppText style={[styles.label,{color:colors.text}]}>{label}</AppText><View style={{flexDirection:'row',alignItems:'center',borderRadius:theme.radius.medium,borderWidth:1,borderColor:focused?colors.link:colors.border,backgroundColor:colors.background,opacity:props.editable===false?.65:1}}><AppTextInput {...props} secureTextEntry={secureTextEntry&&!visible} accessibilityLabel={props.accessibilityLabel??label} placeholderTextColor={colors.muted} onFocus={e=>{setFocused(true);props.onFocus?.(e);}} onBlur={e=>{setFocused(false);props.onBlur?.(e);}} style={[styles.input,{flex:1,minWidth:0,color:colors.text},style]}/>{secureTextEntry&&<Pressable accessibilityRole="button" accessibilityLabel={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} disabled={props.editable===false} accessibilityState={{disabled:props.editable===false}} onPress={()=>setVisible(v=>!v)} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Icon name={visible?'eye-off':'eye'} size={20} color={colors.muted}/></Pressable>}</View></View>;
}
type ButtonProps=Omit<PressableProps,'children'|'style'>&{label:string;variant?:'primary'|'accent'|'secondary'|'ghost'|'danger';busy?:boolean;icon?:IconName};
export function Button({label,variant='primary',busy=false,disabled,icon,...props}:ButtonProps){
 const {colors}=useTheme();
 const primary=variant==='primary';
 const color=primary?theme.brand.onPrimary:variant==='accent'?theme.brand.ink:variant==='danger'?colors.danger:colors.link;
 return <MotionPressable {...props} accessibilityRole="button" accessibilityState={{disabled:!!disabled||busy,busy}} disabled={disabled||busy} style={[styles.button,{backgroundColor:primary?theme.brand.primary:variant==='accent'?theme.brand.accent:variant==='danger'?colors.dangerSurface:variant==='secondary'?colors.surface:'transparent',borderColor:variant==='secondary'?colors.border:'transparent',opacity:disabled||busy?.55:1}]}>{busy?<ActivityIndicator color={color}/>:icon?<Icon name={icon} size={19} color={color}/>:null}<AppText style={[styles.buttonText,{color}]}>{label}</AppText></MotionPressable>;
}
export function Notice({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <View style={[styles.notice,{backgroundColor:colors.background,borderColor:colors.border}]}><AppText accessibilityLiveRegion="polite" style={{textAlign:'right',color:colors.text,fontSize:14,lineHeight:21}}>{children}</AppText></View>;
}
const styles=StyleSheet.create({screen:{flexGrow:1,justifyContent:'center',padding:theme.spacing.lg,gap:theme.spacing.md},card:{width:'100%',maxWidth:theme.control.maxFormWidth,alignSelf:'center',padding:theme.spacing.xl,borderRadius:theme.radius.large,borderWidth:1,gap:theme.spacing.md},heading:{fontSize:22,fontWeight:'700',textAlign:'right',writingDirection:'rtl'},label:{textAlign:'right',fontSize:14},input:{minHeight:theme.control.minHeight,borderRadius:theme.radius.medium,padding:12,fontSize:16,textAlign:'left'},button:{minHeight:theme.control.minHeight,borderRadius:theme.radius.medium,borderWidth:1,paddingHorizontal:16,paddingVertical:8,alignItems:'center',justifyContent:'center',flexDirection:'row-reverse',gap:8},buttonText:{fontSize:14,fontWeight:'700',textAlign:'center'},notice:{padding:12,borderWidth:1,borderRadius:theme.radius.medium}});
