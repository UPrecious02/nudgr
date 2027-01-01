import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdminAccounts, type Account } from '@/components/AdminClient';
import { adminSignOut } from './actions';

export const metadata: Metadata = { title: 'Admin · Nudgr', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Row = { id: string; name: string; created_at: string; paused_at: string | null; owner_email: string | null; people: number; logins: number; leads: number; emails: number; bytes: number; last_active: string | null };

const day = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

function lastActive(iso: string | null): { text: string; stale: boolean } {
  if (!iso) return { text: 'Never signed in', stale: true };
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return { text: 'Today', stale: false };
  if (days === 1) return { text: 'Yesterday', stale: false };
  if (days < 14) return { text: `${days} days ago`, stale: false };
  return { text: `${Math.floor(days / 7)} weeks ago`, stale: days >= 21 };
}

export default async function Admin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect('/login');
  // The database decides who the admin is. Everyone else goes back to their own workspace.
  const { data: ok } = await supabase.rpc('is_admin');
  if (ok !== true) redirect('/overview');

  const { data: rows, error } = await supabase.rpc('admin_accounts');
  const accounts: Account[] = ((rows ?? []) as Row[]).map((r) => {
    const seen = lastActive(r.last_active);
    return {
      id: r.id,
      name: r.name,
      owner: r.owner_email ?? 'No owner',
      joined: day(r.created_at),
      people: Number(r.people),
      logins: Number(r.logins),
      leads: Number(r.leads),
      emails: Number(r.emails),
      mb: Math.round(Number(r.bytes) / 1_048_576),
      last: seen.text,
      stale: seen.stale,
      paused: !!r.paused_at,
    };
  });

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="row g12" style={{ minHeight: 44 }}>
          <Link href="/" className="wordmark" aria-label="Nudgr home">nudgr<i aria-hidden="true" /></Link>
          <span className="adm-tag">Admin</span>
        </div>
        <form action={adminSignOut}>
          <button className="btn quiet" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>Sign out</button>
        </form>
      </header>
      <main className="adm-main">
        <div className="stack" style={{ gap: 6 }}>
          <h1>Accounts</h1>
          <p className="muted">Every company on Nudgr. Only this login can open the page.</p>
        </div>
        {error ? <p className="notice">The accounts could not be loaded: {error.message}</p> : <AdminAccounts accounts={accounts} />}
      </main>
    </div>
  );
}
