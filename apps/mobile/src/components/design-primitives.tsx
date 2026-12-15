import {View,Pressable,StyleSheet,type ViewStyle} from 'react-native';
import {theme} from '@overback/theme';
import {Icon,type IconName} from './icons';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function Chip({label,selected=false,onPress,disabled=false,icon}:{label:string;selected?:boolean;onPress:()=>void;disabled?:boolean;icon?:IconName}){
 const {colors}=useTheme();
 return <Pressable hitSlop={4} accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.chip,{backgroundColor:selected?theme.brand.primary:colors.surface,borderColor:selected?theme.brand.primary:colors.border,opacity:disabled?.5:pressed?.8:1}]}>{icon&&<Icon name={icon} size={15} color={selected?theme.brand.onPrimary:colors.text}/>}<AppText style={{color:selected?theme.brand.onPrimary:colors.text,fontWeight:'700',fontSize:13}}>{label}</AppText></Pressable>;
}
export function ThemePicker({showTitle=true,onSelect}:{showTitle?:boolean;onSelect?:()=>void}={}){
 const {colors,preference,setPreference}=useTheme();
 return <View className="gap-3">{showTitle&&<AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>مظهر التطبيق</AppText>}<View className="flex-row-reverse gap-2">{([['light','فاتح'],['dark','داكن'],['system','النظام']] as const).map(([value,label])=><Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:preference===value}} accessibilityLabel={label} className="flex-1 min-w-0 gap-2 items-center" onPress={()=>{setPreference(value);onSelect?.()}}><View className="w-full rounded-xl border p-2 gap-2" style={{borderColor:preference===value?colors.link:colors.border,backgroundColor:value==='dark'?'#181522':'#F7F7FA'}}><View className="h-3 rounded" style={{backgroundColor:'#7043D9'}}/>{[0,1].map(i=><View key={i} className="flex-row gap-1">{[0,1].map(j=><View key={j} className="flex-1 h-7 rounded" style={{backgroundColor:value==='dark'||value==='system'&&j===1?'#30283E':'#E8E3F0'}}/>)}</View>)}<View className="h-2 rounded" style={{backgroundColor:'#7043D9'}}/></View><AppText className="text-xs" style={{color:preference===value?colors.link:colors.text,fontWeight:preference===value?'700':'400'}}>{label}</AppText>{preference===value&&<AppText className="text-xs" style={{color:colors.link}}>✓</AppText>}</Pressable>)}</View></View>;
}
export function QuantityStepper({value,min=1,max,onChange,disabled=false,compact=false}:{value:number;min?:number;max:number;onChange:(next:number)=>void;disabled?:boolean;compact?:boolean}){
 const {colors}=useTheme();
 const btn=(delta:number,blocked:boolean)=><Pressable accessibilityRole="button" accessibilityLabel={delta>0?'زيادة الكمية':'تقليل الكمية'} disabled={disabled||blocked} accessibilityState={{disabled:disabled||blocked}} onPress={()=>onChange(value+delta)} style={[styles.step,compact?{minWidth:36,minHeight:36}:undefined,{opacity:disabled||blocked?.35:1}]} hitSlop={compact?4:undefined}><Icon name={delta>0?'plus':'minus'} color={colors.link} size={18}/></Pressable>;
 return <View className="flex-row items-center self-start rounded-xl border" style={{borderColor:colors.border,backgroundColor:colors.surface}}>{btn(-1,value<=min)}<AppText accessibilityLiveRegion="polite" style={{color:colors.text,minWidth:compact?22:36,textAlign:'center',fontWeight:'700'}}>{value}</AppText>{btn(1,value>=max)}</View>;
}
export function StatusBadge({label,tone='neutral'}:{label:string;tone?:'neutral'|'success'|'danger'|'warning'|'info'}){
 const {colors}=useTheme();const p=tone==='success'?[colors.successSurface,colors.success]:tone==='danger'?[colors.dangerSurface,colors.danger]:tone==='warning'?[colors.warningSurface,colors.warning]:tone==='info'?[colors.infoSurface,colors.info]:[colors.background,colors.muted];
 return <View style={[styles.badge,{backgroundColor:p[0]}]}><AppText style={{color:p[1],fontSize:13,fontWeight:'700'}}>{label}</AppText></View>;
}
export function Skeleton({style}:{style?:ViewStyle}){
 const {colors}=useTheme();return <View accessible={false} style={[{height:16,borderRadius:8,backgroundColor:colors.border},style]}/>;
}
const styles=StyleSheet.create({chip:{borderWidth:1,borderRadius:theme.radius.medium,minHeight:36,paddingHorizontal:10,paddingVertical:4,flexDirection:'row-reverse',gap:4,alignItems:'center',justifyContent:'center'},step:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},stepper:{flexDirection:'row',alignItems:'center',alignSelf:'flex-start',borderWidth:1,borderRadius:12},badge:{alignSelf:'flex-start',borderRadius:999,paddingHorizontal:10,paddingVertical:5}});
