import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import {timedBackendFetch} from './backend-timing';

export function hasAuthConfig() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'));
}
export async function serverAuth() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key?.startsWith('sb_publishable_')) throw new Error('Missing public Supabase configuration');
  const store = await cookies();
  return createServerClient(url,key,{
    ...(process.env.OVERBACK_BACKEND_TIMING_ENABLED==='true'?{global:{fetch:timedBackendFetch(fetch,entry=>console.info('[overback-backend-timing]',JSON.stringify(entry)))}}:{}),
    cookies:{
      getAll:()=>store.getAll(),
      setAll(values){ try { values.forEach(({name,value,options})=>store.set(name,value,options)); } catch { /* Proxy refreshes cookies for server components. */ } }
    }
  });
}
