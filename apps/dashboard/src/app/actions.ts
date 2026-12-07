'use server';
import { redirect } from 'next/navigation';
import { serverAuth, hasAuthConfig } from '../lib/server-auth';
import { resolveSignedInStaff } from '../lib/staff-access';
import {staffApplicationsEnabled,applicationState} from '../lib/staff-applications';

export async function login(form: FormData) {
  if (!hasAuthConfig()) redirect('/?status=unavailable');
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!email || email.length > 254 || !password || password.length > 1024) redirect('/?status=invalid');
  const client = await serverAuth();
  const {data,error}=await client.auth.signInWithPassword({email,password});
  if(error||!data.user){if(error?.status===429||!error?.status||error.status>=500)redirect('/?status=unavailable');redirect('/?status=invalid');}
  const access=await resolveSignedInStaff(client,data.user);
  if (access.kind!=='allowed') { if(staffApplicationsEnabled()){const state=await applicationState(client);if(state&&state!=='active')redirect('/staff-access');} await client.auth.signOut({scope:'local'}); redirect('/?status=denied'); }
  redirect(access.role==='courier'?'/courier':'/');
}
export async function logout() {
  if (hasAuthConfig()) { const client = await serverAuth(); const {error} = await client.auth.signOut({scope:'local'}); if (error) redirect('/?status=logout-failed'); }
  redirect('/');
}
