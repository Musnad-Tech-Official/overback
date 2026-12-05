import {create} from 'zustand';
import {persist,createJSONStorage} from 'zustand/middleware';
import {deviceStorage} from './app-state';
import type {Currency} from '@overback/types';
export type {Currency} from '@overback/types';
type State={regionId:string|null;currency:Currency;favorites:string[];hydrated:boolean;setRegion:(id:string|null)=>void;setCurrency:(currency:Currency)=>void;toggleFavorite:(id:string)=>void;markHydrated:()=>void};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export const useCatalogState=create<State>()(persist(set=>({regionId:null,currency:'YER',favorites:[],hydrated:false,
 setRegion:regionId=>set({regionId,currency:'YER'}),
 setCurrency:currency=>set({currency}),
 toggleFavorite:id=>set(s=>({favorites:s.favorites.includes(id)?s.favorites.filter(v=>v!==id):[id,...s.favorites].slice(0,100)})),
 markHydrated:()=>set({hydrated:true})
}),{name:'overback.catalog.v1',storage:createJSONStorage(()=>deviceStorage),skipHydration:true,partialize:s=>({regionId:s.regionId,currency:s.currency,favorites:s.favorites}),merge:(stored,current)=>{
 const p=typeof stored==='object'&&stored!==null?stored as Partial<State>:{};
 return {...current,regionId:uuid(p.regionId)?p.regionId:null,currency:p.currency==='SAR'||p.currency==='USD'?p.currency:'YER',favorites:Array.isArray(p.favorites)?[...new Set(p.favorites.filter(uuid))].slice(0,100):[]};
}}));
let hydration:Promise<void>|undefined;
export function hydrateCatalog(){return hydration??=Promise.resolve(useCatalogState.persist.rehydrate()).catch(()=>{}).then(()=>{useCatalogState.getState().markHydrated()});}
