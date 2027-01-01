'use client';

import { useRef, useState, useTransition } from 'react';
import { PERMS } from '@/lib/constants';
import { inviteMember, removeMember, saveSettings, setPerm } from '@/app/(app)/actions';

export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (next: boolean) => Promise<{ ok: boolean }> }) {
  const [value, setValue] = useState(on);
  const [pending, start] = useTransition();
  return (
    <button
      className="switch"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled || pending}
      onClick={() => {
        const next = !value;
        setValue(next);
        start(async () => {
          const res = await onChange(next);
          if (!res.ok) setValue(!next);
        });
      }}
    >
      <span>
        <i />
      </span>
    </button>
  );
}

export function InviteForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className="stack g8"
      action={(fd) =>
        start(async () => {
          const email = String(fd.get('email') ?? '');
          const res = await inviteMember(fd);
          if (res.ok) {
            ref.current?.reset();
            setMsg({ ok: true, text: res.emailed ? `Invite emailed to ${email}. They land in your company with the access set below.` : `Added, but no email went out. Ask them to create an account here with ${email}. Connect your mailbox in Settings to email invites.` });
          } else setMsg({ ok: false, text: res.error });
        })
      }
    >
      <label className="label" htmlFor="invite-email">Invite by email</label>
      <div className="row wrap g8">
        <input id="invite-email" name="email" type="email" className="field" placeholder="name@email.com" style={{ flex: '2 1 220px', width: 'auto' }} required />
        <input name="name" className="field" placeholder="First name" aria-label="First name" style={{ flex: '1 1 140px', width: 'auto' }} />
        <button className="btn primary" disabled={pending}>{pending ? 'Adding…' : 'Send invite'}</button>
      </div>
      <span className={`small ${msg ? (msg.ok ? 'ok' : 'warn') : 'muted'}`} role={msg ? 'status' : undefined}>
        {msg?.text ?? 'New people start with "Add leads and log DMs" only.'}
      </span>
    </form>
  );
}

export function MemberAccess({ id, name, perms }: { id: string; name: string; perms: Record<string, boolean> }) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="stack">
      {PERMS.map((p) => (
        <div key={p.id} className="row between g16" style={{ padding: '13px 0', borderTop: '1px solid var(--line-soft)' }}>
          <div className="stack grow" style={{ gap: 2 }}>
            <span>{p.label}</span>
            <span className="muted small">{p.note}</span>
          </div>
          <Switch on={perms?.[p.id] === true} label={`${p.label} for ${name}`} onChange={(v) => setPerm(id, p.id, v)} />
        </div>
      ))}
      {confirm ? (
        <div className="row wrap g8" style={{ marginTop: 10 }}>
          <button className="btn" disabled={pending} onClick={() => start(async () => void (await removeMember(id)))}>
            {pending ? 'Removing…' : `Yes, remove ${name}`}
          </button>
          <button className="btn quiet" onClick={() => setConfirm(false)}>Keep</button>
        </div>
      ) : (
        <button className="btn quiet" style={{ alignSelf: 'flex-start', marginTop: 6, padding: 0, textDecoration: 'underline' }} onClick={() => setConfirm(true)}>
          Remove from team
        </button>
      )}
    </div>
  );
}

export function FollowUpSettings({ days, skipHolidays, requireApproval, webSearch }: { days: number; skipHolidays: boolean; requireApproval: boolean; webSearch: boolean }) {
  const [value, setValue] = useState(days);
  const [, start] = useTransition();
  const change = (next: number) => {
    const v = Math.min(30, Math.max(1, next));
    setValue(v);
    start(async () => void (await saveSettings({ followup_days: v })));
  };
  const rows = [
    { key: 'skip_holidays' as const, on: skipHolidays, label: 'Wait out public holidays', note: 'A holiday inside the wait adds a day, and nobody comes due on a holiday.' },
    { key: 'require_approval' as const, on: requireApproval, label: 'Assistant emails wait for my approval', note: 'They see "Sending…" until you press Approve on the Overview.' },
    { key: 'web_search' as const, on: webSearch, label: 'Search the web for business insights', note: 'Not available yet. Insights are written from the profile only.' },
  ];
  return (
    <div className="stack">
      <div className="row between g16" style={{ padding: '4px 0 18px' }}>
        <div className="stack grow" style={{ gap: 2 }}>
          <span>Follow up after</span>
          <span className="muted small">Days between the DM and the lead coming due.</span>
        </div>
        <div className="row g4">
          <button className="btn" style={{ width: 44, padding: 0 }} aria-label="One day less" onClick={() => change(value - 1)}>−</button>
          <span className="head num" style={{ minWidth: 74, textAlign: 'center', fontWeight: 600 }}>{value} {value === 1 ? 'day' : 'days'}</span>
          <button className="btn" style={{ width: 44, padding: 0 }} aria-label="One day more" onClick={() => change(value + 1)}>+</button>
        </div>
      </div>
      {rows.map((r) => (
        <div key={r.key} className="row between g16" style={{ padding: '16px 0', borderTop: '1px solid var(--line-soft)' }}>
          <div className="stack grow" style={{ gap: 2 }}>
            <span>{r.label}</span>
            <span className="muted small">{r.note}</span>
          </div>
          <Switch on={r.on} label={r.label} disabled={r.key === 'web_search'} onChange={(v) => saveSettings({ [r.key]: v })} />
        </div>
      ))}
    </div>
  );
}
