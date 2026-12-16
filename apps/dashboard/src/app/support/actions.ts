'use server';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {idSchema,supportReplySchema,supportStateSchema} from '@overback/validation';
import {replySupportTicket,closeSupportTicket} from '@overback/api';
export async function supportAction(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_SUPPORT_ENABLED!=='true')redirect('/content');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='support'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true'))redirect('/');
 const id=idSchema.safeParse(form.get('ticket'));if(!id.success)redirect('/support?result=invalid');
 const action=form.get('action');let result='failed';
 try{if(action==='reply'){const p=supportReplySchema.parse({ticket:id.data,id:form.get('id'),body:form.get('body')});await replySupportTicket(client,p,true);result='saved';}else if(action==='close'&&form.get('confirmed')==='yes'){await closeSupportTicket(client,id.data,true);result='saved';}}catch{}
 const state=supportStateSchema.safeParse(form.get('return_state')),rawPage=form.get('return_page');
 const page=typeof rawPage==='string'&&/^\d{1,5}$/.test(rawPage)?Math.min(Number(rawPage),10000):0;
 const query=new URLSearchParams({ticket:id.data,state:state.success?state.data:'open',page:String(page),result});
 redirect('/support?'+query.toString());
}
