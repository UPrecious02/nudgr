'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MoveButton } from '@/components/DoneButton';

export type PipelineColumn = {
  stage: string;
  color: string;
  count: number;
  next: string | null; // the stage a card moves to, or null for the last two
  leads: { id: string; name: string; meta: string; step: string; due: string; late: boolean }[];
};

/**
 * Desktop: seven columns side by side. Phone: the same stages stacked, one open at a time
 * (the first open on load; tapping the open one closes it, so all can be shut), so nothing scrolls sideways.
 */
export function PipelineBoard({ columns }: { columns: PipelineColumn[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="board">
      {columns.map((c, i) => (
        <section className="col" key={c.stage} aria-label={c.stage} data-open={i === open}>
          <h2 className="col-title">
            <button className="col-head" style={{ borderColor: c.color }} aria-expanded={i === open} onClick={() => setOpen(i === open ? -1 : i)}>
              <i aria-hidden="true" style={{ background: c.color }} />
              <span>{c.stage}</span>
              <span className="muted small num">{c.count}</span>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </h2>
          <div className="col-body">
            <div>
              {c.leads.map((l) => (
                <div className="kcard" key={l.id}>
                  <Link href={`/leads/${l.id}`}>{l.name}</Link>
                  <span className="muted kmeta">{l.meta}</span>
                  <span className="kstep">{l.step}</span>
                  <div className="row between g8 kfoot">
                    <span className={`kmeta ${l.late ? 'warn' : 'muted'}`}>{c.next ? l.due : ''}</span>
                    {c.next && <MoveButton id={l.id} name={l.name} to={c.next} />}
                  </div>
                </div>
              ))}
              {c.count > c.leads.length && (
                <Link href={`/today?stage=${encodeURIComponent(c.stage)}`} className="muted small kmore">
                  {c.count - c.leads.length} more in the list
                </Link>
              )}
              {c.count === 0 && <p className="empty small" style={{ padding: '16px 12px' }}>{c.stage === 'Client' ? 'Your next client starts here.' : 'Nothing happening yet.'}</p>}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
