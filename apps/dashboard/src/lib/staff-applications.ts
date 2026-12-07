import type {SupabaseClient} from '@supabase/supabase-js';
import {z} from 'zod';
import {idSchema,managedRoleSchema} from '@overback/validation';
export const staffApplicationsEnabled=()=>process.env.OVERBACK_STAFF_APPLICATIONS_ENABLED==='true';
export const staffApplicationSchema=z.strictObject({name:z.string().trim().min(2).max(100),phone:z.string().regex(/^\+?[0-9]{7,15}$/)});
const stateSchema=z.strictObject({state:z.enum(['none','pending','approved','rejected','disabled','active'])});
const rowSchema=z.strictObject({user_id:idSchema,full_name:z.string(),phone:z.string(),email:z.string(),created_at:z.string(),status:z.literal('pending')});
export const decisionSchema=z.strictObject({target:idSchema,decision:z.enum(['approve','reject']),role:managedRoleSchema,note:z.string().trim().min(3).max(500)});
export async function applicationState(client:SupabaseClient){try{const {data,error}=await client.rpc('overback_staff_application',{p_action:'state'});return error?null:stateSchema.parse(data).state}catch{return null}}
export async function pendingApplications(client:SupabaseClient,page:number){try{const {data,error}=await client.rpc('overback_staff_application',{p_action:'list',p_page:page});if(error)return null;const rows=rowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}catch{return null}}
