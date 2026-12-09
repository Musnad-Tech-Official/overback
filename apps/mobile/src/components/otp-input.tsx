import {View} from 'react-native';
import {Field} from './ui';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function OTPInput({value,onChange,busy=false}:{value:string;onChange:(value:string)=>void;busy?:boolean}){
 const {colors}=useTheme();
 const normalize=(s:string)=>s.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^0-9]/g,'').slice(0,8);
 return <View className="gap-2">
 <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="flex-row gap-1" style={{direction:'ltr'}}>{Array.from({length:Math.max(6,value.length)},(_,i)=><View key={i} className="flex-1 min-h-10 rounded-lg border items-center justify-center" style={{borderColor:i===value.length?colors.link:colors.border,backgroundColor:colors.surface}}><AppText className="text-lg" style={{color:colors.text}}>{value[i]??'–'}</AppText></View>)}</View>
 <Field icon="shield" label="رمز التحقق" value={value} onChangeText={v=>onChange(normalize(v))} hint="أدخل الرمز كاملاً أو الصقه من الرسالة." keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} maxLength={8} direction="ltr"/>
 </View>;
}
