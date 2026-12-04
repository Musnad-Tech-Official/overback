import 'react-native-url-polyfill/auto';
import { createClient, processLock, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { sessionStorage } from './session-storage';

let client: SupabaseClient | undefined;
export function getAuthClient(): SupabaseClient {
  if (client) return client;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key?.startsWith('sb_publishable_')) throw new Error('Missing public Supabase configuration');
  client = createClient(url, key, {
    auth: { storage: sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, lock: processLock, flowType: 'pkce' }
  });
  return client;
}
export function attachAuthRefresh() {
  const auth = getAuthClient().auth;
  if (Platform.OS === 'web') return () => {};
  const update = (state: string | null | undefined) => { if (state === 'active') auth.startAutoRefresh(); else auth.stopAutoRefresh(); };
  update(AppState.currentState);
  const listener = AppState.addEventListener('change', update);
  return () => { listener.remove(); auth.stopAutoRefresh(); };
}
