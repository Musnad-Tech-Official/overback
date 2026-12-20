import {useEffect,useState} from 'react';
import {Icon,type IconName} from './icons';
import {MotionPressable} from './motion';
import type {ReactNode} from 'react';
import {ActivityIndicator,ScrollView,View,type PressableProps,type TextInputProps} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {AppText,AppTextInput} from '../theme/typography';
export function Screen({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="grow justify-center p-4 gap-3">{children}</ScrollView></SafeAreaView>;
}
export function Card({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <View className="w-full max-w-[520px] self-center p-6 rounded-[20px] border gap-3" style={{backgroundColor:colors.surface,borderColor:colors.border}}>{children}</View>;
}
export function Heading({children}:{children:ReactNode}){
 const {colors}=useTheme();
 return <AppText accessibilityRole="header" className="text-[22px] text-right" style={{color:colors.text,fontWeight:"700",writingDirection:"rtl"}}>{children}</AppText>;
}
export function Field({label,style,secureTextEntry=false,error,hint,direction,icon,valid=false,...props}:TextInputProps&{label:string;error?:string;hint?:string;direction?:'rtl'|'ltr';icon?:IconName;valid?:boolean}){
 const {colors}=useTheme();
 const [visible,setVisible]=useState(false),[focused,setFocused]=useState(false);
 const ltr=direction==='ltr'||direction!=='rtl'&&((secureTextEntry&&!!props.value)||['email-address','phone-pad','number-pad','decimal-pad','numeric'].includes(props.keyboardType??''));
 const fieldColor=error?colors.danger:focused?colors.link:valid?colors.success:colors.fieldBorder;
 useEffect(()=>{if(!props.value||props.editable===false)setVisible(false);},[props.value,props.editable]);
 return <View className="gap-1"><AppText className="text-right text-sm" style={{color:colors.text}}>{label}</AppText>
 <View className="flex-row-reverse items-center border" style={{borderRadius:theme.radius.medium,borderColor:fieldColor,backgroundColor:colors.surface,opacity:props.editable===false?.65:1}}>
 {icon&&<View className="pr-3 shrink-0"><Icon name={icon} color={error?colors.danger:focused?colors.link:colors.muted} size={19}/></View>}
 <AppTextInput {...props} secureTextEntry={secureTextEntry&&!visible} accessibilityLabel={props.accessibilityLabel??label} placeholderTextColor={colors.muted} onFocus={e=>{setFocused(true);props.onFocus?.(e);}} onBlur={e=>{setFocused(false);props.onBlur?.(e);}} className={"flex-1 min-w-0 px-3 py-2 text-base "+(props.multiline?"min-h-24":"min-h-11")} style={[{color:colors.text,textAlign:ltr?'left':'right',writingDirection:ltr?'ltr':'rtl'},props.multiline?{textAlignVertical:'top'}:undefined,style]}/>
 {secureTextEntry?<IconButton icon={visible?'eye-off':'eye'} label={visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'} disabled={props.editable===false} onPress={()=>setVisible(v=>!v)}/>:valid&&!error?<View className="pl-3 shrink-0"><Icon name="check" color={colors.success} size={18}/></View>:null}
 </View>{!!(error||hint)&&<AppText accessibilityLiveRegion="polite" className="text-right text-xs leading-[18px]" style={{color:error?colors.danger:colors.muted}}>{error||hint}</AppText>}</View>;
}
type ButtonProps=Omit<PressableProps,'children'|'style'>&{label:string;variant?:'primary'|'accent'|'secondary'|'outline'|'ghost'|'danger';size?:'default'|'compact'|'small';busy?:boolean;icon?:IconName};
export function Button({label,variant='primary',size='default',busy=false,disabled,icon,...props}:ButtonProps){
 const {colors}=useTheme(),primary=variant==='primary',outline=variant==='secondary'||variant==='outline';
 const color=primary?theme.brand.onPrimary:variant==='accent'?theme.brand.ink:variant==='danger'?colors.danger:colors.link;
 return <MotionPressable hitSlop={size==="small"?5:size==="compact"?2:undefined} {...props} accessibilityLabel={props.accessibilityLabel??label} accessibilityRole="button" accessibilityState={{disabled:!!disabled||busy,busy}} disabled={disabled||busy} className={"max-w-full min-w-0 rounded-xl border items-center justify-center flex-row-reverse gap-1.5 "+(size==="small"?"min-h-[34px] px-2 py-1":size==="compact"?"min-h-10 px-2.5 py-1.5":"min-h-12 px-4 py-2")} style={{backgroundColor:primary?theme.brand.primary:variant==='accent'?theme.brand.accent:variant==='danger'?colors.dangerSurface:variant==='secondary'?colors.surface:'transparent',borderColor:outline?colors.border:'transparent',opacity:disabled||busy?.55:1}}>{busy?<ActivityIndicator color={color}/>:icon?<Icon name={icon} size={size==="default"?19:16} color={color}/>:null}<AppText className="text-center min-w-0 shrink" style={{color,fontWeight:"700",fontSize:size==="small"?13:14}}>{label}</AppText></MotionPressable>;
}
export function IconButton({icon,label,onPress,disabled=false,tone='neutral'}:{icon:IconName;label:string;onPress:()=>void;disabled?:boolean;tone?:'neutral'|'danger'|'primary'}){
 const {colors}=useTheme();
 return <MotionPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} className="w-11 h-11 shrink-0 items-center justify-center rounded-xl" style={{opacity:disabled?.45:1}}><Icon name={icon} size={22} color={tone==='danger'?colors.danger:tone==='primary'?colors.link:colors.text}/></MotionPressable>;
}
export function Notice({children,tone='neutral'}:{children:ReactNode;tone?:'neutral'|'success'|'danger'|'warning'|'info'}){
 const {colors}=useTheme();
 const [bg,fg]=tone==='success'?[colors.successSurface,colors.success]:tone==='danger'?[colors.dangerSurface,colors.danger]:tone==='warning'?[colors.warningSurface,colors.warning]:tone==='info'?[colors.infoSurface,colors.info]:[colors.background,colors.text];
 return <View className="p-3 border rounded-xl flex-row-reverse items-start gap-2" style={{backgroundColor:bg,borderColor:tone==='neutral'?colors.border:bg}}>{tone!=='neutral'&&<Icon name={tone==='success'?'check':'alert'} color={fg} size={19}/>}<AppText accessibilityLiveRegion="polite" className="flex-1 min-w-0 text-right text-sm leading-[21px]" style={{color:fg}}>{children}</AppText></View>;
}
