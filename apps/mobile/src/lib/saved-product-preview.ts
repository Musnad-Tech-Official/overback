import type {SupabaseClient} from '@supabase/supabase-js';
import type {Offer} from '@overback/types';
import {idSchema} from '@overback/validation';
import {sessionStorage} from './session-storage';
import {useAuthStore} from '../state/app-state';

export type SavedProductPreview={id:string;name:string;variant:string;image:string|null};
export const previewActor=()=>useAuthStore.getState().session?.user.id??'guest';
const key=(actor:string)=>'overback.saved-preview.v1.'+actor;
const queues=new Map<string,Promise<unknown>>();
function clean(value:unknown):SavedProductPreview|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<SavedProductPreview>;
 if(!idSchema.safeParse(v.id).success||typeof v.name!=='string'||!v.name.trim()||typeof v.variant!=='string')return null;
 return {id:v.id!,name:v.name.slice(0,180),variant:v.variant.slice(0,120),image:typeof v.image==='string'&&/^https:\/\//i.test(v.image)&&v.image.length<=800?v.image:null};
}
export async function readSavedPreviews(actor:string):Promise<SavedProductPreview[]>{
 try{const raw:unknown=JSON.parse(await sessionStorage.getItem(key(actor))??'[]');return Array.isArray(raw)?raw.slice(0,100).flatMap(v=>{const row=clean(v);return row?[row]:[]}):[]}catch{return []}
}
export function previewOf(o:Offer):SavedProductPreview{return {id:o.variant_id,name:o.product_name,variant:o.variant_name,image:o.image_url}}
export function rememberSavedPreviews(actor:string,rows:SavedProductPreview[]){
 const prev=queues.get(actor)??Promise.resolve();
 const job=prev.catch(()=>{}).then(async()=>{const old=await readSavedPreviews(actor),incoming=rows.flatMap(v=>{const row=clean(v);return row?[row]:[]});const merged=[...new Map([...incoming,...old.filter(v=>!incoming.some(r=>r.id===v.id))].map(v=>[v.id,v])).values()].slice(0,100);
 // Display-only metadata: never retain a historical price or stock as a purchasable offer.
 let serialized=JSON.stringify(merged);while(Array.from(serialized).length>95000&&merged.length){merged.pop();serialized=JSON.stringify(merged)}
 await sessionStorage.setItem(key(actor),serialized);}).catch(()=>{});
 queues.set(actor,job);void job.finally(()=>{if(queues.get(actor)===job)queues.delete(actor)});return job;
}
export async function loadPublicSavedPreviews(client:SupabaseClient,ids:string[],signal:AbortSignal){
 if(!ids.length)return [];
 const {data,error}=await client.from('catalog_variants').select('id,name_ar,catalog_products!inner(name_ar,image_url)').in('id',ids).abortSignal(signal);
 if(error)throw error;
 return (data??[]).flatMap(row=>{const r=row as unknown as {id:string;name_ar:string;catalog_products:{name_ar:string;image_url:string|null}|null};const v=clean({id:r.id,name:r.catalog_products?.name_ar,variant:r.name_ar,image:r.catalog_products?.image_url});return v?[v]:[]});
}
