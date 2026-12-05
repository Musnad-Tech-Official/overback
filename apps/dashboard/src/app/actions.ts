'use server';
import { redirect } from 'next/navigation';
import { serverAuth, hasAuthConfig } from '../lib/server-auth';
import { resolveStaffAccess } from '../lib/staff-access';

export async function login(form: FormData) {
  if (!hasAuthConfig()) redirect('/?status=unavailable');
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!email || email.length > 254 || !password || password.length > 1024) redirect('/?status=invalid');
  const client = await serverAuth();
  const { error } = await client.auth.signInWithPassword({email,password});
  if (error) redirect('/?status=invalid');
  const access = await resolveStaffAccess(client);
  if (access.kind!=='allowed') { await client.auth.signOut({scope:'local'}); redirect('/?status=denied'); }
  redirect('/');
}
export async function logout() {
  if (hasAuthConfig()) { const client = await serverAuth(); const {error} = await client.auth.signOut({scope:'local'}); if (error) redirect('/?status=logout-failed'); }
  redirect('/');
}
