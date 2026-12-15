'use server';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {staffApplicationsEnabled,staffApplicationSchema,applicationState} from '../../lib/staff-applications';
export async function requestMembership(form:FormData){
 if(!hasAuthConfig()||!staffApplicationsEnabled())redirect('/');
 const client=await serverAuth(),state=await applicationState(client);
 if(state!=='none')redirect('/staff-access');
 const p=staffApplicationSchema.safeParse({name:form.get('name'),phone:form.get('phone')});
 if(!p.success)redirect('/staff-access?status=invalid');
 const {error}=await client.rpc('overback_staff_application',{p_action:'submit',p_name:p.data.name,p_phone:p.data.phone});
 redirect(error?'/staff-access?status=failed':'/staff-access');
}
