import { createContext, useContext, type ReactNode } from 'react';
import { Platform, Text, TextInput, StyleSheet, type TextProps, type TextInputProps } from 'react-native';
const FontContext = createContext(false);
export function TypographyProvider({loaded,children}:{loaded:boolean;children:ReactNode}) {
 return <FontContext.Provider value={loaded}>{children}</FontContext.Provider>;
}
export function useAppFont(){return useContext(FontContext)?'Tajawal_400Regular':undefined;}
export function AppText({style,...props}:TextProps){
 const loaded=useContext(FontContext);
 const weight=StyleSheet.flatten(style)?.fontWeight;
 const bold=weight==='bold'||Number(weight)>=600;
 return <Text {...props} style={[Platform.OS==='web'?{direction:'rtl'}:{writingDirection:'rtl',...(!props.className?.includes('text-center')&&!props.className?.includes('text-left')?{textAlign:'right' as const}:{})},style,loaded?{fontFamily:bold?'Tajawal_700Bold':'Tajawal_400Regular',fontWeight:'normal'}:undefined]}/>;
}
export function AppTextInput({style,...props}:TextInputProps){
 const fontFamily=useAppFont();
 return <TextInput {...props} style={[Platform.OS!=='web'&&!props.className?.includes('text-center')?{writingDirection:'rtl',textAlign:'right'}:undefined,style,fontFamily?{fontFamily}:undefined]}/>;
}
