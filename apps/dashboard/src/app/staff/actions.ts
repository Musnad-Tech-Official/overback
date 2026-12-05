'use server';
import {redirect} from 'next/navigation';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {changeStaffMembership} from '../../lib/staff-management';
export async function saveStaff(form:FormData){
 if(!hasAuthConfig())redirect('/staff?status=unavailable');
 const email=String(form.get('email')??'');
 const role=form.get('role'),active=form.get('active');
 if(active!=='true'&&active!=='false')redirect('/staff?status=invalid');
 const result=await changeStaffMembership(await serverAuth(),email,role,active==='true');
 redirect('/staff?status='+result);
}
