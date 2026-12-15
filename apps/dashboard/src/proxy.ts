import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key?.startsWith('sb_publishable_')) {
    const client = createServerClient(url,key,{
      cookies:{
        getAll:()=>request.cookies.getAll(),
        setAll(values){
          values.forEach(({name,value})=>request.cookies.set(name,value));
          response = NextResponse.next({ request });
          values.forEach(({name,value,options})=>response.cookies.set(name,value,options));
        }
      }
    });
    // Refresh verified claims; protected routes retain fresh getUser + membership.
    await client.auth.getClaims();
  }
  response.headers.set('Cache-Control','private, no-store');
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|overback-mark.svg|dashboard\\.webmanifest|dashboard-sw\\.js|courier-icon-(?:192|512)\\.svg).*)'] };
