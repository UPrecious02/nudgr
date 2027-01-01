import { getCtx } from '@/lib/session';
import { todayISO, dueLabel } from '@/lib/followup';
import { STAGES, STAGE_COLOR, nextStep, type Stage } from '@/lib/constants';
import { PipelineBoard } from '@/components/PipelineBoard';

const PER_COLUMN = 12;

export default async function Pipeline() {
  const { supabase, tz } = await getCtx();
  const today = todayISO(tz);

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
          {total} {total === 1 ? 'lead' : 'leads'} across 7 stages.<span className="only-phone"> Tap a stage to open or close it.</span>
        </p>
      </header>

      <PipelineBoard
        columns={columns.map(({ stage, leads, count }, i) => ({
          stage,
          color: STAGE_COLOR[stage as Stage],
          count,
          next: i < 5 ? STAGES[i + 1] : null,
          leads: leads.map((l) => {
            const d = dueLabel(l.next_contact, today);
            return { id: l.id, name: l.name, meta: `${l.platform}${l.niche ? ` · ${l.niche}` : ''}`, step: nextStep(l), due: d.text, late: d.late };
          }),
        }))}
      />
    </>
  );
}
