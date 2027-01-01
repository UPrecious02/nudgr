import Link from 'next/link';
import { getCtx, writerNames } from '@/lib/session';
import { todayISO, dueLabel, longDate, hourIn, timeLabel } from '@/lib/followup';
import { Greeting } from '@/components/AppChrome';
import { STAGES, STAGE_COLOR, nextStep, type Stage } from '@/lib/constants';
import { OutboxList, type OutboxItem } from '@/components/Outbox';

export const maxDuration = 30;

export default async function Overview() {
  const { supabase, member, company, can, tz } = await getCtx();
  const today = todayISO(tz);

  const [{ data: light }, { data: queue }, { data: recent }, { data: queued }] = await Promise.all([
    supabase.from('leads').select('stage, next_contact').limit(10000),
    supabase
      .from('leads')
      .select('id, name, stage, next_contact, email')
      .lte('next_contact', today)
      .not('stage', 'in', '("Client","Closed")')
      .order('next_contact', { ascending: true })
      .limit(5),
    supabase.from('events').select('id, title, created_at, lead_id, leads(name)').order('created_at', { ascending: false }).limit(6),
    supabase
      .from('outbox')
      .select('id, status, subject, body, to_email, error, created_by, created_at, lead_id, leads(name)')
      .in('status', ['pending', 'sending', 'failed'])
      .order('created_at', { ascending: true })
      .limit(30),
  ]);

  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
  const approver = can('team');
  const writers = await writerNames(supabase, (queued ?? []).map((o) => o.created_by));
  const waiting: OutboxItem[] = (queued ?? []).map((o) => {
    const w = writers.get(o.created_by);
    const l = one(o.leads) as { name: string } | null;
    return { id: o.id, status: o.status, subject: o.subject, body: o.body, to: o.to_email ?? '', error: o.error, leadId: o.lead_id, leadName: l?.name ?? 'Lead', writer: w ?? 'a team member', mine: o.created_by === member.id, when: timeLabel(o.created_at, today, tz) };
  });

  const by: Record<string, number> = {};
  for (const s of STAGES) by[s] = 0;
  let due = 0;
  for (const l of light ?? []) {
    by[l.stage] = (by[l.stage] ?? 0) + 1;
    if (l.stage !== 'Client' && l.stage !== 'Closed' && l.next_contact && l.next_contact <= today) due += 1;
  }
  const total = light?.length ?? 0;
  const active = by.Replied + by['Demo requested'] + by['Demo sent'] + by['Liked demo'];
  const demos = by['Demo sent'] + by['Liked demo'];
  const max = Math.max(1, ...STAGES.map((s) => by[s]));

  // A teammate is welcomed by name the first time they open Nudgr. The owner set the company up, so they are greeted.
  const firstName = (member.name || member.email.split('@')[0]).trim().split(/\s+/)[0];
  const first = member.role !== 'owner' && member.welcomed_at === null;

  const stats: [string, number, boolean?][] = [
    ['Total leads', total],
    ['Active conversations', active],
    ['Follow-ups due today', due, true],
    ['Demos sent', demos],
    ['Clients won', by.Client],
  ];

  return (
    <>
      <header className="row wrap between g16" style={{ alignItems: 'flex-end' }}>
        <div className="stack g4">
          <Greeting name={firstName} first={first} hour={hourIn(tz)} />
          {first ? (
            <p>You have joined {company.name}. {can('add') ? 'Add your first prospect to get started.' : 'Your leads and follow-ups show up here.'}</p>
          ) : (
            <p>
              It&apos;s {longDate(today)}. {due === 0 ? "You're all caught up." : `Here's where things stand: ${due} ${due === 1 ? 'person is' : 'people are'} waiting on you.`}
            </p>
          )}
        </div>
        {due > 0 && (
          <Link href="/today" className="btn primary">
            Start today&apos;s follow-ups
          </Link>
        )}
      </header>

      {waiting.length > 0 && (
        <section className="stack" aria-label={approver ? 'Waiting for your approval' : 'Your emails'}>
          <div className="row between g12" style={{ paddingBottom: 4, alignItems: 'baseline' }}>
            <h2>{approver ? 'Waiting for your approval' : 'Your emails'}</h2>
            <span className="muted small">{waiting.length} {waiting.length === 1 ? 'email' : 'emails'}</span>
          </div>
          <OutboxList items={waiting} canApprove={approver} showLead />
        </section>
      )}

      <section className="stats" aria-label="Totals">
        {stats.map(([label, n, hot]) => (
          <div className="stat" key={label}>
            <b className="num" style={hot && n > 0 ? { color: 'var(--accent-text)' } : undefined}>{n}</b>
            <span className="muted small">{label}</span>
          </div>
        ))}
      </section>

      <div className="split">
        <section className="stack" style={{ flex: '3 1 380px', minWidth: 0 }}>
          <div className="row between g12" style={{ paddingBottom: 10, alignItems: 'baseline' }}>
            <h2>Time to follow up</h2>
            {due > 0 && (
              <Link href="/today" className="muted small">
                See all {due}
              </Link>
            )}
          </div>
          {(queue ?? []).length === 0 && <p className="empty">Nobody is due. Your next client starts with the next prospect you add.</p>}
          {(queue ?? []).map((l) => {
            const d = dueLabel(l.next_contact, today);
            return (
              <Link className="queue" href={`/leads/${l.id}`} key={l.id}>
                <i className="dot" style={{ background: STAGE_COLOR[l.stage as Stage] }} aria-hidden="true" />
                <span className="stack grow" style={{ gap: 2 }}>
                  <b className="head" style={{ fontSize: 14, fontWeight: 600 }}>{l.name}</b>
                  <span className="muted small">{nextStep(l)}</span>
                </span>
                <span className={`small ${d.late ? 'warn' : 'muted'}`}>{d.text}</span>
              </Link>
            );
          })}
        </section>

        <div className="stack g32" style={{ flex: '2 1 300px', minWidth: 0 }}>
          <section className="stack g12 pipe">
            <div className="row between" style={{ alignItems: 'baseline' }}>
              <h2>Pipeline</h2>
              <Link href="/pipeline" className="muted small">
                Open board
              </Link>
            </div>
            {STAGES.map((s, i) => (
              <div key={s} className="small pipe-row" style={{ display: 'grid', gridTemplateColumns: '118px minmax(0,1fr) 40px', alignItems: 'center', gap: 12 }}>
                <span className="muted">{s}</span>
                <span className="bar" aria-hidden="true">
                  <i style={{ width: by[s] ? `${Math.max(3, Math.round((by[s] / max) * 100))}%` : 0, background: STAGE_COLOR[s], animationDelay: `${i * 50}ms` }} />
                </span>
                <span className="num" style={{ textAlign: 'right' }}>{by[s]}</span>
              </div>
            ))}
          </section>

          <section className="stack">
            <h2 style={{ marginBottom: 10 }}>Recent activity</h2>
            {(recent ?? []).length === 0 && <p className="muted small">Nothing happening yet.</p>}
            {(recent ?? []).map((e) => {
              const lead = (Array.isArray(e.leads) ? e.leads[0] : e.leads) as { name: string } | null;
              return (
                <div key={e.id} className="small" style={{ display: 'grid', gridTemplateColumns: '62px minmax(0,1fr)', gap: 12, padding: '11px 0', borderTop: '1px solid var(--line-soft)' }}>
                  <span className="muted">{timeLabel(e.created_at, today, tz)}</span>
                  <Link href={`/leads/${e.lead_id}`} style={{ textDecoration: 'none' }}>
                    {e.title}
                    {lead?.name ? `: ${lead.name}` : ''}
                  </Link>
                </div>
              );
            })}
          </section>
        </div>
      </div>
    </>
  );
}
