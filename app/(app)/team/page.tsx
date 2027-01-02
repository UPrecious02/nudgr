import { redirect } from 'next/navigation';
import { getCtx, type Member } from '@/lib/session';
import { PERMS } from '@/lib/constants';
import { InviteForm, PeopleList } from '@/components/TeamClient';

export const maxDuration = 30;

export default async function Team() {
  const { supabase, member: me, company, can } = await getCtx();
  if (!can('team')) redirect('/today');
  const { data } = await supabase.from('members').select('*').order('created_at', { ascending: true });
  const people = (data ?? []) as Member[];

  return (
    <div className="narrow stack g32">
      <header className="stack g4">
        <h1>Team</h1>
        <p className="muted">Invite people to {company.name} and choose what each one can do.</p>
      </header>

      <InviteForm />

      <section className="stack g8">
        <div className="stack g4">
          <h2>People</h2>
          {people.some((p) => p.role !== 'owner') && <span className="muted small">Tap a person to open or close what they can do.</span>}
        </div>
        <PeopleList
          people={people.map((p) => ({
            id: p.id,
            label: p.name || p.email,
            email: p.email,
            owner: p.role === 'owner',
            me: p.id === me.id,
            joined: !!p.user_id,
            invite: p.user_id ? null : (p.invite_state ?? null),
            allowed: PERMS.filter((x) => p.perms?.[x.id] === true).length,
            perms: p.perms ?? {},
          }))}
        />
      </section>
    </div>
  );
}
