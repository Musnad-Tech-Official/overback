import {useState,type ReactNode} from 'react';
import {Pressable,View} from 'react-native';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
export function Accordion({title,children,initialOpen=false}:{title:string;children:ReactNode;initialOpen?:boolean}){
 const [open,setOpen]=useState(initialOpen),{colors}=useTheme();
 // No exiting layout animation: the collapsed subtree must relinquish its layout synchronously.
 return <View className="rounded-xl overflow-hidden border" style={{backgroundColor:colors.surface,borderColor:colors.border}} testID={'accordion-'+title}>
 <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(v=>!v)} className="min-h-12 px-3 py-2 flex-row-reverse items-center justify-between gap-2"><AppText className="text-[15px]" style={{fontWeight:'700',color:colors.text}}>{title}</AppText><View style={{transform:[{rotate:open?'90deg':'-90deg'}]}}><Icon name="chevron" color={colors.muted} size={18}/></View></Pressable>
 {open&&<View className="gap-2 border-t p-3" style={{borderColor:colors.border}}>{children}</View>}
 </View>;
}
