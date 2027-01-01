import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { AWAY_HOURS, REMEMBER_COOKIE, SEEN_COOKIE } from '@/lib/remember';

const isOpen = (path: string) => path === '/' || path.startsWith('/login') || path.startsWith('/auth');

// Keeps the login session fresh and sends signed-out visitors to /login.
export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const hasSession = request.cookies.getAll().some((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));

  // No login cookie: nothing to check, so answer straight away without calling Supabase.
  if (!hasSession) {
    if (isOpen(path)) return NextResponse.next({ request });
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims?.sub;

  if (!signedIn && !isOpen(path)) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  if (signedIn) {
    // Without "Remember me", coming back after a long gap signs you out. A browser with no record yet (signed in before this existed) starts its clock now.
    const remembered = request.cookies.get(REMEMBER_COOKIE)?.value === '1';
    const seen = Number(request.cookies.get(SEEN_COOKIE)?.value) || 0;
    const now = Date.now();
    if (!remembered && seen && now - seen > AWAY_HOURS * 3_600_000) {
      await supabase.auth.signOut({ scope: 'local' });
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.search = '?away=1';
      const out = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => out.cookies.set(c)); // carries the cleared login cookies
      out.cookies.delete(SEEN_COOKIE);
      return out;
    }
    response.cookies.set(SEEN_COOKIE, String(now), { httpOnly: true, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:', path: '/', maxAge: 60 * 86_400 });
  }
  if (signedIn && (path === '/' || path.startsWith('/login'))) {
    const url = request.nextUrl.clone();
    url.pathname = '/overview';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|webp|SVG|PNG|JPG|JPEG|WEBP)$).*)'] };
