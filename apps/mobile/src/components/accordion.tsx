import {useState,type ReactNode} from 'react';
import {Pressable,View} from 'react-native';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
import Animated from 'react-native-reanimated';
import {enterPanel,exitPanel} from './motion';
export function Accordion({title,children,initialOpen=false}:{title:string;children:ReactNode;initialOpen?:boolean}){
 const [open,setOpen]=useState(initialOpen),{colors}=useTheme();
 return <View style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:10,overflow:'hidden'}}><Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)} style={{minHeight:48,padding:10,flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}><AppText style={{fontSize:15,fontWeight:'700',color:colors.text}}>{title}</AppText><View style={{transform:[{rotate:open?'-90deg':'90deg'}]}}><Icon name="chevron" color={colors.muted} size={20}/></View></Pressable>{open&&<Animated.View entering={enterPanel} exiting={exitPanel} style={{gap:8,borderTopWidth:1,borderColor:colors.border,padding:12}}>{children}</Animated.View>}</View>
}
