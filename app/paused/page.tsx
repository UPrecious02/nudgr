import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { adminSignOut } from '@/app/admin/actions';

export const metadata: Metadata = { title: 'Account paused · Nudgr' };
export const dynamic = 'force-dynamic';

export default async function Paused() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect('/login');
  const { data: state } = await supabase.rpc('account_state');
  if (state !== 'paused') redirect('/overview');

  return (
    <div className="auth">
      <Link href="/" className="wordmark" style={{ alignSelf: 'flex-start' }} aria-label="Nudgr home">nudgr<i aria-hidden="true" /></Link>
      <main>
        <div className="stack g8">
          <h1>This account is paused</h1>
          <p className="muted">Your leads and settings are safe, but nobody on your team can use Nudgr until the account is resumed. If you think this is a mistake, contact the person who runs Nudgr for you.</p>
        </div>
        <form action={adminSignOut}>
          <button className="btn full">Sign out</button>
        </form>
      </main>
    </div>
  );
}
