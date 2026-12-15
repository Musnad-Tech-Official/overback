import type { SupabaseClient } from '@supabase/supabase-js';
import {resolveStaffAccess,type StaffAccess,type StaffRole} from './staff-access.ts';
import {managedStaffRoles,managedRoleSchema,staffChangeSchema,staffDirectorySchema,staffChangedSchema} from '@overback/validation';
export const manageableStaffRoles=managedStaffRoles;
export type ManagedRole = typeof manageableStaffRoles[number];
export const isManagedRole = (v:unknown):v is ManagedRole => managedRoleSchema.safeParse(v).success;
export type StaffMember = {user_id:string;email:string|null;role:StaffRole;active:boolean;created_at:string};
export type StaffAudit = {id:string;actor_id:string;target_id:string;previous_role:StaffRole|null;previous_active:boolean|null;new_role:StaffRole;new_active:boolean;created_at:string};
type Directory = {members:StaffMember[];audit:StaffAudit[]};
export async function readStaffDirectory(client:SupabaseClient,verifiedAccess?:StaffAccess):Promise<Directory|null>{
 try{
   // Reuse only authorization verified by the current server request; the RPC rechecks owner access.
   const access=verifiedAccess??await resolveStaffAccess(client);
   if(access.kind!=='allowed'||access.role!=='owner')return null;
   const {data,error}=await client.rpc('overback_staff_manage',{p_action:'list'});
   if(error)return null;
   const parsed=staffDirectorySchema.safeParse(data);return parsed.success?parsed.data:null;
 }catch{return null;}
}
export async function changeStaffMembership(client:SupabaseClient,email:string,role:unknown,active:unknown){
 const parsed=staffChangeSchema.safeParse({email,role,active});if(!parsed.success)return 'invalid';
 const address=parsed.data.email;
 try{
   const access=await resolveStaffAccess(client);
   if(access.kind!=='allowed'||access.role!=='owner')return 'denied';
   const {data,error}=await client.rpc('overback_staff_manage',{p_action:'set',p_email:address,p_role:parsed.data.role,p_active:parsed.data.active});
   if(error)return error.code==='42501'?'denied':error.code==='22023'?'invalid-target':'failed';
   const result=staffChangedSchema.safeParse(data);if(!result.success)return 'failed';
   return result.data.changed?'saved':'unchanged';
 }catch{return 'failed';}
}
