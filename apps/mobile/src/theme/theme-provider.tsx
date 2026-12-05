import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Platform,useColorScheme} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import {theme,resolveTheme,type ThemeMode,type ThemePreference} from '@overback/theme';
type Value={mode:ThemeMode;preference:ThemePreference;setPreference:(v:ThemePreference)=>void;colors:typeof theme.light|typeof theme.dark};
const Context=createContext<Value|null>(null);
const key='overback.theme.preference.v1';
async function readPreference(){
 if(Platform.OS==='web')return typeof window==='undefined'?null:window.localStorage.getItem(key);
 return SecureStore.getItemAsync(key);
}
async function writePreference(value:ThemePreference){
 if(Platform.OS==='web'){if(typeof window!=='undefined')window.localStorage.setItem(key,value);return;}
 await SecureStore.setItemAsync(key,value);
}
export function ThemeProvider({children}:{children:ReactNode}){
 const system=useColorScheme();
 const [preference,setCurrent]=useState<ThemePreference>('system');
 const changed=useRef(false);
 const writes=useRef<Promise<void>>(Promise.resolve());
 useEffect(()=>{
  let active=true;
  void readPreference().then(value=>{
   if(active&&!changed.current&&(value==='system'||value==='light'||value==='dark'))setCurrent(value);
  }).catch(()=>{/* Storage unavailable: retain system preference. */});
  return ()=>{active=false;};
 },[]);
 const setPreference=useCallback((value:ThemePreference)=>{
  changed.current=true;
  setCurrent(value);
  writes.current=writes.current.then(()=>writePreference(value)).catch(()=>{/* Keep in-memory preference if storage is unavailable. */});
 },[]);
 const mode=resolveTheme(preference,system);
 const value=useMemo(()=>({mode,preference,setPreference,colors:theme[mode]}),[mode,preference,setPreference]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useTheme(){const value=useContext(Context);if(!value)throw Error('ThemeProvider required');return value;}
