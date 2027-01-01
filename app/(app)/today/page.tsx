import Link from 'next/link';
import { getCtx } from '@/lib/session';
import { todayISO, dueLabel, shortDate } from '@/lib/followup';
import { STAGES, STAGE_COLOR, nextStep, type Stage } from '@/lib/constants';
import { DoneButton } from '@/components/DoneButton';

type Lead = { id: string; name: string; handle: string | null; platform: string; niche: string | null; stage: Stage; next_contact: string | null; email: string | null };

export default async function Today({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const { stage: raw } = await searchParams;
  const { supabase, can, tz } = await getCtx();
  const today = todayISO(tz);
  const view = raw === 'All' || (STAGES as readonly string[]).includes(raw ?? '') ? (raw as string) : 'Today';

  const { data: light } = await supabase.from('leads').select('stage, next_contact').limit(10000);
  const counts: Record<string, number> = { Today: 0, All: light?.length ?? 0 };
  for (const s of STAGES) counts[s] = 0;
  let late = 0;
  for (const l of light ?? []) {
    counts[l.stage] = (counts[l.stage] ?? 0) + 1;
    const open = l.stage !== 'Client' && l.stage !== 'Closed';
    if (open && l.next_contact && l.next_contact <= today) {
      counts.Today += 1;
      if (l.next_contact < today) late += 1;
    }
  }

  let q = supabase.from('leads').select('id, name, handle, platform, niche, stage, next_contact, email').limit(200);
  if (view === 'Today') q = q.lte('next_contact', today).not('stage', 'in', '("Client","Closed")').order('next_contact', { ascending: true });
  else if (view === 'All') q = q.order('created_at', { ascending: false });
  else q = q.eq('stage', view).order('next_contact', { ascending: true, nullsFirst: false });
  const { data } = await q;
  const leads = (data ?? []) as Lead[];

  const summary =
    view === 'Today'
      ? counts.Today === 0
        ? "You're all caught up"
        : `${counts.Today} to contact on ${shortDate(today)}. ${late} overdue.`
      : `${counts[view]} ${counts[view] === 1 ? 'lead' : 'leads'}${view === 'All' ? ' in total' : ' in this stage'}`;
  const empty =
    view === 'Today'
      ? 'Nobody is due today. New prospects come due a few days after you add them.'
      : view === 'Client'
        ? 'Your next client starts here.'
        : view === 'All'
          ? 'No prospects yet. Add the first one with a profile screenshot and its link.'
          : 'Nothing happening yet.';

  return (
    <>
      <header className="row wrap between g16" style={{ alignItems: 'flex-end' }}>
        <div className="stack g4">
          <h1>{view === 'All' ? 'Leads' : view}</h1>
          <p className="muted">{summary}</p>
        </div>
        {can('add') && (
          <Link href="/add" className="btn primary">
            Add prospect
          </Link>
        )}
      </header>

      <nav className="tabs" aria-label="Stages">
        {['Today', 'All', ...STAGES].map((s) => (
          <Link key={s} href={s === 'Today' ? '/today' : `/today?stage=${encodeURIComponent(s)}`} className="tab" aria-current={s === view ? 'page' : undefined}>
            {s}
            <span className="num">{counts[s]}</span>
          </Link>
        ))}
      </nav>

      {leads.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <div className="leads">
          <div className="lead-head" aria-hidden="true">
            <span>Lead</span>
            <span>Niche</span>
            <span>Stage</span>
            <span>Next step</span>
            <span>Due</span>
            <span>Done</span>
          </div>
          {leads.map((l) => {
            const due = dueLabel(l.next_contact, today);
            const open = l.stage !== 'Client' && l.stage !== 'Closed';
            return (
              <div className="lead" key={l.id}>
                <Link href={`/leads/${l.id}`} className="lead-name">
                  <b>{l.name}</b>
                  <span className="muted small">
                    {l.platform}
                    {l.handle ? ` · ${l.handle}` : ''}
                  </span>
                </Link>
                <span className="lead-niche muted">{l.niche ?? ''}</span>
                <span className="lead-stage">
                  <i className="dot" style={{ background: STAGE_COLOR[l.stage] }} aria-hidden="true" />
                  {l.stage}
                </span>
                <span className="lead-next">{nextStep(l)}</span>
                <span className={`lead-due num ${due.late ? 'warn' : ''}`}>{open ? due.text : ''}</span>
                {open ? <DoneButton id={l.id} name={l.name} /> : <span />}
              </div>
            );
          })}
        </div>
      )}
      {counts[view] > leads.length && <p className="muted small">Showing the first {leads.length} of {counts[view]}.</p>}
    </>
  );
}
