'use server';
import { redirect } from 'next/navigation';
import { serverAuth, hasAuthConfig } from '../lib/server-auth';

export async function login(form: FormData) {
  if (!hasAuthConfig()) redirect('/?status=unavailable');
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  if (!email || email.length > 254 || !password || password.length > 1024) redirect('/?status=invalid');
  const client = await serverAuth();
  const { error } = await client.auth.signInWithPassword({email,password});
  if (error) redirect('/?status=invalid');
  const {data:{user},error:userError} = await client.auth.getUser();
  if (userError || !user || user.is_anonymous) { await client.auth.signOut({scope:'local'}); redirect('/?status=denied'); }
  const membership = await client.from('staff_memberships').select('role,active').eq('user_id',user.id).eq('active',true).maybeSingle();
  if (membership.error || !membership.data?.active) { await client.auth.signOut({scope:'local'}); redirect('/?status=denied'); }
  redirect('/');
}
export async function logout() {
  if (hasAuthConfig()) { const client = await serverAuth(); const {error} = await client.auth.signOut({scope:'local'}); if (error) redirect('/?status=logout-failed'); }
  redirect('/');
}
