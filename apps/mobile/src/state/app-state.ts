import {create} from 'zustand';
import {persist,createJSONStorage,type StateStorage} from 'zustand/middleware';
import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type {Session} from '@supabase/supabase-js';

type IntroState={completed:boolean;hydrated:boolean;complete:()=>void;markHydrated:()=>void};
// Only a non-sensitive onboarding preference is persisted. Supabase owns the session.
export const deviceStorage:StateStorage={
 async getItem(name){try{return Platform.OS==='web'?(typeof window==='undefined'?null:window.localStorage.getItem(name)):await SecureStore.getItemAsync(name);}catch{return null;}},
 async setItem(name,value){try{if(Platform.OS==='web'){if(typeof window!=='undefined')window.localStorage.setItem(name,value);}else await SecureStore.setItemAsync(name,value);}catch{/* Storage denied: retain the in-memory preference. */}},
 async removeItem(name){try{if(Platform.OS==='web'){if(typeof window!=='undefined')window.localStorage.removeItem(name);}else await SecureStore.deleteItemAsync(name);}catch{/* Storage may be unavailable. */}}
};
export const useIntroStore=create<IntroState>()(persist(
 set=>({completed:false,hydrated:false,complete:()=>set({completed:true}),markHydrated:()=>set({hydrated:true})}),
 {name:'overback.onboarding.v1',storage:createJSONStorage(()=>deviceStorage),skipHydration:true,partialize:s=>({completed:s.completed}),merge:(persisted,current)=>({...current,completed:typeof persisted==='object'&&persisted!==null&&'completed' in persisted&&persisted.completed===true})}
));
let hydration:Promise<void>|undefined;
export function hydrateIntro(){
 if(!hydration)hydration=Promise.resolve(useIntroStore.persist.rehydrate()).catch(()=>{}).then(()=>{useIntroStore.getState().markHydrated();});
 return hydration;
}
type AuthState={ready:boolean;session:Session|null;receiveSession:(session:Session|null)=>void};
export const useAuthStore=create<AuthState>()(set=>({ready:false,session:null,receiveSession:session=>set({ready:true,session})}));

// One-shot, memory-only return path. Never persist credentials or purchase intent.
export const useAuthReturn=create<{to:'/cart'|'/my-shop'|'/delete-account';setTo:(to:'/cart'|'/my-shop'|'/delete-account')=>void;clear:()=>void}>()(set=>({to:'/my-shop',setTo:to=>set({to}),clear:()=>set({to:'/my-shop'})}));
