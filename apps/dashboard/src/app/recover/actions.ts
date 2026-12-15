'use server';
import { redirect } from 'next/navigation';
import { createPublicClient } from '../../lib/supabase';
import { validEmail,validCode,validPassword,resetEmailPassword } from '../../lib/email-flows';
const enabled=()=>process.env.OVERBACK_EMAIL_OTP_ENABLED==='true';
export async function requestCode(form:FormData){
 if(!enabled())redirect('/recover?status=unavailable');
 const email=String(form.get('email')??'').trim();
 if(!validEmail(email))redirect('/recover?status=invalid');
 try{await createPublicClient().auth.resetPasswordForEmail(email);}catch{/* Generic response to avoid account enumeration. */}
 redirect('/recover?status=requested');
}
export async function changePassword(form:FormData){
 if(!enabled())redirect('/recover?status=unavailable');
 const email=String(form.get('email')??'').trim(),code=String(form.get('code')??''),password=String(form.get('password')??'');
 if(!validEmail(email)||!validCode(code)||!validPassword(password)||password!==String(form.get('repeat')??''))redirect('/recover?status=invalid');
 let status='failed';
 try{const result=await resetEmailPassword(createPublicClient(),email,code,password);if(result==='changed'||result==='changed-revoke-failed'||result==='same-password'||result==='weak-password'||result==='invalid-code')status=result;}catch{/* Generic error. */}
 redirect('/recover?status='+status);
}
