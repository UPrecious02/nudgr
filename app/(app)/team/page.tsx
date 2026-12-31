import { redirect } from 'next/navigation';
import { getCtx, type Member } from '@/lib/session';
import { PERMS } from '@/lib/constants';
import { InviteForm, MemberAccess } from '@/components/TeamClient';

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

      <section className="stack">
        <h2 style={{ marginBottom: 6 }}>People</h2>
        {people.map((p) => {
          const label = p.name || p.email;
          const allowed = PERMS.filter((x) => p.perms?.[x.id] === true).length;
          return (
            <div key={p.id} className="stack" style={{ padding: '18px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row wrap between" style={{ gap: '6px 16px' }}>
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 16, fontWeight: 500 }}>
                    {label}
                    {p.id === me.id ? ' (you)' : ''}
                  </span>
                  <span className="muted small" style={{ overflowWrap: 'anywhere' }}>
                    {p.email}
                    {p.role !== 'owner' && !p.user_id ? ' · Invited, not joined yet' : ''}
                  </span>
                </div>
                <span className="muted small">{p.role === 'owner' ? 'Owner. Full access' : `${allowed} of ${PERMS.length} allowed`}</span>
              </div>
              {p.role !== 'owner' && (
                <div style={{ marginTop: 10 }}>
                  <MemberAccess id={p.id} name={label} perms={p.perms ?? {}} />
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
