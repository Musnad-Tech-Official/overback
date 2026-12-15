import {useEffect,useState,type ReactNode} from 'react';
import {AppState,Platform} from 'react-native';
import {QueryClient,QueryClientProvider,focusManager} from '@tanstack/react-query';
import {useAuthStore} from '../state/app-state';
export function QueryProvider({children}:{children:ReactNode}){
 const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{staleTime:30_000,gcTime:5*60_000,retry:1},mutations:{retry:false}}}));
 useEffect(()=>{if(Platform.OS==='web')return;focusManager.setFocused(AppState.currentState==='active');const sub=AppState.addEventListener('change',state=>focusManager.setFocused(state==='active'));return()=>{sub.remove();focusManager.setFocused(undefined)};},[]);
 useEffect(()=>useAuthStore.subscribe((next,previous)=>{const old=previous.session?.user.id;if(!old||old===next.session?.user.id)return;const filter={predicate:(q:{queryKey:readonly unknown[]})=>q.queryKey.includes(old)};void client.cancelQueries(filter);client.removeQueries(filter);}),[client]);
 return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
