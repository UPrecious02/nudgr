'use client';

import { useState, useTransition } from 'react';
import { deleteAccount, setPaused } from '@/app/admin/actions';

export type Account = { id: string; name: string; owner: string; joined: string; people: number; logins: number; leads: number; emails: number; mb: number; last: string; stale: boolean; paused: boolean };

type Panel = { id: string; kind: 'pause' | 'delete' } | null;
type Note = { text: string; tone: 'ok' | 'warn' } | null;

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const itsPeople = (n: number, verb = true) => (n === 1 ? `Its 1 person${verb ? ' is' : ''}` : `Its ${n} people${verb ? ' are' : ''}`);

export function AdminAccounts({ accounts }: { accounts: Account[] }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();

  const sum = (k: 'people' | 'leads' | 'mb') => accounts.reduce((n, a) => n + a[k], 0);
  const nPaused = accounts.filter((a) => a.paused).length;
  const needle = q.trim().toLowerCase();
  const shown = accounts.filter((a) => !needle || a.name.toLowerCase().includes(needle) || a.owner.toLowerCase().includes(needle));
  const close = () => { setPanel(null); setTyped(''); };

  const pause = (a: Account, paused: boolean) => {
    setBusy(a.id);
    start(async () => {
      const res = await setPaused(a.id, paused);
      setBusy(null);
      if (!res.ok) return setNote({ tone: 'warn', text: res.error });
      close();
      setNote(paused ? { tone: 'warn', text: `${a.name} is paused. ${itsPeople(a.people)} signed out until you resume it.` } : { tone: 'ok', text: `${a.name} is active again. ${itsPeople(a.people, false)} can sign in.` });
    });
  };
  const remove = (a: Account) => {
    setBusy(a.id);
    start(async () => {
      const res = await deleteAccount(a.id, typed);
      setBusy(null);
      if (!res.ok) return setNote({ tone: 'warn', text: res.error });
      close();
      setNote({ tone: 'ok', text: `${a.name} was deleted: ${plural(res.logins, 'login', 'logins')}, ${plural(a.leads, 'lead', 'leads')} and ${a.mb} MB of screenshots.` });
    });
  };

  return (
    <div className="adm-wrap stack" style={{ gap: 28 }}>
      <section className="stats" aria-label="Totals">
        <div className="stat" style={{ flexBasis: 130 }}><b className="num">{accounts.length}</b><span className="muted small">{nPaused ? `Accounts, ${nPaused} paused` : 'Accounts'}</span></div>
        <div className="stat" style={{ flexBasis: 130 }}><b className="num">{sum('people')}</b><span className="muted small">People</span></div>
        <div className="stat" style={{ flexBasis: 130 }}><b className="num">{sum('leads').toLocaleString('en-GB')}</b><span className="muted small">Leads stored</span></div>
        <div className="stack g8" style={{ flex: '2 1 240px', padding: '18px 0', justifyContent: 'center' }}>
          <div className="row between g12 small"><span className="muted">Screenshot storage</span><span className="num">{sum('mb')} MB of 1 GB</span></div>
          <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(2, Math.round(sum('mb') / 10.24)))}%`, background: 'var(--accent)' }} /></div>
        </div>
      </section>

      <section className="stack" style={{ gap: 14 }}>
        <div className="row wrap" style={{ gap: '10px 20px' }}>
          <input className="field" aria-label="Search accounts" placeholder="Search by company or email" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 260px', maxWidth: 380 }} />
          <span role="status" className={`small ${note?.tone === 'warn' ? 'warn' : 'ok'}`} style={{ flex: '1 1 240px' }}>{note?.text}</span>
        </div>

        <div className="stack">
          <div className="adm-row adm-hd"><span>Company</span><span>People</span><span>Leads</span><span>Storage</span><span>Last active</span><span /></div>

          {shown.map((a) => {
            const mine = panel?.id === a.id;
            const pauseOpen = mine && panel?.kind === 'pause';
            const deleteOpen = mine && panel?.kind === 'delete';
            const isBusy = busy === a.id;
            const match = deleteOpen && typed.trim().toLowerCase() === a.name.trim().toLowerCase();
            return (
              <div className="adm-acct" key={a.id} data-open={mine} data-gone={isBusy && deleteOpen} data-paused={a.paused}>
                <div className="adm-row">
                  <div className="adm-who stack" style={{ gap: 2, minWidth: 0 }}>
                    <span className="row wrap" style={{ gap: '4px 10px' }}>
                      <b className="head" style={{ fontSize: 15, fontWeight: 600 }}>{a.name}</b>
                      {a.paused && <span className="adm-paused rise">Paused</span>}
                    </span>
                    <span className="muted small" style={{ overflowWrap: 'anywhere' }}>{a.owner} · joined {a.joined}</span>
                  </div>
                  <span className="adm-cell num"><span className="adm-lb">People</span>{a.people}</span>
                  <span className="adm-cell num"><span className="adm-lb">Leads</span>{a.leads.toLocaleString('en-GB')}</span>
                  <span className="adm-cell num"><span className="adm-lb">Storage</span>{a.mb} MB</span>
                  <span className={`adm-cell ${a.stale ? 'warn' : ''}`}><span className="adm-lb">Last active</span>{a.last}</span>
                  <div className="adm-act row g8">
                    <button
                      className="btn"
                      style={a.paused ? undefined : { color: 'var(--muted)' }}
                      aria-expanded={a.paused ? undefined : pauseOpen}
                      disabled={isBusy}
                      onClick={() => (a.paused ? pause(a, false) : pauseOpen ? close() : (setTyped(''), setPanel({ id: a.id, kind: 'pause' })))}
                    >
                      {a.paused ? (isBusy ? 'Resuming…' : 'Resume') : pauseOpen ? 'Cancel' : 'Pause'}
                    </button>
                    <button className="btn adm-del" aria-expanded={deleteOpen} disabled={isBusy} onClick={() => (deleteOpen ? close() : (setTyped(''), setPanel({ id: a.id, kind: 'delete' })))}>
                      {deleteOpen ? 'Cancel' : 'Delete'}
                    </button>
                  </div>
                </div>

                <div className="fold" data-open={pauseOpen}>
                  <div>
                    <div className="adm-confirm stack" style={{ gap: 14 }}>
                      <div className="stack g4">
                        <b className="head" style={{ fontSize: 17 }}>Pause {a.name}?</b>
                        <span className="muted small" style={{ lineHeight: 1.55 }}>
                          {itsPeople(a.people)} signed out at once and see &ldquo;This account is paused&rdquo; when they try to sign in. Nothing is deleted, and you can resume it at any time.
                        </span>
                      </div>
                      <div className="row wrap g8">
                        <button className="btn light" disabled={isBusy} onClick={() => pause(a, true)}>{isBusy ? 'Pausing…' : 'Pause access'}</button>
                        <button className="btn" onClick={close}>Keep it active</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="fold" data-open={deleteOpen}>
                  <div>
                    <div className="adm-confirm stack" style={{ gap: 14 }}>
                      <div className="stack g4">
                        <b className="head" style={{ fontSize: 17 }}>Delete {a.name} for good?</b>
                        <span className="muted small" style={{ lineHeight: 1.55 }}>
                          This removes {plural(a.logins, 'login', 'logins')}, {plural(a.leads, 'lead', 'leads')} with their timelines, {plural(a.emails, 'email', 'emails')} and {a.mb} MB of screenshots. This cannot be undone.
                          {!a.paused && ' To lock them out without losing anything, pause it instead.'}
                        </span>
                      </div>
                      <label className="stack" style={{ gap: 6 }}>
                        <span className="label">Type the company name to confirm</span>
                        <input className="field" value={deleteOpen ? typed : ''} onChange={(e) => setTyped(e.target.value)} placeholder={a.name} autoComplete="off" style={{ maxWidth: 380 }} />
                      </label>
                      <div className="row wrap g8">
                        <button className="btn primary" disabled={!match || isBusy} onClick={() => remove(a)}>{isBusy ? 'Deleting…' : 'Delete account'}</button>
                        <button className="btn" onClick={close}>Keep it</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {shown.length === 0 && <p className="muted" style={{ padding: '22px 16px' }}>{accounts.length === 0 ? 'No accounts yet.' : `No account matches "${q.trim()}".`}</p>}
        </div>
      </section>
    </div>
  );
}
