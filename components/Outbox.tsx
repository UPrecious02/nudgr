'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { approveEmail, cancelEmail, queueEmail, rejectEmail } from '@/app/(app)/mail-actions';

export type OutboxItem = {
  id: string;
  status: 'pending' | 'sending' | 'failed';
  subject: string;
  body: string;
  to: string;
  error: string | null;
  leadId: string;
  leadName: string;
  writer: string;
  mine: boolean;
  when: string;
};

/** One waiting email. The approver gets Approve; the writer sees "Sending…". */
export function OutboxCard({ item, canApprove, showLead = false }: { item: OutboxItem; canApprove: boolean; showLead?: boolean }) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState(item.subject);
  const [body, setBody] = useState(item.body);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState(item.error ?? '');
  const [pending, start] = useTransition();
  const [act, setAct] = useState<'send' | 'drop' | null>(null);

  if (done) return <p className="outbox ok small rise" role="status">{done}</p>;

  const title = showLead ? (
    <Link href={`/leads/${item.leadId}`} className="head" style={{ fontSize: 15, fontWeight: 600, textDecoration: 'none' }}>{item.leadName}</Link>
  ) : (
    <span className="head" style={{ fontSize: 15, fontWeight: 600 }}>{canApprove ? 'Waiting for your approval' : 'Your email'}</span>
  );

  if (!canApprove) {
    const failed = item.status === 'failed';
    return (
      <div className="outbox stack g8">
        <div className="row between g12">
          <div className="stack grow" style={{ gap: 2 }}>
            {failed ? (
              <span className="head warn" style={{ fontSize: 15, fontWeight: 600 }}>Did not send</span>
            ) : (
              <span className="head row g8" style={{ fontSize: 15, fontWeight: 600 }} role="status">
                Sending<span className="dots" aria-hidden="true"><i /><i /><i /></span>
              </span>
            )}
            <span className="muted small">
              {showLead ? `${item.leadName}: ` : ''}&ldquo;{item.subject}&rdquo;. {failed ? error || 'The owner can try it again.' : 'It goes out as soon as it is approved.'}
            </span>
          </div>
          <button
            className="btn quiet"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await cancelEmail(item.id);
                if (res.ok) setDone('Email taken back.');
                else setError(res.error);
              })
            }
          >
            {pending ? 'Removing…' : 'Take back'}
          </button>
        </div>
      </div>
    );
  }

  const send = () => {
    setAct('send');
    start(async () => {
      const edited = subject !== item.subject || body !== item.body;
      const res = await approveEmail(item.id, edited ? { subject, body } : undefined);
      if (res.ok) setDone(`Sent to ${item.to}. Next contact ${res.next}.`);
      else setError(res.error);
      setAct(null);
    });
  };
  const drop = () => {
    setAct('drop');
    start(async () => {
      const res = await rejectEmail(item.id);
      if (res.ok) setDone('Not sent. The email was removed from the queue.');
      else setError(res.error);
      setAct(null);
    });
  };

  return (
    <div className="outbox stack g12">
      <div className="row wrap between" style={{ gap: '10px 16px' }}>
        <div className="stack grow" style={{ gap: 2, minWidth: 180 }}>
          {title}
          <span className="small">&ldquo;{subject}&rdquo;</span>
          <span className="muted small">{item.mine ? 'Written by you' : `Written by ${item.writer}`} · {item.when} · to {item.to}</span>
        </div>
        <div className="row g8">
          <button className="btn quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Read'}</button>
          <button className="btn light" disabled={pending} onClick={send}>
            {act === 'send' ? 'Sending…' : item.status === 'failed' ? 'Try again' : 'Approve'}
          </button>
        </div>
      </div>
      {error && <span className="warn small" role="alert">{error}</span>}
      <div className="fold" data-open={open}>
        <div>
          <div className="stack g8" style={{ paddingTop: 4 }}>
            <input className="field" aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
            <textarea className="field" aria-label="Message" rows={9} value={body} onChange={(e) => setBody(e.target.value)} />
            <div className="row wrap between g8">
              <span className="muted small">Edit anything here. Approve sends it as you see it.</span>
              <button className="btn quiet" disabled={pending} onClick={drop}>{act === 'drop' ? 'Removing…' : "Don't send"}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export type Draft = { id: string; name: string; subject: string; body: string };

/** The follow-up email sheet on a lead's page. */
export function EmailComposer({ leadId, to, from, drafts, direct, suggested = 0 }: { leadId: string; to: string; from: string; drafts: Draft[]; direct: boolean; suggested?: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [pick, setPick] = useState(suggested);
  const [subject, setSubject] = useState(drafts[suggested]?.subject ?? '');
  const [body, setBody] = useState(drafts[suggested]?.body ?? '');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [pending, start] = useTransition();

  useEffect(() => {
    setSubject(drafts[pick]?.subject ?? '');
    setBody(drafts[pick]?.body ?? '');
    // Only when another template is chosen, so typing is never overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick]);

  const submit = () =>
    start(async () => {
      setError('');
      const res = await queueEmail(leadId, { subject, body, templateId: drafts[pick]?.id ?? null });
      if (!res.ok) return setError(res.error);
      ref.current?.close();
      setNote(res.state === 'sent' ? `Sent to ${to}. Next contact ${res.next}.` : '');
    });

  return (
    <>
      <button className="btn primary full" onClick={() => ref.current?.showModal()}>Write the follow-up email</button>
      {note && <span className="ok small" role="status">{note}</span>}
      <dialog ref={ref} className="sheet" aria-labelledby="mail-title">
        <div className="stack g16">
          <div className="grab" aria-hidden="true" />
          <div className="row between g12">
            <h2 id="mail-title" style={{ fontSize: 20 }}>Follow-up email</h2>
            <button className="btn quiet" onClick={() => ref.current?.close()}>Close</button>
          </div>
          {drafts.length > 1 && (
            <label className="stack g4">
              <span className="label">Template</span>
              <select className="field" value={pick} onChange={(e) => setPick(Number(e.target.value))}>
                {drafts.map((d, i) => <option key={d.id} value={i}>{d.name}</option>)}
              </select>
            </label>
          )}
          <p className="muted small">From {from} to {to}. Plain text, no logo.</p>
          <label className="stack g4">
            <span className="label">Subject</span>
            <input className="field" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label className="stack g4">
            <span className="label">Message</span>
            <textarea className="field" rows={12} value={body} onChange={(e) => setBody(e.target.value)} />
          </label>
          {error && <span className="warn small" role="alert">{error}</span>}
          <button className="btn primary big full" disabled={pending || !subject.trim() || !body.trim()} onClick={submit}>
            {pending ? 'Sending…' : direct ? 'Send email' : 'Send for approval'}
          </button>
          {!direct && <span className="muted small">It waits for the owner&apos;s approval, then goes out.</span>}
        </div>
      </dialog>
    </>
  );
}

/** Keeps a card on screen after it is handled, so the "Sent" line can be read. */
export function OutboxList({ items, canApprove, showLead = false }: { items: OutboxItem[]; canApprove: boolean; showLead?: boolean }) {
  const [list, setList] = useState(items);
  useEffect(() => {
    setList((prev) => [...prev, ...items.filter((i) => !prev.some((p) => p.id === i.id))]);
  }, [items]);
  return (
    <div className="stack">
      {list.map((item) => <OutboxCard key={item.id} item={item} canApprove={canApprove} showLead={showLead} />)}
    </div>
  );
}
