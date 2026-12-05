import {useEffect,useState,type ReactNode} from 'react';
import {AppState,Platform} from 'react-native';
import {QueryClient,QueryClientProvider,focusManager} from '@tanstack/react-query';
export function QueryProvider({children}:{children:ReactNode}){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{staleTime:30_000,gcTime:5*60_000,retry:1},mutations:{retry:false}}}));
 useEffect(()=>{if(Platform.OS==='web')return;const sub=AppState.addEventListener('change',state=>focusManager.setFocused(state==='active'));return()=>sub.remove();},[]);
 return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
