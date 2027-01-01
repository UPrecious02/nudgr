'use client';

import { useRef, useState } from 'react';
import { APPROACHES, type ApproachId } from '@/lib/dm';
import { holdDm, sentDm, writeDm, type DmProfile } from '@/app/(app)/dm-actions';

const words = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/**
 * "Write a DM for …?" A quiet button that opens the DM writer for a saved prospect.
 * `hold` marks the prospect as "DM not sent yet" when it opens, so the follow-up clock waits for "I sent it".
 * `pending` means the prospect is already held that way.
 */
export function DmWriter({ leadId, who, link, profile, hold = false, pending = false }: { leadId: string; who: string; link: string; profile: DmProfile; hold?: boolean; pending?: boolean }) {
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(pending);
  const [dm, setDm] = useState('');
  const [written, setWritten] = useState(''); // what the AI wrote, to tell whether it was edited
  const [approach, setApproach] = useState<ApproachId | null>(null);
  const [best, setBest] = useState<ApproachId | null>(null);
  const [reason, setReason] = useState('');
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [noticed, setNoticed] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [own, setOwn] = useState(false); // the box for a DM that was sent without Nudgr
  const [ownText, setOwnText] = useState('');
  const turn = useRef(0);
  const place = profile.platform || 'their profile';

  /** Asks for a DM. `want` is an approach to use, or null to let the AI choose. */
  async function draft(want: ApproachId | null, fresh: boolean) {
    const mine = ++turn.current;
    setWriting(true);
    setError('');
    setCopied(false);
    const res = await writeDm({ profile, note: noticed, approach: want, previous: fresh ? '' : dm }).catch(() => ({
      ok: false as const,
      error: 'The DM could not be written. Check your connection and try again, or write it yourself.',
    }));
    if (mine !== turn.current) return; // a newer request has replaced this one
    setWriting(false);
    if (!res.ok) return setError(res.error);
    setDm(res.dm);
    setWritten(res.dm);
    setApproach(res.approach);
    setReason(res.reason);
    if (want === null) setBest(res.approach);
  }

  function start() {
    setOpen(true);
    if (hold && !held) {
      setHeld(true);
      holdDm(leadId).catch(() => {});
    }
    if (!dm) draft(null, true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(dm);
      setCopied(true);
    } catch {
      setError('Copying was blocked. Select the text and copy it yourself.');
    }
  }

  async function sent(withText: boolean, pasted = '') {
    setBusy(true);
    setError('');
    const text = pasted.trim() || (withText ? dm.trim() : '');
    const res = await sentDm(leadId, text ? { text, approach: written ? approach : null, edited: !!written && text !== written.trim() } : null).catch(() => ({ ok: false as const, error: 'That did not save. Check your connection and try again.' }));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    turn.current += 1;
    setHeld(false);
    setOpen(false);
    setDone(res.next);
  }

  if (done) return <p className="ok small" role="status">DM sent. Follow-up due {done}.</p>;

  if (!open) {
    return (
      <div className="stack g8">
        {held && <span className="warn small">DM not sent yet. The follow-up clock starts when you send it.</span>}
        <div className="row wrap" style={{ gap: '8px 14px' }}>
          <button className="btn" onClick={start}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" /></svg>
            Write a DM for {who}?
          </button>
          {!own && <button className="btn quiet" disabled={busy} onClick={() => setOwn(true)}>I already sent my own DM</button>}
        </div>
        {own && (
          <div className="stack g8 rise" style={{ paddingTop: 12, borderTop: '1px solid var(--line)' }}>
            <label className="stack" style={{ gap: 6 }}>
              <span className="label">Paste the DM you sent</span>
              <textarea className="field" rows={4} value={ownText} placeholder="Paste it here" onChange={(e) => setOwnText(e.target.value)} />
            </label>
            <span className="muted tiny">Saved on their timeline. Nudgr reads it when it writes your next message. You can also save without pasting.</span>
            <div className="row wrap" style={{ gap: 10 }}>
              <button className="btn primary" disabled={busy} onClick={() => sent(false, ownText)}>{busy ? 'Saving…' : 'Save my DM'}</button>
              <button className="btn quiet" disabled={busy} onClick={() => setOwn(false)}>Cancel</button>
            </div>
          </div>
        )}
        {error && <span className="warn small" role="alert">{error}</span>}
      </div>
    );
  }

  return (
    <div className="stack g16 rise">
      <div className="row wrap between" style={{ gap: '4px 12px', alignItems: 'baseline' }}>
        <h2>Your DM for {who}</h2>
        <span className="muted small num">{writing ? 'Writing…' : `${words(dm)} ${words(dm) === 1 ? 'word' : 'words'}`}</span>
      </div>
      {held && <span className="warn small">{who} is saved. The follow-up clock starts when you send this.</span>}
      <div className="row wrap g8" role="group" aria-label="Approach">
        {APPROACHES.map((a) => (
          <button key={a.id} className="chip" aria-pressed={approach === a.id} disabled={writing} onClick={() => approach !== a.id && draft(a.id, true)}>
            {a.name}
            {best === a.id && <span>best fit</span>}
          </button>
        ))}
      </div>
      {reason && !writing && <p className="muted small" style={{ lineHeight: 1.5 }}>{reason}</p>}

      {writing ? (
        <div className="stack" style={{ gap: 10 }} role="status" aria-label="Writing the DM">
          <div className="skeleton" style={{ height: 18, width: '92%' }} />
          <div className="skeleton" style={{ height: 18, animationDelay: '100ms' }} />
          <div className="skeleton" style={{ height: 18, width: '78%', animationDelay: '200ms' }} />
          <div className="skeleton" style={{ height: 18, width: '60%', animationDelay: '300ms' }} />
        </div>
      ) : (
        <textarea
          className="field dm rise"
          aria-label="The DM. Edit it if you like"
          rows={Math.min(14, Math.max(4, Math.ceil(dm.length / 42) + dm.split('\n').length))}
          value={dm}
          placeholder="Write or paste the DM you are sending"
          onChange={(e) => { setDm(e.target.value); setCopied(false); setError(''); }}
        />
      )}
      {error && <span className="warn small" role="alert">{error}</span>}

      <div className="row wrap" style={{ gap: 10 }}>
        <button className="btn light" disabled={writing || !dm.trim()} onClick={copy}>{copied ? 'Copied' : 'Copy DM'}</button>
        <button className="btn" disabled={writing} onClick={() => draft(approach, false)}>Try another</button>
        <a className="muted small" href={link} target="_blank" rel="noreferrer" style={{ minHeight: 44, display: 'flex', alignItems: 'center' }}>Open their profile</a>
      </div>
      <span className={`small ${copied ? 'ok' : 'muted'}`} role="status">
        {copied ? `Copied. Send it on ${place}, then come back and press "I sent it".` : 'Nudgr never sends it. You paste it in yourself.'}
      </span>

      <label className="stack" style={{ gap: 6 }}>
        <span className="label">Anything you noticed that the screenshot can&apos;t show? Optional</span>
        <input className="field" value={noticed} onChange={(e) => setNoticed(e.target.value)} placeholder="e.g. his client transformation videos" />
      </label>

      <div className="row wrap" style={{ gap: 10 }}>
        <button className="btn primary" disabled={busy || writing || !dm.trim()} onClick={() => sent(true)}>{busy ? 'Saving…' : 'I sent it'}</button>
        <button className="btn quiet" disabled={busy} onClick={() => { turn.current += 1; setWriting(false); setOpen(false); }}>Not now</button>
      </div>
    </div>
  );
}
