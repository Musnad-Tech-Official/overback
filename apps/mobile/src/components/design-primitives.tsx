import {View,Pressable,StyleSheet,type ViewStyle} from 'react-native';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function Chip({label,selected=false,onPress,disabled=false}:{label:string;selected?:boolean;onPress:()=>void;disabled?:boolean}){
 const {colors}=useTheme();
 return <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[styles.chip,{backgroundColor:selected?theme.brand.primary:colors.surface,borderColor:selected?theme.brand.primary:colors.border,opacity:disabled?.5:pressed?.8:1}]}><AppText style={{color:selected?theme.brand.onPrimary:colors.text,fontWeight:'700',fontSize:14}}>{label}</AppText></Pressable>;
}
export function ThemePicker({showTitle=true,onSelect}:{showTitle?:boolean;onSelect?:()=>void}={}){
 const {colors,preference,setPreference}=useTheme();
 return <View style={{gap:8}}>{showTitle&&<AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>مظهر التطبيق</AppText>}<View style={{flexDirection:'row-reverse',gap:8,flexWrap:'wrap'}}>{([['system','النظام'],['light','فاتح'],['dark','داكن']] as const).map(([value,label])=><Chip key={value} label={label} selected={preference===value} onPress={()=>{setPreference(value);onSelect?.()}}/>)}</View></View>;
}
export function QuantityStepper({value,min=1,max,onChange,disabled=false,compact=false}:{value:number;min?:number;max:number;onChange:(next:number)=>void;disabled?:boolean;compact?:boolean}){
 const {colors}=useTheme();
 const btn=(label:string,delta:number,blocked:boolean)=><Pressable accessibilityRole="button" accessibilityLabel={delta>0?'زيادة الكمية':'تقليل الكمية'} disabled={disabled||blocked} accessibilityState={{disabled:disabled||blocked}} onPress={()=>onChange(value+delta)} style={[styles.step,{opacity:blocked?.35:1}]}><AppText style={{color:colors.link,fontWeight:'700',fontSize:22}}>{label}</AppText></Pressable>;
 return <View className="flex-row items-center self-start rounded-xl border" style={{borderColor:colors.border,backgroundColor:colors.surface}}>{btn('−',-1,value<=min)}<AppText accessibilityLiveRegion="polite" style={{color:colors.text,minWidth:compact?24:36,textAlign:'center',fontWeight:'700'}}>{value}</AppText>{btn('+',1,value>=max)}</View>;
}
export function StatusBadge({label,tone='neutral'}:{label:string;tone?:'neutral'|'success'|'danger'|'warning'|'info'}){
 const {colors}=useTheme();const p=tone==='success'?[colors.successSurface,colors.success]:tone==='danger'?[colors.dangerSurface,colors.danger]:tone==='warning'?[colors.warningSurface,colors.warning]:tone==='info'?[colors.infoSurface,colors.info]:[colors.background,colors.muted];
 return <View style={[styles.badge,{backgroundColor:p[0]}]}><AppText style={{color:p[1],fontSize:13,fontWeight:'700'}}>{label}</AppText></View>;
}
export function Skeleton({style}:{style?:ViewStyle}){
 const {colors}=useTheme();return <View accessible={false} style={[{height:16,borderRadius:8,backgroundColor:colors.border},style]}/>;
}
const styles=StyleSheet.create({chip:{borderWidth:1,borderRadius:999,minHeight:44,paddingHorizontal:12,paddingVertical:6,alignItems:'center',justifyContent:'center'},step:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},stepper:{flexDirection:'row',alignItems:'center',alignSelf:'flex-start',borderWidth:1,borderRadius:12},badge:{alignSelf:'flex-start',borderRadius:999,paddingHorizontal:10,paddingVertical:5}});
