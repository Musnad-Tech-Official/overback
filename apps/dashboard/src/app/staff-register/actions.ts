'use server';
import {redirect} from 'next/navigation';
import {createPublicClient} from '../../lib/supabase';
import {registerEmail,confirmEmail,validEmail} from '../../lib/email-flows';
import {staffApplicationsEnabled} from '../../lib/staff-applications';
const enabled=()=>staffApplicationsEnabled()&&process.env.OVERBACK_EMAIL_OTP_ENABLED==='true';
export async function registerStaff(form:FormData){
 if(!enabled())redirect('/staff-register?status=unavailable');
 const email=String(form.get('email')??''),password=String(form.get('password')??'');
 if(password!==String(form.get('repeat')??''))redirect('/staff-register?status=invalid');
 let result='unavailable';try{result=await registerEmail(createPublicClient(),email,password)}catch{}
 redirect('/staff-register?status='+result);
}
export async function confirmStaff(form:FormData){
 if(!enabled())redirect('/staff-register?status=unavailable');
 let ok=false;try{ok=await confirmEmail(createPublicClient(),String(form.get('email')??''),String(form.get('code')??''))}catch{}
 redirect(ok?'/?status=staff-confirmed':'/staff-register?status=invalid-code');
}
export async function resendStaff(form:FormData){
 if(!enabled())redirect('/staff-register?status=unavailable');
 const email=String(form.get('email')??'').trim();if(!validEmail(email))redirect('/staff-register?status=invalid');
 try{await createPublicClient().auth.resend({type:'signup',email})}catch{}
 redirect('/staff-register?status=requested');
}
