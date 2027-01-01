'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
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
          try {
            const res = await inviteMember(fd);
            if (res.ok) {
              ref.current?.reset();
              setMsg({ ok: true, text: res.emailed ? `Invite emailed to ${email}. Tap their name below to set what they can do.` : `${email} is added, but the email did not go out. Ask them to create an account here with that address.` });
            } else setMsg({ ok: false, text: res.error });
          } catch {
            setMsg({ ok: false, text: 'That took too long. Refresh the page to see if they were added before trying again.' });
          }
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

export type TeamPerson = { id: string; label: string; email: string; owner: boolean; me: boolean; joined: boolean; allowed: number; perms: Record<string, boolean> };

/** The team as a list that opens one person at a time. The first teammate is open on load, and a new invite opens itself. */
export function PeopleList({ people }: { people: TeamPerson[] }) {
  const members = people.filter((p) => !p.owner);
  const [open, setOpen] = useState<string | null>(members[0]?.id ?? null);
  const known = useRef(members.map((p) => p.id));
  useEffect(() => {
    const ids = members.map((p) => p.id);
    const fresh = ids.find((id) => !known.current.includes(id));
    known.current = ids;
    if (fresh) setOpen(fresh);
    else if (open && !ids.includes(open)) setOpen(null);
  }, [members, open]);

  return (
    <div className="people">
      {people.map((p) => {
        const isOpen = p.id === open;
        const head = (
          <>
            <span className="stack grow" style={{ gap: 2, minWidth: 0 }}>
              <span className="who">{p.label}{p.me ? ' (you)' : ''}</span>
              <span className="muted small" style={{ overflowWrap: 'anywhere' }}>{p.email}{!p.owner && !p.joined ? ' · Invited, not joined yet' : ''}</span>
            </span>
            <span className="muted small" style={{ flex: 'none' }}>{p.owner ? 'Owner. Full access' : `${p.allowed} of ${PERMS.length} allowed`}</span>
          </>
        );
        if (p.owner) return <div key={p.id} className="person"><div className="person-head">{head}</div></div>;
        return (
          <div key={p.id} className="person" data-open={isOpen}>
            <button className="person-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
              {head}
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
            </button>
            <div className="person-body">
              <div>
                <MemberAccess id={p.id} name={p.label} perms={p.perms} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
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

const ZONES = ['Africa/Lagos', 'Africa/Accra', 'Africa/Johannesburg', 'Africa/Nairobi', 'Europe/London', 'Europe/Berlin', 'Asia/Dubai', 'America/New_York', 'America/Chicago', 'America/Toronto', 'America/Los_Angeles'];
const MOVING = [
  { key: 'ramadan' as const, label: 'Ramadan starts' },
  { key: 'fitr' as const, label: 'Sallah (Eid al-Fitr)' },
  { key: 'adha' as const, label: 'Sallah (Eid al-Adha)' },
];

export function FollowUpSettings({ days, skipHolidays, requireApproval, webSearch, timezone, moving, research }: { days: number; skipHolidays: boolean; requireApproval: boolean; webSearch: boolean; timezone: string; moving: { ramadan?: string; fitr?: string; adha?: string }; research: { used: number; cap: number } }) {
  const [value, setValue] = useState(days);
  const [, start] = useTransition();
  const [zone, setZone] = useState(timezone);
  const [zones, setZones] = useState(ZONES.includes(timezone) ? ZONES : [timezone, ...ZONES]);
  const [dates, setDates] = useState(moving);
  const [note, setNote] = useState('');
  // The browser knows every time zone; the short list above is what shows until it has answered.
  useEffect(() => {
    try {
      const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone');
      if (all?.length) setZones(all.includes(timezone) ? all : [timezone, ...all]);
    } catch {
      /* keep the short list */
    }
  }, [timezone]);
  const save = (patch: Parameters<typeof saveSettings>[0]) =>
    start(async () => {
      const r = await saveSettings(patch);
      setNote(r.ok ? 'Saved.' : r.error);
    });
  const change = (next: number) => {
    const v = Math.min(30, Math.max(1, next));
    setValue(v);
    start(async () => void (await saveSettings({ followup_days: v })));
  };
  const rows = [
    { key: 'skip_holidays' as const, on: skipHolidays, label: 'Wait out public holidays', note: 'A holiday inside the wait adds a day, and nobody comes due on a holiday.' },
    { key: 'require_approval' as const, on: requireApproval, label: 'Assistant emails wait for my approval', note: 'They see "Sending…" until you press Approve on the Overview.' },
    { key: 'web_search' as const, on: webSearch, label: 'Research businesses on the web', note: 'Searches the web and reads their site when you add a prospect or press Research now. Uses your AI credit.' },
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
          <Switch on={r.on} label={r.label} onChange={(v) => saveSettings({ [r.key]: v })} />
        </div>
      ))}
      {webSearch && (
        <div className="stack g12" style={{ padding: '20px 0', borderTop: '1px solid var(--line-soft)' }}>
          <label className="stack" style={{ gap: 6 }}>
            <span>Web searches allowed each month</span>
            <span className="muted small">Used this month: {research.used} of {research.cap}. Each researched prospect uses up to 3. When the limit is reached, insights are written from the profile only until next month.</span>
            <input className="field num" type="number" min={0} max={20000} step={50} defaultValue={research.cap} style={{ maxWidth: 160 }} onBlur={(e) => save({ research_cap: Number(e.target.value) })} />
          </label>
        </div>
      )}
      <div className="stack g12" style={{ padding: '20px 0', borderTop: '1px solid var(--line-soft)' }}>
        <label className="stack" style={{ gap: 6 }}>
          <span>Company time zone</span>
          <span className="muted small">Decides what counts as today for everyone on your team. Greetings use each person&apos;s own clock.</span>
          <select className="field" value={zone} onChange={(e) => { setZone(e.target.value); save({ timezone: e.target.value }); }}>
            {zones.map((z) => (
              <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="stack g12" style={{ padding: '20px 0 4px', borderTop: '1px solid var(--line-soft)' }}>
        <div className="stack" style={{ gap: 2 }}>
          <span>Holidays that move</span>
          <span className="muted small">These follow the moon sighting, so set them each year. Nudgr greets your team on the day. New Year, Valentine&apos;s, Easter, Workers&apos; Day, Children&apos;s Day, Democracy Day, Independence Day and Christmas are already in.</span>
        </div>
        {MOVING.map((m) => (
          <label key={m.key} className="row between wrap g12">
            <span className="label" style={{ flex: '1 1 160px' }}>{m.label}</span>
            <input
              type="date"
              className="field"
              style={{ flex: '1 1 180px', width: 'auto' }}
              value={dates[m.key] ?? ''}
              onChange={(e) => {
                const next = { ...dates, [m.key]: e.target.value || undefined };
                setDates(next);
                save({ moving: next });
              }}
            />
          </label>
        ))}
        <span className="muted small" role="status" style={{ minHeight: 20 }}>{note}</span>
      </div>
    </div>
  );
}
