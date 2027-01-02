'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { writeStepDm } from '@/app/(app)/dm-actions';
import { addProblem, logNote } from '@/app/(app)/actions';
import { queueEmail, writeInsights } from '@/app/(app)/mail-actions';

/**
 * A section that opens and closes. `start` says how it opens on page load:
 * "open" everywhere, "desk" open on wide screens and closed on phones, "closed" everywhere.
 * Any of them can be closed by hand, including all at once.
 */
export function Fold({ title, note, start = 'desk', children }: { title: string; note?: React.ReactNode; start?: 'open' | 'desk' | 'closed'; children: React.ReactNode }) {
  const [open, setOpen] = useState<boolean | null>(start === 'open' ? true : start === 'closed' ? false : null);
  const id = useId();
  // "desk" is decided by the stylesheet until the person taps, so the page never jumps after loading.
  const toggle = () => setOpen((o) => !(o ?? window.matchMedia('(min-width: 821px)').matches));
  return (
    <section className="acc" data-open={open === null ? 'desk' : open}>
      <div className="acc-top">
        <button className="acc-head" aria-expanded={open ?? undefined} aria-controls={id} onClick={toggle}>
          <h2>{title}</h2>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
        </button>
        {note && <span className="acc-note">{note}</span>}
      </div>
      <div className="acc-body" id={id}>
        <div>
          <div className="stack g12 acc-in">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** "Research now" / "Research again", and the plain "Write insights" for when web research is off. */
export function ResearchButton({ id, has, web, label }: { id: string; has: boolean; web: boolean; label?: string }) {
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  return (
    <span className="row wrap g8" style={{ justifyContent: 'flex-end' }}>
      {msg && <span className="warn tiny" role="status" style={{ maxWidth: 260, textAlign: 'right' }}>{msg}</span>}
      <button
        className={label ? 'btn' : 'btn quiet'}
        style={{ minHeight: label ? 40 : 36, fontSize: label ? 13 : undefined, padding: label ? '0 14px' : undefined }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await writeInsights(id, { research: web }).catch(() => ({ ok: false as const, error: 'That took too long. Try again.' }));
            setMsg(res.ok ? (res.note ?? '') : res.error);
          })
        }
      >
        {pending ? (web ? 'Researching…' : 'Writing…') : label ? label : web ? (has ? 'Research again' : 'Research now') : has ? 'Write again' : 'Write insights'}
      </button>
    </span>
  );
}

const LABEL: Record<string, string> = {
  Cold: 'Write the follow-up DM',
  Replied: 'Write my reply',
  'Demo requested': 'Write the update',
  'Demo sent': 'Write the demo message',
  'Liked demo': 'Write the next-step message',
  Client: 'Write a check-in',
  Closed: 'Write a last note',
};

/** Adds a problem the person spotted with this business. */
export function ProblemForm({ id }: { id: string }) {
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      className="stack g8"
      action={(form) =>
        start(async () => {
          const res = await addProblem(id, form).catch(() => ({ ok: false as const, error: 'That did not save. Try again.' }));
          setError(res.ok ? '' : res.error);
          if (res.ok) (document.getElementById(`problem-${id}`) as HTMLInputElement | null)?.form?.reset();
        })
      }
    >
      <div className="row g8">
        <input id={`problem-${id}`} className="field" name="text" aria-label="Note a problem" placeholder="Note a problem you spotted" maxLength={400} style={{ flex: 1, minWidth: 0 }} />
        <button className="btn" disabled={pending}>{pending ? 'Adding…' : 'Add'}</button>
      </div>
      {error && <span className="warn small" role="alert">{error}</span>}
      <span className="muted tiny">Nudgr uses these when it writes your email or DM.</span>
    </form>
  );
}

export type MailTrack = { date: string; steps: { name: string; done: boolean }[]; state: string; bounced?: string | null };

