import type { SupabaseClient } from '@supabase/supabase-js';

export function normalizeDisplayName(value:string):string|null {
  const name=value.trim();
  return name.length>0&&Array.from(name).length<=100&&!/[\u0000-\u001f\u007f-\u009f]/.test(name)?name:null;
}
async function verifiedUserId(client:SupabaseClient,expectedUserId:string) {
  const {data:{user},error}=await client.auth.getUser();
  if(error||!user||user.id!==expectedUserId||user.is_anonymous||!user.email_confirmed_at)throw new Error('Unverified identity');
  return user.id;
}
export async function readOwnProfile(client:SupabaseClient,expectedUserId:string) {
  const id=await verifiedUserId(client,expectedUserId);
  const {data,error}=await client.from('customer_profiles').select('display_name').eq('user_id',id).maybeSingle();
  if(error)throw new Error('Profile read failed');
  return typeof data?.display_name==='string'?data.display_name:null;
}
export async function saveOwnProfile(client:SupabaseClient,expectedUserId:string,value:string) {
  const name=normalizeDisplayName(value);
  if(name===null)throw new Error('Invalid display name');
  const id=await verifiedUserId(client,expectedUserId);
  const existing=await client.from('customer_profiles').select('user_id').eq('user_id',id).maybeSingle();
  if(existing.error)throw new Error('Profile lookup failed');
  // Do not upsert user_id: RLS grants only UPDATE(display_name).
  const result=existing.data
    ?await client.from('customer_profiles').update({display_name:name}).eq('user_id',id).select('display_name').single()
    :await client.from('customer_profiles').insert({user_id:id,display_name:name}).select('display_name').single();
  if(result.error||result.data?.display_name!==name)throw new Error('Profile write not confirmed');
  return name;
}
