'use client';

import { useState, useTransition } from 'react';
import { markDone, setStage } from '@/app/(app)/actions';

const Check = () => (
  <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** The tick on a lead row. Logs today's contact and pushes the lead to its next date. */
export function DoneButton({ id, name }: { id: string; name: string }) {
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  return (
    <button
      className="check"
      aria-pressed={done}
      aria-label={done ? `${name} marked done` : `Mark ${name} as contacted today`}
      disabled={pending || done}
      onClick={(e) => {
        const row = e.currentTarget.closest('.lead');
        setDone(true);
        row?.setAttribute('data-done', 'true');
        start(async () => {
          const res = await markDone(id);
          if (!res.ok) {
            setDone(false);
            row?.removeAttribute('data-done');
          }
        });
      }}
    >
      <span>
        <Check />
      </span>
    </button>
  );
}

/** The arrow on a board card: moves the lead one stage forward. */
export function MoveButton({ id, name, to }: { id: string; name: string; to: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn move" aria-label={`Move ${name} to ${to}`} disabled={pending} onClick={() => start(async () => void (await setStage(id, to)))}>
      <span className="move-to">{to}</span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </button>
  );
}
