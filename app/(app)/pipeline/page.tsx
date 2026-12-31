import Link from 'next/link';
import { getCtx } from '@/lib/session';
import { todayISO, dueLabel } from '@/lib/followup';
import { STAGES, STAGE_COLOR, nextStep, type Stage } from '@/lib/constants';
import { MoveButton } from '@/components/DoneButton';

const PER_COLUMN = 12;

export default async function Pipeline() {
  const { supabase } = await getCtx();
  const today = todayISO();

  const columns = await Promise.all(
    STAGES.map(async (stage) => {
      const { data, count } = await supabase
        .from('leads')
        .select('id, name, niche, platform, stage, next_contact, email', { count: 'exact' })
        .eq('stage', stage)
        .order('next_contact', { ascending: true, nullsFirst: false })
        .limit(PER_COLUMN);
      return { stage, leads: data ?? [], count: count ?? 0 };
    }),
  );
  const total = columns.reduce((n, c) => n + c.count, 0);

  return (
    <>
      <header className="stack g4">
        <h1>Pipeline</h1>
        <p className="muted">
          {total} {total === 1 ? 'lead' : 'leads'} across 7 stages. Press the arrow on a card to move it forward.
        </p>
      </header>

      <div className="board">
        {columns.map(({ stage, leads, count }, i) => (
          <section className="col" key={stage} aria-label={stage}>
            <div className="col-head" style={{ borderColor: STAGE_COLOR[stage as Stage] }}>
              <h2 style={{ fontSize: 14 }}>{stage}</h2>
              <span className="muted small num" style={{ marginLeft: 'auto' }}>{count}</span>
            </div>
            {leads.map((l) => {
              const d = dueLabel(l.next_contact, today);
              return (
                <div className="kcard" key={l.id}>
                  <Link href={`/leads/${l.id}`}>{l.name}</Link>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {l.platform}
                    {l.niche ? ` · ${l.niche}` : ''}
                  </span>
                  <span className="small">{nextStep(l)}</span>
                  <div className="row between g8" style={{ marginTop: 2, minHeight: 32 }}>
                    <span className={d.late ? 'warn' : 'muted'} style={{ fontSize: 12 }}>{i < 5 ? d.text : ''}</span>
                    {i < 5 && <MoveButton id={l.id} name={l.name} to={STAGES[i + 1]} />}
                  </div>
                </div>
              );
            })}
            {count > leads.length && (
              <Link href={`/today?stage=${encodeURIComponent(stage)}`} className="muted small" style={{ padding: '10px 2px' }}>
                {count - leads.length} more in the list
              </Link>
            )}
            {count === 0 && <p className="empty small" style={{ padding: '16px 12px' }}>{stage === 'Client' ? 'Your next client starts here.' : 'Nothing happening yet.'}</p>}
          </section>
        ))}
      </div>
    </>
  );
}
