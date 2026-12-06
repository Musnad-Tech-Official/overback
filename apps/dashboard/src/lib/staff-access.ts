import type { SupabaseClient, User } from '@supabase/supabase-js';
import {staffRoleSchema} from '@overback/validation';

export const staffRoleLabels = {
  owner:'مالك المتجر', admin:'مدير', accountant:'محاسب', inventory:'المخزون',
  sales:'المبيعات', support:'الدعم', content:'المحتوى', courier:'مندوب التوصيل'
} as const;
export type StaffRole = keyof typeof staffRoleLabels;
export type StaffAccess =
  | {kind:'signed-out'}
  | {kind:'denied'}
  | {kind:'allowed';userId:string;role:StaffRole};

export function isStaffRole(value:unknown):value is StaffRole {
  return staffRoleSchema.safeParse(value).success;
}

// Authorize on the server on each protected request. RLS still enforces row access.
// Never trust JWT metadata, a browser-provided role or an earlier cached membership.
export async function resolveStaffAccess(client:SupabaseClient):Promise<StaffAccess> {
  try {
    const {data:{user},error}=await client.auth.getUser();
    if(error || !user)return {kind:user?'denied':'signed-out'};
    return await resolveSignedInStaff(client,user);
  }catch{
    return {kind:'denied'};
  }
}

// Only call with a verified User returned by a server Auth request, never browser input.
export async function resolveSignedInStaff(client:SupabaseClient,user:User):Promise<StaffAccess>{
 try{
  if(user.is_anonymous||!user.email_confirmed_at||!user.email)return {kind:'denied'};
  const membership=await client.from('staff_memberships').select('role,active').eq('user_id',user.id).eq('active',true).maybeSingle();
  if(membership.error||membership.data?.active!==true||!isStaffRole(membership.data.role))return {kind:'denied'};
  return {kind:'allowed',userId:user.id,role:membership.data.role};
 }catch{return {kind:'denied'}}
}