/** Where the last email to this lead has got to. */
export function MailTracker({ track }: { track: MailTrack }) {
  const last = track.steps.map((s) => s.done).lastIndexOf(true);
  return (
    <div className="track" aria-label="Last email">
      <div className="row between g12" style={{ alignItems: 'baseline' }}>
        <span className="muted small">Last email, {track.date}</span>
        <span className={`tiny ${track.bounced ? 'warn' : last >= 2 ? 'ok' : 'muted'}`}>{track.state}</span>
      </div>
      {track.bounced ? (
        <span className="warn small">{track.bounced}</span>
      ) : (
        <div className="track-steps" style={{ gridTemplateColumns: `repeat(${track.steps.length}, 1fr)` }}>
          {track.steps.map((s, i) => (
            <div key={s.name} data-on={s.done} data-now={i === last}>
              <i aria-hidden="true" />
              <span>{s.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The DM for the stage a lead is in. Nudgr writes it; the person copies and sends it themselves. */
export function StepMessage({ leadId, stage, hasFirst, hasDemo, mail }: { leadId: string; stage: string; hasFirst: boolean; hasDemo?: boolean; mail: { ok: boolean; to: string; from: string; direct: boolean; why: string } }) {
  const router = useRouter();
  const [email, setEmail] = useState(false); // false: a DM to copy. true: an email sent from here.
  const [subject, setSubject] = useState('');
  const [dm, setDm] = useState('');
  const [basis, setBasis] = useState('');
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  // A message written for one stage is stale once the lead moves.
  useEffect(() => { setDm(''); setSubject(''); setBasis(''); setDone(''); setError(''); }, [stage, email]);

  async function write(fresh: boolean) {
    setWriting(true);
    setError('');
    setCopied(false);
    const res = await writeStepDm(leadId, fresh ? '' : dm, email ? 'email' : 'dm').catch(() => ({ ok: false as const, error: 'The message could not be written. Check your connection and try again.' }));
    setWriting(false);
    if (!res.ok) return setError(res.error);
    setDm(res.dm);
    setSubject(res.subject);
    setBasis(res.basis);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(dm);
      setCopied(true);
    } catch {
      setError('Copying was blocked. Select the text and copy it yourself.');
    }
  }
  async function send() {
    setBusy(true);
    setError('');
    const res = await queueEmail(leadId, { subject, body: dm }).catch(() => ({ ok: false as const, error: 'That did not send. Try again.' }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(res.state === 'sent' ? `Email sent. Next contact ${res.next}.` : 'Sent for approval. It goes out once it is approved.');
    setDm('');
    router.refresh();
  }
  async function sent() {
    setBusy(true);
    const form = new FormData();
    form.set('kind', 'dm');
    form.set('text', dm.trim().slice(0, 1000));
    const res = await logNote(leadId, form).catch(() => ({ ok: false as const, error: 'That did not save. Try again.' }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setDone(res.next ? `Logged. Next contact ${res.next}.` : 'Logged on the timeline.');
    setDm('');
    router.refresh();
  }

  const seg = (
    <div className="seg" role="tablist" aria-label="Send it as">
      <button role="tab" aria-selected={!email} onClick={() => setEmail(false)}>DM</button>
      <button role="tab" aria-selected={email} onClick={() => setEmail(true)}>Email</button>
    </div>
  );
  if (done) return <p className="ok small" role="status">{done}</p>;
  if (!dm && !writing) {
    return (
      <>
        {seg}
        <p>Nudgr writes the {email ? 'email' : 'DM'} for where they are now, from the business insights, the problems you noted{hasFirst ? ' and the DM you sent first' : ''}.</p>
        {!hasFirst && <span className="muted tiny">Your first DM is not on file, so it will be more general. Log it on the timeline to improve it.</span>}
        {email && !mail.ok && <span className="warn small">{mail.why}</span>}
        <div><button className="btn" disabled={email && !mail.ok} onClick={() => write(true)}>{email ? (hasDemo ? 'Write the demo email' : 'Write the email') : hasDemo && ['Cold', 'Replied', 'Demo requested'].includes(stage) ? 'Write the demo message' : LABEL[stage] ?? 'Write the next message'}</button></div>
        {error && <span className="warn small" role="alert">{error}</span>}
      </>
    );
  }
  return (
    <div className="stack g12 rise">
      {seg}
      {email && !writing && (
        <div className="stack g8">
          <span className="muted small">To <span style={{ color: 'var(--text)' }}>{mail.to}</span></span>
          <label className="stack g4"><span className="label">Subject</span><input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        </div>
      )}
      {writing ? (
        <div className="stack" style={{ gap: 10 }} role="status" aria-label="Writing the message">
          <div className="skeleton" style={{ height: 18, width: '92%' }} />
          <div className="skeleton" style={{ height: 18, animationDelay: '100ms' }} />
          <div className="skeleton" style={{ height: 18, width: '70%', animationDelay: '200ms' }} />
        </div>
      ) : (
        <textarea className="field dm" aria-label="The message. Edit it if you like" rows={Math.min(16, Math.max(4, Math.ceil(dm.length / 42) + dm.split('\n').length))} value={dm} onChange={(e) => { setDm(e.target.value); setCopied(false); }} />
      )}
      {basis && !writing && <span className="muted tiny">{basis} {email ? `Goes from ${mail.from}${mail.direct ? '' : ', after approval'}.` : 'You send it yourself.'}</span>}
      {error && <span className="warn small" role="alert">{error}</span>}
      <div className="row wrap" style={{ gap: 10 }}>
        {email ? (
          <button className="btn primary" disabled={busy || writing || !dm.trim() || !subject.trim()} onClick={send}>{busy ? 'Sending…' : mail.direct ? 'Send email' : 'Send for approval'}</button>
        ) : (
          <button className="btn primary" disabled={writing || !dm.trim()} onClick={copy}>{copied ? 'Copied' : 'Copy DM'}</button>
        )}
        <button className="btn" disabled={writing || busy} onClick={() => write(false)}>Try another</button>
        {!email && <button className="btn quiet" disabled={busy || writing || !dm.trim()} onClick={sent}>{busy ? 'Saving…' : 'I sent it'}</button>}
      </div>
    </div>
  );
}
