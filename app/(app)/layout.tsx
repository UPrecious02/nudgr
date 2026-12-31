import { Suspense } from 'react';
import { getCtx } from '@/lib/session';
import { todayISO } from '@/lib/followup';
import { Nav } from '@/components/Nav';
import { signOut } from './actions';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, member, company, can } = await getCtx();
  const today = todayISO();
  const [{ count: total }, { count: due }] = await Promise.all([
    supabase.from('leads').select('id', { count: 'exact', head: true }),
    supabase.from('leads').select('id', { count: 'exact', head: true }).lte('next_contact', today).not('stage', 'in', '("Client","Closed")'),
  ]);

  return (
    <div className="shell">
      <Suspense>
        <Nav
          company={company.name}
          person={member.name || member.email}
          role={member.role === 'owner' ? 'Owner' : 'Team member'}
          due={due ?? 0}
          total={total ?? 0}
          canTeam={can('team')}
          canAdd={can('add')}
          signOut={signOut}
        />
      </Suspense>
      <main className="main">{children}</main>
    </div>
  );
}
