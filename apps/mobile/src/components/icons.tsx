// Render official, pinned Lucide artwork through installed react-native-svg.
import {View} from 'react-native';
import {SvgXml} from 'react-native-svg';
import {useTheme} from '../theme/theme-provider';
import {mainGlyphs} from './lucide-main';
import {extraGlyphs} from './lucide-extra';
const glyphs={...mainGlyphs,...extraGlyphs};
export type IconName=keyof typeof glyphs;
export function Icon({name,size=24,color,filled=false}:{name:IconName;size?:number;color?:string;filled?:boolean}){
 const {colors}=useTheme(),ink=color??colors.text;
 const xml=glyphs[name].replace('stroke="currentColor"','stroke="'+ink+'"').replace('fill="none"',filled&&name==='heart'?'fill="'+ink+'"':'fill="none"');
 return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"><SvgXml xml={xml} width={size} height={size}/></View>;
}
