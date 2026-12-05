import {View,type ViewStyle} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {theme,brandMark} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function BrandMark({size=56,inverse=false}:{size?:number;inverse?:boolean}){
 const fill=inverse?theme.brand.onPrimary:theme.brand.primary;
 return <Svg width={size} height={size} viewBox="0 0 120 120" accessibilityLabel="شعار أوفر باك">
 <Path d={brandMark.handle} stroke={fill} strokeWidth={10} strokeLinecap="round" fill="none"/>
 <Path d={brandMark.bag} fill={fill}/>
 <Path d={brandMark.check} stroke={theme.brand.accent} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
 </Svg>;
}
export function Brand({inverse=false,style}:{inverse?:boolean;style?:ViewStyle}){
 const {colors}=useTheme();const color=inverse?theme.brand.onPrimary:colors.text;
 return <View style={[{flexDirection:'row-reverse',alignItems:'center',gap:10},style]}><BrandMark inverse={inverse}/><View><AppText style={{color,fontSize:26,fontWeight:'700',lineHeight:31,textAlign:'right'}}>أوفر باك</AppText><AppText style={{color,fontSize:16,fontWeight:'700',lineHeight:20,textAlign:'right'}}>overback</AppText></View></View>;
}
