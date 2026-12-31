import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { todayISO, dueLabel, shortDate, timeLabel } from '@/lib/followup';
import { nextStep } from '@/lib/constants';
import { DoneToday, LogForm, SaveForm, StageBar } from '@/components/LeadForms';

function fill(text: string, lead: { name: string; platform: string }) {
  const first = lead.name.trim().split(/\s+/)[0] || 'there';
  return text.replaceAll('{{first_name}}', first).replaceAll('{{business_name}}', lead.name).replaceAll('{{platform}}', lead.platform === 'Other' ? 'social media' : lead.platform);
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, member, can } = await getCtx();
  const today = todayISO();

  const { data: lead } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (!lead) notFound();
  if (!can('page') && lead.added_by !== member.id) redirect('/today');

  const wantTemplate = lead.stage === 'Cold' ? 'Also sent you a DM' : 'Demo check-in';
  const [{ data: events }, { data: templates }, shot] = await Promise.all([
    supabase.from('events').select('id, kind, title, detail, created_at').eq('lead_id', id).order('created_at', { ascending: false }).limit(100),
    supabase.from('templates').select('name, subject, body'),
    lead.screenshot_path ? supabase.storage.from('screenshots').createSignedUrl(lead.screenshot_path, 3600) : Promise.resolve({ data: null }),
  ]);
  const template = templates?.find((t) => t.name === wantTemplate) ?? templates?.[0];
  const mailto =
    lead.email && template
      ? `mailto:${lead.email}?subject=${encodeURIComponent(fill(template.subject, lead))}&body=${encodeURIComponent(`${fill(template.body, lead)}\n\n${member.name ?? ''}`)}`
      : null;

  const open = lead.stage !== 'Client' && lead.stage !== 'Closed';
  const due = dueLabel(lead.next_contact, today);
  const insights = lead.insights as { does?: string; problems?: string; angle?: string } | null;
  const meta = [lead.platform, lead.handle, lead.niche, lead.followers ? `${lead.followers} followers` : null].filter(Boolean).join(' · ');

  return (
    <>
      <header className="stack g16">
        <Link href="/today" className="muted small" style={{ textDecoration: 'none', alignSelf: 'flex-start' }}>
          Back to Today
        </Link>
        <div className="stack g4">
          <h1 style={{ fontSize: 32 }}>{lead.name}</h1>
          <p className="muted">
            {meta} ·{' '}
            <a href={lead.profile_url} target="_blank" rel="noreferrer" className="muted">
              Open profile
            </a>
          </p>
        </div>
        <StageBar id={lead.id} stage={lead.stage} />
      </header>

      <div className="split">
        <div className="stack g32" style={{ flex: '2 1 420px', minWidth: 0 }}>
          {insights && (insights.does || insights.problems || insights.angle) && (
            <section className="stack g12">
              <h2>Business insights</h2>
              {insights.does && <div className="stack g4"><span className="label">What they do</span><p>{insights.does}</p></div>}
              {insights.problems && <div className="stack g4"><span className="label">Likely problems</span><p>{insights.problems}</p></div>}
              {insights.angle && <div className="stack g4"><span className="label" style={{ color: 'var(--accent-text)' }}>Angle for the pitch</span><p>{insights.angle}</p></div>}
            </section>
          )}

          <section className="stack">
            <h2 style={{ marginBottom: 12 }}>Timeline</h2>
            <LogForm id={lead.id} />
            <div style={{ height: 12 }} />
            {(events ?? []).map((e) => (
              <div className="line-row" key={e.id}>
                <span className="muted small">{timeLabel(e.created_at, today)}</span>
                <div className="stack" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>{e.title}</span>
                  {e.detail && <span className="muted small" style={{ whiteSpace: 'pre-wrap' }}>{e.detail}</span>}
                </div>
              </div>
            ))}
          </section>
        </div>

        <aside className="stack g24" style={{ flex: '1 1 300px', minWidth: 0 }}>
          <section className="card stack g12" aria-label="Next contact">
            <div className="stack g4">
              <span className="label">Next contact</span>
              <span className={`head ${due.late ? 'warn' : ''}`} style={{ fontSize: 20, fontWeight: 700 }}>
                {open ? (lead.next_contact ? `${shortDate(lead.next_contact)}${due.late ? `, ${due.text}` : ''}` : 'No date set') : lead.stage}
              </span>
              <span className="muted small">{nextStep(lead)}</span>
            </div>
            {open && mailto && (
              <a className="btn primary full" href={mailto}>
                Write the follow-up email
              </a>
            )}
            {open && !lead.email && <span className="muted small">Add their email below to write a follow-up.</span>}
            {open && <DoneToday id={lead.id} />}
            {open && (
              <SaveForm id={lead.id} label="Change the date">
                <label className="stack g4">
                  <span className="label">Move the date</span>
                  <input className="field" type="date" name="next_contact" defaultValue={lead.next_contact ?? ''} />
                </label>
              </SaveForm>
            )}
          </section>

          {can('demo') && (
            <section className="stack g12">
              <h2>Demo</h2>
              <SaveForm id={lead.id}>
                <label className="stack g4"><span className="label">Demo link</span><input className="field" name="demo_url" inputMode="url" defaultValue={lead.demo_url ?? ''} /></label>
                <div className="two">
                  <label className="stack g4"><span className="label">Status</span><input className="field" name="demo_status" placeholder="Building, sent…" defaultValue={lead.demo_status ?? ''} /></label>
                  <label className="stack g4"><span className="label">Hours spent</span><input className="field num" name="demo_hours" type="number" min="0" step="0.5" defaultValue={lead.demo_hours ?? ''} /></label>
                </div>
              </SaveForm>
            </section>
          )}

          <section className="stack g12" style={{ paddingTop: 24, borderTop: '1px solid var(--line)' }}>
            <h2>Profile</h2>
            {shot.data?.signedUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shot.data.signedUrl} alt={`Screenshot of ${lead.name}'s profile, taken ${shortDate(lead.created_at)}`} style={{ width: 120, borderRadius: 12, border: '1px solid var(--field)' }} />
            )}
            {lead.bio && <p className="muted small">Bio on {shortDate(lead.created_at)}: {lead.bio}</p>}
            <SaveForm id={lead.id}>
              <label className="stack g4"><span className="label">Email</span><input className="field" type="email" name="email" defaultValue={lead.email ?? ''} /></label>
              <label className="stack g4"><span className="label">Phone or WhatsApp</span><input className="field" name="phone" inputMode="tel" defaultValue={lead.phone ?? ''} /></label>
              <label className="stack g4"><span className="label">Website</span><input className="field" name="website" inputMode="url" defaultValue={lead.website ?? ''} /></label>
              <label className="stack g4"><span className="label">Niche</span><input className="field" name="niche" defaultValue={lead.niche ?? ''} /></label>
            </SaveForm>
          </section>

          <section className="stack g12" style={{ paddingTop: 24, borderTop: '1px solid var(--line)' }}>
            <h2>Notes</h2>
            <SaveForm id={lead.id} label="Save notes">
              <textarea className="field" name="notes" rows={4} aria-label="Notes" defaultValue={lead.notes ?? ''} />
            </SaveForm>
          </section>
        </aside>
      </div>
    </>
  );
}
