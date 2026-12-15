
'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {purchasePlanInputSchema,purchasePlanReceiveSchema,purchaseCostRevisionSchema,idSchema} from '@overback/validation';
import {createPurchasePlan,receivePurchasePlan} from '@overback/api';
const path='/inventory/purchase-plans';
function resultHref(form:FormData,id:string,result:string){
 const page=String(form.get('return_page')??'0');
 const safePage=/^\d{1,5}$/.test(page)?Math.min(Number(page),10000):0;
 const key=idSchema.safeParse(id);
 return path+'?page='+safePage+(key.success?'&plan='+key.data:'')+'&result='+result;
}
async function authorized(){if(!hasAuthConfig()||process.env.OVERBACK_PURCHASE_PLANS_ENABLED!=='true')redirect('/inventory');const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!canManageInventory(access.role))redirect('/');return {client,role:access.role};}
export async function createPlan(form:FormData){
 const {client}=await authorized(),s=(k:string)=>String(form.get(k)??'').trim(),v=form.getAll('variant_id'),q=form.getAll('quantity'),c=form.getAll('unit_cost_yer');
 if(v.length!==q.length||q.length!==c.length)redirect(path+'?result=invalid');
 const parsed=purchasePlanInputSchema.safeParse({id:s('id'),supplier:s('supplier'),note:s('note'),lines:v.map((id,i)=>({variant_id:String(id),quantity:String(q[i]).trim(),unit_cost_yer:String(c[i]).trim()}))});
 if(!parsed.success)redirect(path+'?result=invalid');
 let result='failed';try{await createPurchasePlan(client,parsed.data);result='saved';}catch{}
 redirect(path+'?result='+result);
}
export async function decidePlan(form:FormData){
 const {client,role}=await authorized();if(role!=='owner'&&role!=='admin')redirect('/');
 const id=idSchema.safeParse(form.get('id')),decision=String(form.get('decision')),note=String(form.get('note')??'').trim();
 if(!id.success||!['approved','cancelled'].includes(decision)||note.length<3||note.length>500)redirect(resultHref(form,id.success?id.data:'','invalid'));
 let result='failed';try{const r=await client.rpc('overback_purchase_plan_decide',{p_id:id.data,p_decision:decision,p_note:note});if(!r.error&&r.data===decision)result='saved';else if(r.error?.code==='40001')result='stale';}catch{}
 redirect(resultHref(form,id.data,result));
}

export async function receivePlan(form:FormData){
 const {client}=await authorized(),s=(k:string)=>String(form.get(k)??'').trim();
 const columns=['variant_id','quantity','lot_code','expires_on','cost_revision'].map(k=>form.getAll(k).map(v=>String(v).trim()));
 if(columns.some(c=>c.length!==columns[0]!.length))redirect(resultHref(form,s('plan'),'invalid'));
 const lines=columns[0]!.map((variant_id,i)=>({variant_id,quantity:columns[1]![i],lot_code:columns[2]![i],expires_on:columns[3]![i],cost_revision:columns[4]![i]||null})).filter(l=>l.quantity!=='');
 const p=purchasePlanReceiveSchema.safeParse({plan:s('plan'),request:s('request'),reference:s('reference'),lines});
 if(!p.success)redirect(resultHref(form,s('plan'),'invalid'));
 let result='failed';try{await receivePurchasePlan(client,p.data);result='received';}catch(e){if(e&&typeof e==='object'){const code='code' in e?e.code:null,message='message' in e?e.message:null;if(message==='purchase_cost_changed')result='cost-changed';else if(message==='purchase_plan_overreceipt')result='overreceipt';else if(message==='purchase_plan_closed'||message==='plan_not_approved')result='plan-unavailable';else if(message==='plan_receipt_conflict'||message==='receipt_request_already_used')result='request-conflict';else if(code==='23505')result='duplicate';else if(code==='40001')result='stale';}}
 redirect(resultHref(form,p.data.plan,result));
}

export async function closePlan(form:FormData){
 const {client,role}=await authorized();if(role!=='owner'&&role!=='admin')redirect('/');
 const id=idSchema.safeParse(form.get('plan')),note=String(form.get('note')??'').trim();
 if(!id.success||note.length<3||note.length>500)redirect(resultHref(form,id.success?id.data:'','invalid'));
 let result='failed';try{const r=await client.rpc('overback_close_purchase_plan',{p_plan:id.data,p_note:note});if(!r.error&&r.data==='closed')result='closed';else if(r.error?.code==='40001')result='stale';}catch{}
 redirect(resultHref(form,id.data,result));
}

export async function reviseCost(form:FormData){
 const {client,role}=await authorized();if(role!=='owner'&&role!=='admin')redirect('/');
 const s=(k:string)=>String(form.get(k)??'').trim();
 const p=purchaseCostRevisionSchema.safeParse({id:s('id'),plan:s('plan'),variant:s('variant'),expected:s('expected')||null,cost:s('cost'),note:s('note')});
 if(!p.success)redirect(resultHref(form,s('plan'),'invalid'));
 let result='failed';try{const r=await client.rpc('overback_revise_purchase_plan_cost',{p_id:p.data.id,p_plan:p.data.plan,p_variant:p.data.variant,p_expected:p.data.expected,p_cost:p.data.cost,p_note:p.data.note});if(!r.error&&r.data===p.data.id)result='revised';else if(r.error?.code==='40001')result='stale';}catch{}
 redirect(resultHref(form,p.data.plan,result));
}
