import {idSchema,returnPolicyInputSchema} from '@overback/validation';
import type {serverAuth} from './server-auth';
export type PolicyRow={id:string;kind:'product'|'category';target:string;target_name:string;allowed:boolean;days:number;refund_delivery:boolean;updated_at:string};
export async function loadReturnPolicies(client:Awaited<ReturnType<typeof serverAuth>>,kind:'all'|'product'|'category',search:string,page:number){
 const {data,error}=await client.rpc('overback_return_policy_rows',{p_kind:kind,p_search:search,p_page:page});if(error)throw error;
 if(!Array.isArray(data)||data.length>31)throw Error('Invalid policy list');
 const rows=data.map((value:unknown):PolicyRow=>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid policy row');
  const r=value as Record<string,unknown>,v=returnPolicyInputSchema.parse({kind:r.kind,target:r.target,allowed:r.allowed,days:r.days,refund_delivery:r.refund_delivery}),id=idSchema.parse(r.id);
  if(typeof r.target_name!=='string'||typeof r.updated_at!=='string'||!Number.isFinite(Date.parse(r.updated_at)))throw Error('Invalid policy row');
  return {...v,id,target_name:r.target_name,updated_at:r.updated_at};
 });
 return {rows:rows.slice(0,30),more:rows.length>30};
}
