import { createClient } from '@supabase/supabase-js';
// Read-only foundation client; persistent native sessions are implemented in stage 03.
export function createPublicClient() {
 const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
 const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if (!url || !key || !key.startsWith('sb_publishable_')) throw new Error('Missing public Supabase configuration');
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
