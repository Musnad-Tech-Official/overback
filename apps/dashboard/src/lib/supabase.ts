import { createClient } from '@supabase/supabase-js';
// Public reads only. Cookie-aware server authentication belongs to stage 03.
export function createPublicClient() {
 const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if (!url || !key || !key.startsWith('sb_publishable_')) throw new Error('Missing public Supabase configuration');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
