import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getCtx } from '@/lib/session';
import { todayISO, dueLabel, shortDate, timeLabel } from '@/lib/followup';
import { nextStep } from '@/lib/constants';
import { DoneToday, LogForm, SaveForm, StageBar } from '@/components/LeadForms';
import { Fold, MailTracker, ProblemForm, ResearchButton, StepMessage, type MailTrack } from '@/components/LeadExtras';
import { SOURCES } from '@/lib/constants';
import { DmWriter } from '@/components/DmWriter';
import { EmailComposer, OutboxList, type OutboxItem } from '@/components/Outbox';
import { readMail } from '@/lib/mail';
import { fill, withSignature } from '@/lib/template';
import { writerNames } from '@/lib/session';

// Web research and the writing that follows it can take most of a minute.
export const maxDuration = 60;

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, member, settings, can, tz } = await getCtx();
  const today = todayISO(tz);

  const { data: lead } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
  if (!lead) notFound();
  if (!can('page') && lead.added_by !== member.id) redirect('/today');

  const wantTemplate = lead.stage === 'Cold' ? 'Also sent you a DM' : 'Demo check-in';
  const [{ data: events }, { data: templates }, { data: queued }, shot, { data: lastSent }] = await Promise.all([
    supabase.from('events').select('id, kind, title, detail, created_at').eq('lead_id', id).order('created_at', { ascending: false }).limit(100),
    supabase.from('templates').select('id, name, subject, body').order('created_at', { ascending: true }),
    supabase
      .from('outbox')
      .select('id, status, subject, body, to_email, error, created_by, created_at')
      .eq('lead_id', id)
      .in('status', ['pending', 'sending', 'failed'])
      .order('created_at', { ascending: true }),
    lead.screenshot_path ? supabase.storage.from('screenshots').createSignedUrl(lead.screenshot_path, 3600) : Promise.resolve({ data: null }),
    supabase.from('outbox').select('*').eq('lead_id', id).eq('status', 'sent').order('sent_at', { ascending: false }).limit(1),
  ]);

  const mail = readMail(settings.mail);
  const drafts = (templates ?? []).map((t) => ({ id: t.id, name: t.name, subject: fill(t.subject, lead), body: withSignature(fill(t.body, lead), mail?.signature ?? member.name ?? '') }));
  const suggested = Math.max(0, drafts.findIndex((d) => d.name === wantTemplate));
  const first = drafts[suggested];
  const mailto = lead.email && first ? `mailto:${lead.email}?subject=${encodeURIComponent(first.subject)}&body=${encodeURIComponent(first.body)}` : null;
  const writers = await writerNames(supabase, (queued ?? []).map((o) => o.created_by));
  const waiting: OutboxItem[] = (queued ?? []).map((o) => {
    const w = writers.get(o.created_by);
    return { id: o.id, status: o.status, subject: o.subject, body: o.body, to: o.to_email ?? lead.email ?? '', error: o.error, leadId: id, leadName: lead.name, writer: w ?? 'a team member', mine: o.created_by === member.id, when: timeLabel(o.created_at, today, tz) };
  });
  const direct = can('team') || !settings.require_approval;

  const open = lead.stage !== 'Client' && lead.stage !== 'Closed';
  const due = dueLabel(lead.next_contact, today);
  const insights = lead.insights as { does?: string; problems?: string; angle?: string; offer?: string; online?: string; sources?: string[]; researched_at?: string } | null;
  const hasInsights = !!(insights && (insights.does || insights.problems || insights.angle));
  const hasFirstDm = !!lead.dm_text || (events ?? []).some((e) => e.kind === 'dm' && !!e.detail && String(e.detail).includes('\n'));
  const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  // Problems the team noted live in their own section, not on the timeline.
  const problems = (events ?? []).filter((e) => e.kind === 'problem');
  const timeline = (events ?? []).filter((e) => e.kind !== 'problem');
  const site = (lead.website ?? '').trim();

  // The last email that went out, and how far it got. "Delivered" and "Clicked" need a sending service
  // that reports them (step7.sql adds the columns); until one is connected the tracker shows Sent and Replied.
  const sentRow = (lastSent ?? [])[0] as { sent_at?: string | null; created_at: string; delivered_at?: string | null; clicked_at?: string | null; bounced_at?: string | null; bounce_reason?: string | null } | undefined;
  let track: MailTrack | null = null;
  if (sentRow) {
    const at = sentRow.sent_at ?? sentRow.created_at;
    const replied = (events ?? []).some((e) => e.kind === 'reply' && e.created_at > at);
    const reported = !!process.env.MAIL_TRACKING || !!sentRow.delivered_at || !!sentRow.clicked_at || !!sentRow.bounced_at;
    const steps = reported
      ? [{ name: 'Sent', done: true }, { name: 'Delivered', done: !!sentRow.delivered_at || !!sentRow.clicked_at || replied }, { name: 'Clicked', done: !!sentRow.clicked_at }, { name: 'Replied', done: replied }]
      : [{ name: 'Sent', done: true }, { name: 'Replied', done: replied }];
    const state = sentRow.bounced_at ? 'Bounced' : replied ? 'Replied' : sentRow.clicked_at ? 'Link clicked' : sentRow.delivered_at ? 'Delivered' : 'Sent';
    track = { date: shortDate(at.slice(0, 10)), steps, state, bounced: sentRow.bounced_at ? `${sentRow.bounce_reason || 'Their server refused it'}. Try another address, or reach them by DM.` : null };
  }
  const lastMailEvent = timeline.find((e) => e.kind === 'email')?.id;
  const stepMail = { ok: !!lead.email && !!mail && can('mail'), to: lead.email ?? '', from: mail?.user ?? '', direct, why: !can('mail') ? 'You are not allowed to send emails.' : !mail ? 'The mailbox is not connected yet. Connect it in Settings.' : 'Add their email in Profile first.' };
  const meta = [lead.platform, lead.handle, lead.niche, lead.followers ? `${lead.followers} followers` : null].filter(Boolean).join(' · ');

  return (
    <>
      <header className="stack g16 lead-top">
        {/* wide screens: a text link above the name. Phones: an arrow on the same row as the name. */}
        <Link href="/today" className="muted small back" aria-label="Back to Today" style={{ textDecoration: 'none', alignSelf: 'flex-start' }}>
          <svg className="only-phone" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
          <span className="only-desk">Back to Today</span>
        </Link>
        <div className="stack g4 lead-name">
          <h1 className="big">{lead.name}</h1>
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
        <div className="stack accs" style={{ flex: '2 1 420px', minWidth: 0 }}>
          <Fold title="Business insights" start="open" note={<ResearchButton id={lead.id} has={hasInsights} web={!!settings.web_search} />}>
            {insights?.researched_at && <span className="muted tiny">Researched on the web, {shortDate(insights.researched_at.slice(0, 10))}</span>}
            <div className="site-row">
              <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                <span className="muted tiny">Their website</span>
                {site ? <a className="small" href={/^https?:/i.test(site) ? site : `https://${site}`} target="_blank" rel="noreferrer" style={{ overflowWrap: 'anywhere' }}>{site.replace(/^https?:\/\//i, '')}</a> : <span className="small muted">None on file. Add it in Profile.</span>}
              </div>
              {site && !!settings.web_search && <ResearchButton id={lead.id} has={hasInsights} web label="Look up their website" />}
            </div>
            {insights?.does && <div className="stack g4"><span className="label">What they do</span><p>{insights.does}</p></div>}
            {insights?.offer && <div className="stack g4"><span className="label">What they sell</span><p>{insights.offer}</p></div>}
            {insights?.online && <div className="stack g4"><span className="label">Online today</span><p>{insights.online}</p></div>}
            {insights?.problems && <div className="stack g4"><span className="label">Likely problems</span><p>{insights.problems}</p></div>}
            {insights?.angle && <div className="stack g4"><span className="label" style={{ color: 'var(--accent-text)' }}>Angle for the pitch</span><p>{insights.angle}</p></div>}
            {!!insights?.sources?.length && (
              <span className="muted tiny" style={{ overflowWrap: 'anywhere' }}>
                From: {insights.sources.map((u, i) => (<span key={u}>{i > 0 && ', '}<a className="muted" href={u} target="_blank" rel="noreferrer">{host(u)}</a></span>))}
              </span>
            )}
            {!hasInsights && <p>{settings.web_search ? 'Not researched yet. Nudgr can search the web and read their site, then write what they sell, what is weak online and the angle for your pitch.' : 'None yet. They are written from the bio, niche and your timeline notes.'}</p>}
            {!hasInsights && !!settings.web_search && <span className="muted tiny">Uses your credit. Takes about a minute.</span>}
          </Fold>

          <Fold title="Problems noted" start="desk" note={<span className="muted small">{problems.length} noted</span>}>
            {problems.map((e) => (
              <div className="problem" key={e.id}>
                <i aria-hidden="true" />
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <p>{e.detail}</p>
                  <span className="muted tiny">{timeLabel(e.created_at, today, tz)}</span>
                </div>
              </div>
            ))}
            {problems.length === 0 && <p>Nothing noted yet. Add what you spot on their profile or site.</p>}
            <ProblemForm id={lead.id} />
          </Fold>

          {open && can('add') && (
            <Fold title="Message for this step" start="desk" note={<span className="muted small">{lead.stage}</span>}>
              <StepMessage leadId={lead.id} stage={lead.stage} hasFirst={hasFirstDm} hasDemo={!!lead.demo_url} mail={stepMail} />
            </Fold>
          )}

          <Fold title="Timeline" start="desk">
            <LogForm id={lead.id} />
            <div>
              {timeline.map((e) => (
                <div className="line-row" key={e.id}>
                  <span className="muted small">{timeLabel(e.created_at, today, tz)}</span>
                  <div className="stack" style={{ gap: 2 }}>
                    <span style={{ fontWeight: 500 }}>{e.title}</span>
                    {e.detail && <span className="muted small" style={{ whiteSpace: 'pre-wrap' }}>{e.detail}</span>}
                    {track && e.id === lastMailEvent && <span className={`tiny ${track.bounced ? 'warn' : 'muted'}`}>{track.bounced ? 'Bounced: their server refused it' : `${track.state}${track.state === 'Sent' ? ', no reply yet' : ''}`}</span>}
                  </div>
                </div>
              ))}
            </div>
          </Fold>
        </div>

        <aside className="stack lead-side" style={{ flex: '1 1 300px', minWidth: 0 }}>
          <section className="card stack g12" aria-label="Next contact">
            <div className="stack g4">
              <span className="label">Next contact</span>
              <span className={`head ${due.late ? 'warn' : ''}`} style={{ fontSize: 20, fontWeight: 600 }}>
                {open && lead.dm_pending ? 'DM not sent yet' : open ? (lead.next_contact ? `${shortDate(lead.next_contact)}${due.late ? `, ${due.text}` : ''}` : 'No date set') : lead.stage}
              </span>
              <span className="muted small">{lead.dm_pending ? 'The follow-up clock starts when you send it.' : nextStep(lead)}</span>
            </div>
            {track && <MailTracker track={track} />}
            {lead.stage === 'Cold' && can('add') && (lead.dm_pending || !lead.dm_text) && (
              <DmWriter
                leadId={lead.id}
                who={lead.name}
                link={lead.profile_url}
                pending={!!lead.dm_pending}
                profile={{ name: lead.name, handle: lead.handle ?? '', bio: lead.bio ?? '', followers: lead.followers ?? '', website: lead.website ?? '', niche: lead.niche ?? '', platform: lead.platform === 'Other' ? '' : (lead.platform ?? '') }}
              />
            )}
            {waiting.length > 0 && <OutboxList items={waiting} canApprove={can('team')} />}
            {open && waiting.length === 0 && lead.email && mail && can('mail') && drafts.length > 0 && (
              <EmailComposer leadId={lead.id} to={lead.email} from={mail.user} drafts={drafts} direct={direct} suggested={suggested} />
            )}
            {open && waiting.length === 0 && lead.email && !mail && mailto && (
              <>
                <a className="btn primary full" href={mailto}>Write the follow-up email</a>
                <span className="muted small">Opens your mail app. {can('team') ? 'Connect your mailbox in Settings to send from here.' : 'Sending from here starts once the owner connects the mailbox.'}</span>
              </>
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

          <div className="stack accs">
          {can('demo') && (
            <Fold title="Demo" start="desk">
              <SaveForm id={lead.id}>
                <label className="stack g4"><span className="label">Demo link</span><input className="field" name="demo_url" inputMode="url" defaultValue={lead.demo_url ?? ''} /></label>
                <div className="two">
                  <label className="stack g4"><span className="label">Status</span><input className="field" name="demo_status" placeholder="Building, sent…" defaultValue={lead.demo_status ?? ''} /></label>
                  <label className="stack g4"><span className="label">Hours spent</span><input className="field num" name="demo_hours" type="number" min="0" step="0.5" defaultValue={lead.demo_hours ?? ''} /></label>
                </div>
              </SaveForm>
            </Fold>
          )}

          <Fold title="Profile" start="desk">
            {shot.data?.signedUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shot.data.signedUrl} alt={`Screenshot of ${lead.name}'s profile, taken ${shortDate(lead.created_at)}`} style={{ width: 120, borderRadius: 12, border: '1px solid var(--field)' }} />
            )}
            {lead.bio && <p className="muted small">Bio on {shortDate(lead.created_at)}: {lead.bio}</p>}
            <SaveForm id={lead.id}>
              <label className="stack g4"><span className="label">Source</span>
                <select className="field" name="platform" defaultValue={lead.platform}>
                  {SOURCES.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="stack g4"><span className="label">Email</span><input className="field" type="email" name="email" defaultValue={lead.email ?? ''} /></label>
              <label className="stack g4"><span className="label">Phone or WhatsApp</span><input className="field" name="phone" inputMode="tel" defaultValue={lead.phone ?? ''} /></label>
              <label className="stack g4"><span className="label">Website</span><input className="field" name="website" inputMode="url" defaultValue={lead.website ?? ''} /></label>
              <label className="stack g4"><span className="label">Niche</span><input className="field" name="niche" defaultValue={lead.niche ?? ''} /></label>
            </SaveForm>
          </Fold>

          {lead.notes && (
            <Fold title="Older notes" start="closed">
              <span className="muted small">New notes go in the timeline.</span>
              <SaveForm id={lead.id} label="Save notes">
                <textarea className="field" name="notes" rows={4} aria-label="Notes" defaultValue={lead.notes ?? ''} />
              </SaveForm>
            </Fold>
          )}
          </div>
        </aside>
      </div>
    </>
  );
}
