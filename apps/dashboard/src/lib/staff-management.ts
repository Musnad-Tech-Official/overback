import type { SupabaseClient } from '@supabase/supabase-js';
import {resolveStaffAccess,isStaffRole,type StaffRole} from './staff-access.ts';
export const manageableStaffRoles = ['admin','accountant','inventory','sales','support','content','courier'] as const;
export type ManagedRole = typeof manageableStaffRoles[number];
export const isManagedRole = (v:unknown):v is ManagedRole => typeof v==='string' && manageableStaffRoles.some(r=>r===v);
export type StaffMember = {user_id:string;email:string|null;role:StaffRole;active:boolean;created_at:string};
export type StaffAudit = {id:string;actor_id:string;target_id:string;previous_role:StaffRole|null;previous_active:boolean|null;new_role:StaffRole;new_active:boolean;created_at:string};
type Directory = {members:StaffMember[];audit:StaffAudit[]};
function object(v:unknown):v is Record<string,unknown>{return typeof v==='object' && v!==null && !Array.isArray(v);}
function member(v:unknown):v is StaffMember{return object(v)&&typeof v.user_id==='string'&&(typeof v.email==='string'||v.email===null)&&isStaffRole(v.role)&&typeof v.active==='boolean'&&typeof v.created_at==='string';}
function audit(v:unknown):v is StaffAudit{return object(v)&&typeof v.id==='string'&&typeof v.actor_id==='string'&&typeof v.target_id==='string'&&(v.previous_role===null||isStaffRole(v.previous_role))&&(v.previous_active===null||typeof v.previous_active==='boolean')&&isStaffRole(v.new_role)&&typeof v.new_active==='boolean'&&typeof v.created_at==='string';}
export async function readStaffDirectory(client:SupabaseClient):Promise<Directory|null>{
 try{
   const access=await resolveStaffAccess(client);
   if(access.kind!=='allowed'||access.role!=='owner')return null;
   const {data,error}=await client.rpc('overback_staff_manage',{p_action:'list'});
   if(error||!object(data)||!Array.isArray(data.members)||!data.members.every(member)||!Array.isArray(data.audit)||!data.audit.every(audit))return null;
   return {members:data.members,audit:data.audit};
 }catch{return null;}
}
export async function changeStaffMembership(client:SupabaseClient,email:string,role:unknown,active:unknown){
 const address=email.trim();
 if(address.length>254||!/^\S+@\S+\.\S+$/.test(address)||!isManagedRole(role)||typeof active!=='boolean')return 'invalid';
 try{
   const access=await resolveStaffAccess(client);
   if(access.kind!=='allowed'||access.role!=='owner')return 'denied';
   const {data,error}=await client.rpc('overback_staff_manage',{p_action:'set',p_email:address,p_role:role,p_active:active});
   if(error)return error.code==='42501'?'denied':error.code==='22023'?'invalid-target':'failed';
   if(!object(data)||typeof data.changed!=='boolean')return 'failed';
   return data.changed?'saved':'unchanged';
 }catch{return 'failed';}
}
