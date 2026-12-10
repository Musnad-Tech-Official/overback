import {useState} from 'react';
import {View,StyleSheet} from 'react-native';
import {AppText,AppTextInput} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function OTPInput({value,onChange,busy=false}:{value:string;onChange:(value:string)=>void;busy?:boolean}){
 const {colors}=useTheme(),[focused,setFocused]=useState(false);
 const normalize=(s:string)=>s.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[^0-9]/g,'').slice(0,8);
 return <View className="gap-1.5">
 <AppText className="text-right text-sm" style={{color:colors.text}}>رمز التحقق</AppText>
 <View className="relative min-h-12">
 <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="flex-row gap-1" style={{direction:'ltr'}}>{Array.from({length:Math.max(6,value.length)},(_,i)=><View key={i} className="flex-1 min-h-12 rounded-lg border items-center justify-center" style={{borderColor:focused&&i===value.length?colors.link:colors.border,backgroundColor:colors.surface}}><AppText className="text-lg" style={{color:colors.text}}>{value[i]??'–'}</AppText></View>)}</View>
 <AppTextInput accessibilityLabel="رمز التحقق" autoFocus value={value} onChangeText={v=>onChange(normalize(v))} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)} keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} maxLength={8} caretHidden selectionColor="transparent" style={[StyleSheet.absoluteFillObject,{color:'transparent',backgroundColor:'transparent',textAlign:'left',writingDirection:'ltr',fontSize:16,padding:0}]}/>
 </View>
 <AppText className="text-right text-xs" style={{color:colors.muted}}>أدخل الرمز أو الصقه من الرسالة.</AppText>
 </View>;
}
