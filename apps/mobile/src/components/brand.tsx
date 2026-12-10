import {View,type ViewStyle} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {theme,brandMark} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function BrandMark({size=56,inverse=false}:{size?:number;inverse?:boolean}){
 return <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel="شعار أوفر باك">
 <Path d={brandMark.outline+' '+brandMark.parcel} fill={inverse?theme.brand.onPrimary:theme.brand.primary} fillRule="evenodd"/>
 </Svg>;
}
export function Brand({inverse=false,compact=false,style}:{inverse?:boolean;compact?:boolean;style?:ViewStyle}){
 const {colors,mode}=useTheme();const color=inverse?theme.brand.onPrimary:colors.text;
 return <View style={[{flexDirection:'row-reverse',alignItems:'center',gap:compact?6:10,minWidth:0},style]}><BrandMark inverse={inverse||mode==='dark'} size={compact?40:56}/><View style={{flexShrink:1,minWidth:0}}><AppText numberOfLines={1} style={{color,fontSize:compact?19:26,fontWeight:'700',lineHeight:compact?24:31,textAlign:'right'}}>أوفر باك</AppText></View></View>;
}
