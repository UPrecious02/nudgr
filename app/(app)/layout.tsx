import { Suspense } from 'react';
import Link from 'next/link';
import { getCtx, writerNames } from '@/lib/session';
import { todayISO, addDays, daysBetween } from '@/lib/followup';
import { holidayGreeting, readMoving } from '@/lib/holidays';
import { nextStep } from '@/lib/constants';
import { Nav } from '@/components/Nav';
import { Bell, HolidayBar, type Note } from '@/components/AppChrome';
import { signOut } from './actions';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, member, company, settings, can, tz } = await getCtx();
  const today = todayISO(tz);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const open = '("Client","Closed")';
  const [{ count: total }, { count: due }, { data: mails }, { data: events }, { data: late }] = await Promise.all([
    supabase.from('leads').select('id', { count: 'exact', head: true }),
    supabase.from('leads').select('id', { count: 'exact', head: true }).lte('next_contact', today).not('stage', 'in', open),
    supabase.from('outbox').select('id, status, created_by, created_at, sent_at, lead_id, leads(name)').in('status', ['pending', 'failed', 'sent', 'rejected']).gte('created_at', weekAgo).order('created_at', { ascending: false }).limit(12),
    supabase.from('events').select('id, kind, created_at, lead_id, member_id, leads(name)').in('kind', ['reply', 'added']).neq('member_id', member.id).gte('created_at', weekAgo).order('created_at', { ascending: false }).limit(8),
    supabase.from('leads').select('id, name, stage, email, next_contact').lt('next_contact', today).not('stage', 'in', open).order('next_contact', { ascending: true }).limit(5),
  ]);

  // The bell: what needs this person, newest first. Nothing is stored; it is read from what is already there.
  const approver = can('team');
  const leadName = (v: unknown) => ((Array.isArray(v) ? v[0] : v) as { name?: string } | null)?.name ?? 'a lead';
  const names = await writerNames(supabase, [...(mails ?? []).map((m) => m.created_by), ...(events ?? []).map((e) => e.member_id)]);
  const who = (id: string | null) => names.get(id) ?? 'A teammate';
  const notes: Note[] = [];
  for (const m of mails ?? []) {
    const lead = leadName(m.leads);
    const mine = m.created_by === member.id;
    if (m.status === 'pending' && approver && !mine) notes.push({ id: `m${m.id}`, title: `Follow-up for ${lead}`, detail: `${who(m.created_by)} wrote it. It waits for your approval.`, at: m.created_at, href: '/overview' });
    else if (m.status === 'failed' && (approver || mine)) notes.push({ id: `m${m.id}`, title: `Email to ${lead} did not send`, detail: 'Open the lead to try again.', at: m.created_at, href: `/leads/${m.lead_id}` });
    else if (m.status === 'sent' && mine && !approver) notes.push({ id: `m${m.id}`, title: `Your email to ${lead} was sent`, detail: 'It was approved and went out.', at: m.sent_at ?? m.created_at, href: `/leads/${m.lead_id}` });
    else if (m.status === 'rejected' && mine) notes.push({ id: `m${m.id}`, title: `Your email to ${lead} was not approved`, detail: 'Open the lead to write another.', at: m.created_at, href: `/leads/${m.lead_id}` });
  }
  let added = 0;
  for (const e of events ?? []) {
    const lead = leadName(e.leads);
    if (e.kind === 'reply') notes.push({ id: `e${e.id}`, title: `${lead} replied`, detail: `${who(e.member_id)} logged the reply.`, at: e.created_at, href: `/leads/${e.lead_id}` });
    else if (added++ < 3) notes.push({ id: `e${e.id}`, title: `${who(e.member_id)} added ${lead}`, detail: 'New prospect.', at: e.created_at, href: `/leads/${e.lead_id}` });
  }
  for (const l of late ?? []) {
    const days = daysBetween(l.next_contact, today);
    notes.push({ id: `l${l.id}`, title: `${l.name} is ${days} ${days === 1 ? 'day' : 'days'} late`, detail: `${nextStep(l)}.`, at: `${addDays(l.next_contact, 1)}T00:00:00.000Z`, href: `/leads/${l.id}` });
  }
  notes.sort((a, b) => (a.at < b.at ? 1 : -1));

  const firstName = (member.name || member.email.split('@')[0]).trim().split(/\s+/)[0];
  const greeting = holidayGreeting(today, readMoving(settings.moving));
  const holiday = greeting ? `${greeting}, ${firstName}.` : null;

  return (
    <div className="shell">
      {/* phones have no sidebar: the logo and the bell sit in a slim bar at the top */}
      {holiday && <HolidayBar text={holiday} day={today} where="phone" />}
      <header className="topbar">
        <Link href="/overview" className="wordmark" aria-label="Nudgr, go to Overview">nudgr<i aria-hidden="true" /></Link>
        <Bell notes={notes.slice(0, 12)} />
      </header>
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
      <main className="main">
        {/* wide screens: the bell sits at the far top right, opposite the logo; a holiday greeting shares the row */}
        <div className="mainbar">
          {holiday && <HolidayBar text={holiday} day={today} where="desk" />}
          <Bell notes={notes.slice(0, 12)} id="notes-side" />
        </div>
        {children}
      </main>
    </div>
  );
}
