'use server';

import { cookies } from 'next/headers';
import { REMEMBER_COOKIE, REMEMBER_DAYS, SEEN_COOKIE } from '@/lib/remember';

/** Called right after a sign-in: records whether "Remember me" was ticked. */
export async function setRemember(remember: boolean): Promise<void> {
  const jar = await cookies();
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
  if (remember) jar.set(REMEMBER_COOKIE, '1', { ...base, maxAge: REMEMBER_DAYS * 86_400 });
  else jar.delete(REMEMBER_COOKIE);
  jar.set(SEEN_COOKIE, String(Date.now()), { ...base, maxAge: 60 * 86_400 });
}
