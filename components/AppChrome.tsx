'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { markWelcomed } from '@/app/(app)/actions';

/** Browser storage can be blocked or full, so every read and write is allowed to fail quietly. */
const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* the choice then lasts for this page only */
    }
  },
};

/** "Good afternoon, Precious", by the clock on the person's own device. A new teammate is welcomed once. */
export function Greeting({ name, first, hour }: { name: string; first: boolean; hour: number }) {
  const [h, setH] = useState(hour);
  useEffect(() => {
    setH(new Date().getHours());
    if (first) void markWelcomed();
  }, [first]);
  const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  return <h1 suppressHydrationWarning>{first ? `Welcome, ${name}` : `Good ${part}, ${name}`}</h1>;
}

/** The small greeting on a holiday. Closing it hides it for the rest of that day. */
export function HolidayBar({ text, day, where }: { text: string; day: string; where: 'phone' | 'desk' }) {
  useEffect(() => {
    const root = document.documentElement;
    if (store.get('nudgr_holiday') === day) root.dataset.holidayClosed = day;
    else delete root.dataset.holidayClosed;
  }, [day]);
  const close = () => {
    store.set('nudgr_holiday', day);
    document.documentElement.dataset.holidayClosed = day;
  };
  return (
    <div className={`holiday ${where}`} role="status">
      <i aria-hidden="true" />
      <span>{text}</span>
      <button aria-label="Close" onClick={close}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  );
}

export type Note = { id: string; title: string; detail: string; at: string; href: string };

/** 15:40 today, "Tue" this week, "4 Jan" before that, on the person's own clock. */
function when(at: string): string {
  const d = new Date(at);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(d);
  if (now.getTime() - d.getTime() < 6 * 86400000) return new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(d);
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(d);
}

/** The bell and its dropdown. What counts as read is remembered on this device. */
export function Bell({ notes, id = 'notes' }: { notes: Note[]; id?: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  // Two bells exist (sidebar and phone bar). "Mark all read" in one reaches the other through this event.
  useEffect(() => {
    const read = () => setSeen(store.get('nudgr_seen_at'));
    read();
    setReady(true);
    window.addEventListener('nudgr-seen', read);
    return () => window.removeEventListener('nudgr-seen', read);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', key);
    // On phones the page behind is blurred, so it should not scroll under the list.
    const phone = window.matchMedia('(max-width: 820px)').matches;
    if (phone) document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', key);
      if (phone) document.body.style.overflow = '';
    };
  }, [open]);

  const unread = (n: Note) => ready && (!seen || n.at > seen);
  const count = notes.filter(unread).length;
  const markAll = () => {
    const now = new Date().toISOString();
    store.set('nudgr_seen_at', now);
    setSeen(now);
    window.dispatchEvent(new Event('nudgr-seen'));
  };

  return (
    <div className="bell-wrap">
      <button className="bell" data-open={open} aria-expanded={open} aria-controls={id} aria-label={count > 0 ? `Notifications, ${count} new` : 'Notifications'} onClick={() => setOpen(!open)}>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0" />
        </svg>
        {count > 0 && <i aria-hidden="true" />}
      </button>
      <div className="notes-layer" data-open={open} inert={!open}>
        <button className="notes-back" aria-label="Close notifications" tabIndex={-1} onClick={() => setOpen(false)} />
        <div id={id} className="notes" role="dialog" aria-label="Notifications">
          <div className="notes-head">
            <span className="head">Notifications</span>
            <button disabled={count === 0} onClick={markAll}>Mark all read</button>
          </div>
          <div className="notes-list">
            {notes.length === 0 && <p className="notes-empty">Nothing yet. Emails to approve, replies and late follow-ups show up here.</p>}
            {open &&
              notes.map((n) => (
                <Link key={n.id} href={n.href} className="note" data-new={unread(n)} onClick={() => setOpen(false)}>
                  <i aria-hidden="true" />
                  <span className="stack" style={{ gap: 2, minWidth: 0 }}>
                    <b className="head">{n.title}</b>
                    <span className="note-detail">{n.detail}</span>
                  </span>
                  <span className="note-when">{when(n.at)}</span>
                </Link>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
