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
export function Field({label,style,secureTextEntry=false,error,hint,direction,...props}:TextInputProps&{label:string;error?:string;hint?:string;direction?:'rtl'|'ltr'}){
 const {colors}=useTheme();
 const [visible,setVisible]=useState(false),[focused,setFocused]=useState(false);
 const ltr=direction==='ltr'||direction!=='rtl'&&(secureTextEntry||['email-address','phone-pad','number-pad','decimal-pad','numeric'].includes(props.keyboardType??''));
 useEffect(()=>{if(!props.value||props.editable===false)setVisible(false);},[props.value,props.editable]);
 return <View className="gap-1.5"><AppText style={[styles.label,{color:colors.text}]}>{label}</AppText>
 <View className="flex-row items-center" style={{borderRadius:theme.radius.medium,borderWidth:1,borderColor:error?colors.danger:focused?colors.link:colors.border,backgroundColor:colors.surface,opacity:props.editable===false?.65:1}}>
 <AppTextInput {...props} secureTextEntry={secureTextEntry&&!visible} accessibilityLabel={props.accessibilityLabel??label} placeholderTextColor={colors.muted} onFocus={e=>{setFocused(true);props.onFocus?.(e);}} onBlur={e=>{setFocused(false);props.onBlur?.(e);}} style={[styles.input,{flex:1,minWidth:0,color:colors.text,textAlign:ltr?'left':'right',writingDirection:ltr?'ltr':'rtl'},props.multiline?{minHeight:96,textAlignVertical:'top'}:undefined,style]}/>
 {secureTextEntry&&<IconButton icon={visible?'eye-off':'eye'} label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} disabled={props.editable===false} onPress={()=>setVisible(v=>!v)}/>}
 </View>{!!(error||hint)&&<AppText accessibilityLiveRegion="polite" style={{color:error?colors.danger:colors.muted,textAlign:'right',fontSize:12,lineHeight:18}}>{error||hint}</AppText>}</View>;
}
type ButtonProps=Omit<PressableProps,'children'|'style'>&{label:string;variant?:'primary'|'accent'|'secondary'|'outline'|'ghost'|'danger';size?:'default'|'compact';busy?:boolean;icon?:IconName};
export function Button({label,variant='primary',size='default',busy=false,disabled,icon,...props}:ButtonProps){
 const {colors}=useTheme(),primary=variant==='primary',outline=variant==='secondary'||variant==='outline';
 const color=primary?theme.brand.onPrimary:variant==='accent'?theme.brand.ink:variant==='danger'?colors.danger:colors.link;
 return <MotionPressable {...props} accessibilityRole="button" accessibilityState={{disabled:!!disabled||busy,busy}} disabled={disabled||busy} style={[styles.button,{minHeight:size==='compact'?44:theme.control.minHeight,paddingHorizontal:size==='compact'?10:16,backgroundColor:primary?theme.brand.primary:variant==='accent'?theme.brand.accent:variant==='danger'?colors.dangerSurface:variant==='secondary'?colors.surface:'transparent',borderColor:outline?colors.border:'transparent',opacity:disabled||busy?.55:1}]}>{busy?<ActivityIndicator color={color}/>:icon?<Icon name={icon} size={19} color={color}/>:null}<AppText style={[styles.buttonText,{color,flexShrink:1}]}>{label}</AppText></MotionPressable>;
}
export function IconButton({icon,label,onPress,disabled=false,tone='neutral'}:{icon:IconName;label:string;onPress:()=>void;disabled?:boolean;tone?:'neutral'|'danger'|'primary'}){
 const {colors}=useTheme();
 return <MotionPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={{width:44,height:44,flexShrink:0,alignItems:'center',justifyContent:'center',borderRadius:theme.radius.medium,opacity:disabled?.45:1}}><Icon name={icon} size={22} color={tone==='danger'?colors.danger:tone==='primary'?colors.link:colors.text}/></MotionPressable>;
}
export function Notice({children,tone='neutral'}:{children:ReactNode;tone?:'neutral'|'success'|'danger'|'warning'|'info'}){
 const {colors}=useTheme();
 const [bg,fg]=tone==='success'?[colors.successSurface,colors.success]:tone==='danger'?[colors.dangerSurface,colors.danger]:tone==='warning'?[colors.warningSurface,colors.warning]:tone==='info'?[colors.infoSurface,colors.info]:[colors.background,colors.text];
 return <View style={[styles.notice,{backgroundColor:bg,borderColor:tone==='neutral'?colors.border:bg,flexDirection:'row-reverse',alignItems:'flex-start',gap:8}]}>{tone!=='neutral'&&<Icon name={tone==='success'?'check':'alert'} color={fg} size={19}/>}<AppText accessibilityLiveRegion="polite" style={{flex:1,minWidth:0,textAlign:'right',color:fg,fontSize:14,lineHeight:21}}>{children}</AppText></View>;
}
const styles=StyleSheet.create({screen:{flexGrow:1,justifyContent:'center',padding:theme.spacing.lg,gap:theme.spacing.md},card:{width:'100%',maxWidth:theme.control.maxFormWidth,alignSelf:'center',padding:theme.spacing.xl,borderRadius:theme.radius.large,borderWidth:1,gap:theme.spacing.md},heading:{fontSize:22,fontWeight:'700',textAlign:'right',writingDirection:'rtl'},label:{textAlign:'right',fontSize:14},input:{minHeight:theme.control.minHeight,borderRadius:theme.radius.medium,padding:12,fontSize:16,textAlign:'left'},button:{minHeight:theme.control.minHeight,borderRadius:theme.radius.medium,borderWidth:1,paddingHorizontal:16,paddingVertical:8,alignItems:'center',justifyContent:'center',flexDirection:'row-reverse',gap:8},buttonText:{fontSize:14,fontWeight:'700',textAlign:'center'},notice:{padding:12,borderWidth:1,borderRadius:theme.radius.medium}});
