import type { SupabaseClient } from '@supabase/supabase-js';
import {displayNameSchema} from '@overback/validation';

export function normalizeDisplayName(value:string):string|null {
  const parsed=displayNameSchema.safeParse(value);return parsed.success?parsed.data:null;
}
async function verifiedUserId(client:SupabaseClient,expectedUserId:string) {
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user||user.id!==expectedUserId||user.is_anonymous||!(user.email_confirmed_at||user.phone_confirmed_at))throw new Error('Unverified identity');
  return user;
}
export async function readOwnProfile(client:SupabaseClient,expectedUserId:string,signal?:AbortSignal) {
  const user=await verifiedUserId(client,expectedUserId),id=user.id;
  signal?.throwIfAborted();
  let query=client.from('customer_profiles').select('display_name').eq('user_id',id);if(signal)query=query.abortSignal(signal);
  const {data,error}=await query.maybeSingle();
  if(error)throw new Error('Profile read failed');
  return typeof data?.display_name==='string'?data.display_name:typeof user.user_metadata?.full_name==='string'?normalizeDisplayName(user.user_metadata.full_name):null;
}
export async function saveOwnProfile(client:SupabaseClient,expectedUserId:string,value:string) {
  const name=normalizeDisplayName(value);
  if(name===null)throw new Error('Invalid display name');
  const id=(await verifiedUserId(client,expectedUserId)).id;
  const existing=await client.from('customer_profiles').select('user_id').eq('user_id',id).maybeSingle();
  if(existing.error)throw new Error('Profile lookup failed');
  // Do not upsert user_id: RLS grants only UPDATE(display_name).
  const result=existing.data
    ?await client.from('customer_profiles').update({display_name:name}).eq('user_id',id).select('display_name').single()
    :await client.from('customer_profiles').insert({user_id:id,display_name:name}).select('display_name').single();
  if(result.error||result.data?.display_name!==name)throw new Error('Profile write not confirmed');
  return name;
}
