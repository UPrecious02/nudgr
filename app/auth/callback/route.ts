import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// The confirmation link in the sign-up email lands here.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL('/overview', url.origin));
  }
  // Opened on another device or browser: the email is confirmed, they just need to sign in.
  return NextResponse.redirect(new URL('/login?confirmed=1', url.origin));
}
