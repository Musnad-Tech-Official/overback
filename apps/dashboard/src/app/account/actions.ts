'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {changeSignedInPassword,revokeOtherAccountSessions,type AccountSecurityResult} from '@overback/api';
async function accountAction(form:FormData,kind:'password'|'sessions'){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role==='courier')redirect('/');
 const {data,error}=await client.auth.getUser(),expected=String(form.get('userId')??'');
 if(error||!data.user||expected!==data.user.id)redirect('/account?security=identity-changed');
 let result:AccountSecurityResult='invalid';
 if(kind==='password')result=await changeSignedInPassword(client,expected,String(form.get('current')??''),String(form.get('next')??''),String(form.get('repeat')??''));
 else if(form.get('confirmed')==='yes')result=await revokeOtherAccountSessions(client,expected);
 redirect('/account?security='+result);
}
export async function changeAccountPassword(form:FormData){return accountAction(form,'password')}
export async function revokeAccountSessions(form:FormData){return accountAction(form,'sessions')}
