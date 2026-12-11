import type {TextProps} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
/** Display-only formatting: keep the formatter, decimal amounts and currency contract unchanged. */
export function Price({label,size=16,muted=false,previous=false,style,...props}:TextProps&{label:string;size?:number;muted?:boolean;previous?:boolean}){
 const {colors}=useTheme();
 return <AppText {...props} style={[{color:muted||previous?colors.muted:colors.link,fontSize:size,fontWeight:muted||previous?'400':'700',textAlign:'right',writingDirection:'ltr',textDecorationLine:previous?'line-through':'none'},style]}>{label}</AppText>;
}
