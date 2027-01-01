'use client';

import { useEffect, useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { writeStepDm } from '@/app/(app)/dm-actions';
import { logNote } from '@/app/(app)/actions';
import { writeInsights } from '@/app/(app)/mail-actions';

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
export function ResearchButton({ id, has, web }: { id: string; has: boolean; web: boolean }) {
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  return (
    <span className="row wrap g8" style={{ justifyContent: 'flex-end' }}>
      {msg && <span className="warn tiny" role="status" style={{ maxWidth: 260, textAlign: 'right' }}>{msg}</span>}
      <button
        className="btn quiet"
        style={{ minHeight: 36 }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await writeInsights(id, { research: web }).catch(() => ({ ok: false as const, error: 'That took too long. Try again.' }));
            setMsg(res.ok ? (res.note ?? '') : res.error);
          })
        }
      >
        {pending ? (web ? 'Researching…' : 'Writing…') : web ? (has ? 'Research again' : 'Research now') : has ? 'Write again' : 'Write insights'}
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

/** The DM for the stage a lead is in. Nudgr writes it; the person copies and sends it themselves. */
export function StepMessage({ leadId, stage, hasFirst }: { leadId: string; stage: string; hasFirst: boolean }) {
  const router = useRouter();
  const [dm, setDm] = useState('');
  const [basis, setBasis] = useState('');
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  // A message written for one stage is stale once the lead moves.
  useEffect(() => { setDm(''); setBasis(''); setDone(''); setError(''); }, [stage]);

  async function write(fresh: boolean) {
    setWriting(true);
    setError('');
    setCopied(false);
    const res = await writeStepDm(leadId, fresh ? '' : dm).catch(() => ({ ok: false as const, error: 'The message could not be written. Check your connection and try again.' }));
    setWriting(false);
    if (!res.ok) return setError(res.error);
    setDm(res.dm);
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

  if (done) return <p className="ok small" role="status">{done}</p>;
  if (!dm && !writing) {
    return (
      <>
        <p>Nudgr writes the DM for where they are now, from the business insights{hasFirst ? ' and the DM you sent first' : ''}.</p>
        {!hasFirst && <span className="muted tiny">Your first DM is not on file, so it will be more general. Log it on the timeline to improve it.</span>}
        <div><button className="btn" onClick={() => write(true)}>{LABEL[stage] ?? 'Write the next message'}</button></div>
        {error && <span className="warn small" role="alert">{error}</span>}
      </>
    );
  }
  return (
    <div className="stack g12 rise">
      {writing ? (
        <div className="stack" style={{ gap: 10 }} role="status" aria-label="Writing the message">
          <div className="skeleton" style={{ height: 18, width: '92%' }} />
          <div className="skeleton" style={{ height: 18, animationDelay: '100ms' }} />
          <div className="skeleton" style={{ height: 18, width: '70%', animationDelay: '200ms' }} />
        </div>
      ) : (
        <textarea className="field dm" aria-label="The message. Edit it if you like" rows={Math.min(12, Math.max(4, Math.ceil(dm.length / 42) + dm.split('\n').length))} value={dm} onChange={(e) => { setDm(e.target.value); setCopied(false); }} />
      )}
      {basis && !writing && <span className="muted tiny">{basis} You send it yourself.</span>}
      {error && <span className="warn small" role="alert">{error}</span>}
      <div className="row wrap" style={{ gap: 10 }}>
        <button className="btn primary" disabled={writing || !dm.trim()} onClick={copy}>{copied ? 'Copied' : 'Copy DM'}</button>
        <button className="btn" disabled={writing} onClick={() => write(false)}>Try another</button>
        <button className="btn quiet" disabled={busy || writing || !dm.trim()} onClick={sent}>{busy ? 'Saving…' : 'I sent it'}</button>
      </div>
    </div>
  );
}
