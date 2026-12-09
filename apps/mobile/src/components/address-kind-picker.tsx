import {View} from 'react-native';
import {Chip} from './design-primitives';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export const addressKindsEnabled=process.env.EXPO_PUBLIC_OVERBACK_ADDRESS_KINDS_ENABLED==='true';
export const addressKindLabels={home:'المنزل',work:'العمل',other:'أخرى'} as const;
export type AddressKind=keyof typeof addressKindLabels;
export function AddressKindPicker({value,onChange,disabled}:{value:AddressKind;onChange:(value:AddressKind)=>void;disabled:boolean}){
 const {colors}=useTheme();
 return <View className="gap-2"><AppText className="text-right" style={{color:colors.text}}>نوع العنوان</AppText><View className="flex-row-reverse flex-wrap gap-2">{(Object.keys(addressKindLabels) as AddressKind[]).map(kind=><Chip key={kind} label={addressKindLabels[kind]} selected={value===kind} disabled={disabled} onPress={()=>onChange(kind)}/>)}</View></View>;
}
