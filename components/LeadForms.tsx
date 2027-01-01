'use client';

import { useRef, useState, useTransition } from 'react';
import { STAGES } from '@/lib/constants';
import { logNote, markDone, saveLead, setStage } from '@/app/(app)/actions';
import { writeInsights } from '@/app/(app)/mail-actions';

export function StageBar({ id, stage }: { id: string; stage: string }) {
  const [current, setCurrent] = useState(stage);
  const [, start] = useTransition();
  const index = STAGES.indexOf(current as (typeof STAGES)[number]);
  return (
    <div className="stack g4">
      {/* phones have no room for a label under each step, so the stage is named above the bar */}
      <div className="steps-head">
        <b>{current}</b>
        <span className="muted small">Step {index + 1} of 7</span>
      </div>
      <div className="steps" role="group" aria-label="Stage">
        {STAGES.map((s, i) => (
          <button
            key={s}
            className="step"
            data-state={i === index ? 'now' : i < index ? 'past' : 'next'}
            aria-pressed={i === index}
            aria-label={`Move to ${s}`}
            onClick={() => {
              if (s === current) return;
              const before = current;
              setCurrent(s);
              start(async () => {
                const res = await setStage(id, s);
                if (!res.ok) setCurrent(before);
              });
            }}
          >
            <i />
            {s}
          </button>
        ))}
      </div>
      <span className="muted small">
        <span className="only-desk">{current}, step {index + 1} of 7. </span>Tap a step to move them.
      </span>
    </div>
  );
}

/** A small form that saves lead fields and says so. */
export function SaveForm({ id, children, label = 'Save' }: { id: string; children: React.ReactNode; label?: string }) {
  const [state, setState] = useState<'idle' | 'saved' | string>('idle');
  const [pending, start] = useTransition();
  return (
    <form
      className="stack g12"
      onChange={() => state !== 'idle' && setState('idle')}
      action={(fd) =>
        start(async () => {
          const res = await saveLead(id, fd);
          setState(res.ok ? 'saved' : res.error);
        })
      }
    >
      {children}
      <div className="row g12">
        <button className="btn" disabled={pending}>{pending ? 'Saving…' : label}</button>
        {state === 'saved' && <span className="ok small" role="status">Saved</span>}
        {state !== 'idle' && state !== 'saved' && <span className="warn small" role="alert">{state}</span>}
      </div>
    </form>
  );
}

export function DoneToday({ id }: { id: string }) {
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  return (
    <div className="stack g4">
      <button
        className="btn full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await markDone(id);
            setMsg(res.ok ? `Logged. Next contact ${res.next}.` : res.error);
          })
        }
      >
        {pending ? 'Logging…' : 'I contacted them today'}
      </button>
      {msg && <span className="muted small" role="status">{msg}</span>}
    </div>
  );
}

export function LogForm({ id }: { id: string }) {
  const ref = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  const [moved, setMoved] = useState('');
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className="stack g8"
      action={(fd) =>
        start(async () => {
          const res = await logNote(id, fd);
          if (res.ok) {
            ref.current?.reset();
            setError('');
            setMoved(res.next ? `Logged. Next contact ${res.next}.` : '');
          } else setError(res.error);
        })
      }
    >
      <label className="label" htmlFor="log-text">Log a DM, a reply or a note</label>
      <textarea id="log-text" name="text" className="field" rows={2} placeholder="What happened?" required />
      <div className="row wrap g8">
        <select name="kind" className="field" style={{ width: 'auto', minWidth: 150 }} defaultValue="note" aria-label="Type">
          <option value="note">Note</option>
          <option value="dm">DM sent</option>
          <option value="reply">They replied</option>
        </select>
        <button className="btn" disabled={pending}>{pending ? 'Adding…' : 'Add to timeline'}</button>
        {error && <span className="warn small" role="alert">{error}</span>}
        {moved && !error && <span className="ok small" role="status">{moved}</span>}
      </div>
      <span className="muted small">Logging a DM also moves the next contact date.</span>
    </form>
  );
}

export function InsightsButton({ id, has }: { id: string; has: boolean }) {
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  return (
    <span className="row g8">
      {error && <span className="warn small" role="alert">{error}</span>}
      <button
        className="btn quiet"
        style={{ minHeight: 36 }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await writeInsights(id);
            setError(res.ok ? '' : res.error);
          })
        }
      >
        {pending ? 'Writing…' : has ? 'Write again' : 'Write insights'}
      </button>
    </span>
  );
}
