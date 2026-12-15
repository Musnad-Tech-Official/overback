import {create} from 'zustand';
import {persist,createJSONStorage,type StateStorage} from 'zustand/middleware';
import {Platform} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type {Session} from '@supabase/supabase-js';

type IntroState={slidesCompleted:boolean;completed:boolean;hydrated:boolean;entryIntent:'login'|null;finishSlides:()=>void;complete:(choice?:'login'|'guest')=>void;consumeEntryIntent:()=>void;markHydrated:()=>void};
// Only a non-sensitive onboarding preference is persisted. Supabase owns the session.
export const deviceStorage:StateStorage={
 async getItem(name){try{return Platform.OS==='web'?(typeof window==='undefined'?null:window.localStorage.getItem(name)):await SecureStore.getItemAsync(name);}catch{return null;}},
 async setItem(name,value){try{if(Platform.OS==='web'){if(typeof window!=='undefined')window.localStorage.setItem(name,value);}else await SecureStore.setItemAsync(name,value);}catch{/* Storage denied: retain the in-memory preference. */}},
 async removeItem(name){try{if(Platform.OS==='web'){if(typeof window!=='undefined')window.localStorage.removeItem(name);}else await SecureStore.deleteItemAsync(name);}catch{/* Storage may be unavailable. */}}
};
export const useIntroStore=create<IntroState>()(persist(
 set=>({slidesCompleted:false,completed:false,hydrated:false,entryIntent:null,finishSlides:()=>set({slidesCompleted:true}),complete:choice=>set({slidesCompleted:true,completed:true,entryIntent:choice==='login'?'login':null}),consumeEntryIntent:()=>set({entryIntent:null}),markHydrated:()=>set({hydrated:true})}),
 {name:'overback.onboarding.v1',storage:createJSONStorage(()=>deviceStorage),skipHydration:true,partialize:s=>({completed:s.completed,slidesCompleted:s.slidesCompleted}),merge:(persisted,current)=>{const p=typeof persisted==='object'&&persisted!==null?persisted as Partial<IntroState>:{};return {...current,completed:p.completed===true,slidesCompleted:p.completed===true||p.slidesCompleted===true}}}
));
let hydration:Promise<void>|undefined;
export function hydrateIntro(){
 if(!hydration)hydration=Promise.resolve(useIntroStore.persist.rehydrate()).catch(()=>{}).then(()=>{useIntroStore.getState().markHydrated();});
 return hydration;
}
type AuthState={ready:boolean;session:Session|null;receiveSession:(session:Session|null)=>void};
export const useAuthStore=create<AuthState>()(set=>({ready:false,session:null,receiveSession:session=>set({ready:true,session})}));

// One-shot, memory-only return path. Never persist credentials or purchase intent.
type AuthReturnPath='/'|'/cart'|'/my-shop'|'/delete-account';
export const useAuthReturn=create<{to:AuthReturnPath;section?:string;status?:string;setTo:(to:AuthReturnPath,params?:{section?:string;status?:string})=>void;clear:()=>void}>()(set=>({to:'/my-shop',setTo:(to,params)=>set({to,section:params?.section,status:params?.status}),clear:()=>set({to:'/my-shop',section:undefined,status:undefined})}));
