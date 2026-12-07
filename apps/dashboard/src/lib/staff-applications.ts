import type {SupabaseClient} from '@supabase/supabase-js';
import {staffApplicationStateSchema as stateSchema,staffApplicationRowSchema as rowSchema} from '@overback/validation';
export {staffApplicationSchema,staffApplicationDecisionSchema as decisionSchema} from '@overback/validation';
export const staffApplicationsEnabled=()=>process.env.OVERBACK_STAFF_APPLICATIONS_ENABLED==='true';
export async function applicationState(client:SupabaseClient){try{const {data,error}=await client.rpc('overback_staff_application',{p_action:'state'});return error?null:stateSchema.parse(data).state}catch{return null}}
export async function pendingApplications(client:SupabaseClient,page:number){try{const {data,error}=await client.rpc('overback_staff_application',{p_action:'list',p_page:page});if(error)return null;const rows=rowSchema.array().max(21).parse(data);return {rows:rows.slice(0,20),more:rows.length>20}}catch{return null}}
