import {createContext,useContext,useMemo,useState,type ReactNode} from 'react';
import {useColorScheme} from 'react-native';
import {theme,resolveTheme,type ThemeMode,type ThemePreference} from '@overback/theme';
type Value={mode:ThemeMode;preference:ThemePreference;setPreference:(v:ThemePreference)=>void;colors:typeof theme.light|typeof theme.dark};
const Context=createContext<Value|null>(null);
export function ThemeProvider({children}:{children:ReactNode}){
 const system=useColorScheme();
 const [preference,setPreference]=useState<ThemePreference>('system');
 const mode=resolveTheme(preference,system);
 const value=useMemo(()=>({mode,preference,setPreference,colors:theme[mode]}),[mode,preference]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useTheme(){const value=useContext(Context);if(!value)throw Error('ThemeProvider required');return value;}
