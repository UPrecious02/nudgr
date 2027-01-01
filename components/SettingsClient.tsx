'use client';

import { useRef, useState, useTransition } from 'react';
import { deleteTemplate, disconnectMailbox, importTikTok, saveMailbox, saveTemplate, sendTestEmail } from '@/app/(app)/mail-actions';
import { parseTikTok, type Chat } from '@/lib/tiktok';
import { saveDmSettings } from '@/app/(app)/dm-actions';

type Note = { text: string; ok: boolean } | null;
const Line = ({ note }: { note: Note }) => (note ? <span className={`small ${note.ok ? 'ok' : 'warn'}`} role={note.ok ? 'status' : 'alert'}>{note.text}</span> : null);

export type MailView = { host: string; port: number; user: string; from_name: string; signature: string; bcc: boolean } | null;

export function MailboxForm({ mail, keyReady, defaultName }: { mail: MailView; keyReady: boolean; defaultName: string }) {
  const [note, setNote] = useState<Note>(null);
  const [pending, start] = useTransition();
  const [testing, startTest] = useTransition();
  const passRef = useRef<HTMLInputElement>(null);

  return (
    <form
      className="stack g16"
      action={(fd) =>
        start(async () => {
          const res = await saveMailbox(fd);
          setNote(res.ok ? { ok: true, text: res.note } : { ok: false, text: res.error });
          if (passRef.current) passRef.current.value = '';
        })
      }
    >
      {!keyReady && (
        <p className="notice small">
          <strong>One step first.</strong> Add a variable called MAIL_SECRET in Vercel (Settings &gt; Environment Variables) with a long random value, then redeploy. It locks your mailbox password before it is stored.
        </p>
      )}
      <p className="muted">{mail ? `Connected as ${mail.user}. Follow-up emails go out from this mailbox.` : 'Connect the mailbox your follow-up emails should come from.'}</p>
      <div className="two">
        <label className="stack g4"><span className="label">Mail server</span><input className="field" name="host" placeholder="mail.yourdomain.com" defaultValue={mail?.host ?? ''} autoComplete="off" required /></label>
        <label className="stack g4">
          <span className="label">Port</span>
          <select className="field" name="port" defaultValue={String(mail?.port ?? 465)}>
            <option value="465">465 (SSL)</option>
            <option value="587">587 (STARTTLS)</option>
          </select>
        </label>
      </div>
      <label className="stack g4"><span className="label">Email address</span><input className="field" type="email" name="user" placeholder="you@yourdomain.com" defaultValue={mail?.user ?? ''} autoComplete="off" required /></label>
      <label className="stack g4">
        <span className="label">Mailbox password</span>
        <input ref={passRef} className="field" type="password" name="password" autoComplete="new-password" placeholder={mail ? 'Saved. Leave empty to keep it' : ''} required={!mail} />
        <span className="muted small">Stored encrypted. It is never shown again, not even to you.</span>
      </label>
      <label className="stack g4"><span className="label">Name people see</span><input className="field" name="from_name" defaultValue={mail?.from_name ?? defaultName} /></label>
      <label className="stack g4">
        <span className="label">Signature</span>
        <textarea className="field" name="signature" rows={4} placeholder={'Your name\nyourwebsite.com\nlinkedin.com/in/you'} defaultValue={mail?.signature ?? defaultName} />
        <span className="muted small">Added under every email. Plain text.</span>
      </label>
      <label className="row g12" style={{ minHeight: 44 }}>
        <input type="checkbox" name="bcc" defaultChecked={mail?.bcc ?? false} style={{ width: 20, height: 20, accentColor: 'var(--accent)' }} />
        <span>Send me a copy of every email</span>
      </label>
      <div className="row wrap g8">
        <button className="btn primary" disabled={pending || !keyReady}>{pending ? 'Checking…' : mail ? 'Save mailbox' : 'Connect mailbox'}</button>
        {mail && (
          <button
            type="button"
            className="btn"
            disabled={testing}
            onClick={() => startTest(async () => { const res = await sendTestEmail(); setNote(res.ok ? { ok: true, text: res.note } : { ok: false, text: res.error }); })}
          >
            {testing ? 'Sending…' : 'Send me a test email'}
          </button>
        )}
        {mail && (
          <button type="button" className="btn quiet" onClick={() => start(async () => { const res = await disconnectMailbox(); setNote(res.ok ? { ok: true, text: 'Mailbox disconnected and the password deleted.' } : { ok: false, text: res.error }); })}>
            Disconnect
          </button>
        )}
      </div>
      <Line note={note} />
    </form>
  );
}

export type TemplateView = { id: string; name: string; subject: string; body: string };

function TemplateForm({ t, onDone }: { t: TemplateView | null; onDone?: () => void }) {
  const [note, setNote] = useState<Note>(null);
  const [pending, start] = useTransition();
  const [sure, setSure] = useState(false);
  return (
    <form
      className="stack g12"
      style={{ padding: '18px 0', borderTop: '1px solid var(--line)' }}
      onChange={() => note && setNote(null)}
      action={(fd) =>
        start(async () => {
          const res = await saveTemplate(fd);
          setNote(res.ok ? { ok: true, text: 'Saved' } : { ok: false, text: res.error });
          if (res.ok) onDone?.();
        })
      }
    >
      {t && <input type="hidden" name="id" value={t.id} />}
      <label className="stack g4"><span className="label">Name</span><input className="field" name="name" defaultValue={t?.name ?? ''} required /></label>
      <label className="stack g4"><span className="label">Subject</span><input className="field" name="subject" defaultValue={t?.subject ?? ''} required /></label>
      <label className="stack g4"><span className="label">Message</span><textarea className="field" name="body" rows={8} defaultValue={t?.body ?? ''} required /></label>
      <div className="row wrap g8">
        <button className="btn" disabled={pending}>{pending ? 'Saving…' : t ? 'Save template' : 'Add template'}</button>
        {t && !sure && <button type="button" className="btn quiet" onClick={() => setSure(true)}>Delete</button>}
        {t && sure && (
          <button type="button" className="btn quiet warn" disabled={pending} onClick={() => start(async () => { const res = await deleteTemplate(t.id); if (!res.ok) setNote({ ok: false, text: res.error }); })}>
            Yes, delete it
          </button>
        )}
        <Line note={note} />
      </div>
    </form>
  );
}

export function TemplatesEditor({ templates }: { templates: TemplateView[] }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="stack">
      <p className="muted" style={{ paddingBottom: 16 }}>
        Nudgr fills these in for each lead: {'{{first_name}}'}, {'{{business_name}}'} and {'{{platform}}'}. Your signature is added underneath.
      </p>
      {templates.map((t) => <TemplateForm key={t.id} t={t} />)}
      {adding ? <TemplateForm t={null} onDone={() => setAdding(false)} /> : <button className="btn" style={{ alignSelf: 'flex-start', marginTop: 8 }} onClick={() => setAdding(true)}>New template</button>}
    </div>
  );
}

export function TikTokImport() {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const [me, setMe] = useState('');
  const [perDay, setPerDay] = useState(20);
  const [note, setNote] = useState<Note>(null);
  const [pending, start] = useTransition();
  const data = useRef<unknown>(null);

  const load = (json: unknown, hint = '') => {
    const out = parseTikTok(json, hint);
    setMe(out.me);
    setChats(out.chats);
    setOff(Object.fromEntries(out.chats.filter((c) => c.long).map((c) => [c.handle, true]))); // long chats start unticked
    setNote(out.chats.length === 0 ? { ok: false, text: out.found === 0 ? 'No direct messages were found in that file. Request the export in JSON format and include Direct Messages.' : 'Conversations were found, but none where you wrote. Check your username below.' } : null);
  };

  async function pick(file?: File | null) {
    if (!file) return;
    setNote(null);
    try {
      data.current = JSON.parse(await file.text());
      load(data.current);
    } catch {
      setChats(null);
      setNote({ ok: false, text: 'That file could not be read. Unzip the download and choose the .json file inside.' });
    }
  }

  const chosen = (chats ?? []).filter((c) => !off[c.handle]);
  const replied = chosen.filter((c) => c.replied).length;
  const longs = (chats ?? []).filter((c) => c.long).length;
  const days = Math.max(1, Math.ceil((chosen.length - replied) / perDay));

  return (
    <div className="stack g16">
      <p className="muted">
        Bring in the DMs you already sent. In TikTok open Settings &gt; Account &gt; Download your data, choose JSON and request it. When it is ready, unzip it and choose the .json file here. The file is read on this device and only the conversations you tick are saved.
      </p>
      <input type="file" accept=".json,application/json" className="field" aria-label="TikTok data file" onChange={(e) => pick(e.target.files?.[0])} />
      <Line note={note} />

      {chats && chats.length > 0 && (
        <div className="stack g16 rise">
          <div className="two">
            <label className="stack g4">
              <span className="label">Your TikTok username</span>
              <input className="field" value={me} onChange={(e) => setMe(e.target.value)} onBlur={() => data.current && load(data.current, me)} />
            </label>
            <label className="stack g4">
              <span className="label">Follow-ups per day</span>
              <input className="field num" type="number" min={1} max={200} value={perDay} onChange={(e) => setPerDay(Math.min(200, Math.max(1, Number(e.target.value) || 1)))} />
            </label>
          </div>
          <p>
            {chosen.length} {chosen.length === 1 ? 'conversation' : 'conversations'} chosen: {chosen.length - replied} with no answer, {replied} who replied.{' '}
            <span className="muted">People who replied come due today. The rest are spread over {days} {days === 1 ? 'day' : 'days'}, oldest DM first.</span>
          </p>
          {longs > 0 && (
            <p className="muted small">
              {longs} long back-and-forth {longs === 1 ? 'chat looks' : 'chats look'} like {longs === 1 ? 'a friend' : 'friends'}, so {longs === 1 ? 'it starts' : 'they start'} unticked. Tick any that are prospects.
            </p>
          )}
          <div className="picklist">
            {chats.map((c) => (
              <label key={c.handle} className="row g12">
                <input type="checkbox" checked={!off[c.handle]} onChange={(e) => setOff((o) => ({ ...o, [c.handle]: !e.target.checked }))} style={{ width: 18, height: 18, accentColor: 'var(--accent)', flex: 'none' }} />
                <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>@{c.handle}</span>
                <span className={`small ${c.long ? 'warn' : c.replied ? 'ok' : 'muted'}`}>{c.long ? 'Long chat' : c.replied ? 'Replied' : 'No answer'}</span>
                <span className="muted small num">{new Date(c.dmAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
              </label>
            ))}
          </div>
          <button
            className="btn primary"
            style={{ alignSelf: 'flex-start' }}
            disabled={pending || chosen.length === 0}
            onClick={() =>
              start(async () => {
                let added = 0;
                let skipped = 0;
                for (let i = 0; i < chosen.length; i += 400) {
                  const res = await importTikTok(chosen.slice(i, i + 400), perDay);
                  if (!res.ok) return setNote({ ok: false, text: res.error });
                  added += res.added;
                  skipped += res.skipped;
                }
                setChats(null);
                setNote({ ok: true, text: `Imported ${added} ${added === 1 ? 'lead' : 'leads'}.${skipped ? ` Skipped ${skipped} already in Nudgr.` : ''}` });
              })
            }
          >
            {pending ? 'Importing…' : `Import ${chosen.length} ${chosen.length === 1 ? 'lead' : 'leads'}`}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- DM writer ---------- */

type DmView = { intro: string; offer: string; rules: string; examples: { profile: string; dm: string }[] };

export function DmWriterForm({ dm, approaches }: { dm: DmView; approaches: { name: string; when: string }[] }) {
  const [intro, setIntro] = useState(dm.intro);
  const [offer, setOffer] = useState(dm.offer);
  const [rules, setRules] = useState(dm.rules);
  const [examples, setExamples] = useState(dm.examples);
  const [adding, setAdding] = useState(dm.examples.length === 0);
  const [draft, setDraft] = useState({ profile: '', dm: '' });
  const [note, setNote] = useState<Note>(null);
  const [pending, start] = useTransition();

  const save = (list = examples) =>
    start(async () => {
      const res = await saveDmSettings({ intro, offer, rules, examples: list });
      setNote(res.ok ? { ok: true, text: 'Saved' } : { ok: false, text: res.error });
    });
  const addExample = () => {
    if (!draft.dm.trim()) return setNote({ ok: false, text: 'Paste the DM first.' });
    const list = [...examples, { profile: draft.profile.trim(), dm: draft.dm.trim() }].slice(0, 12);
    setExamples(list);
    setDraft({ profile: '', dm: '' });
    setAdding(false);
    save(list);
  };

  return (
    <div className="stack" style={{ gap: 28 }} onChange={() => note && setNote(null)}>
      <div className="stack" style={{ gap: 6 }}>
        <h2>How Nudgr writes your DMs</h2>
        <p className="muted small" style={{ lineHeight: 1.5 }}>It reads the profile, picks the approach and the length that fit that person, and writes one DM in your voice. You send it yourself.</p>
      </div>

      <div className="row wrap" style={{ gap: 14, alignItems: 'flex-start' }}>
        <label className="stack" style={{ flex: '1 1 160px', gap: 6 }}><span className="label">Introduce me as</span><input className="field" value={intro} onChange={(e) => setIntro(e.target.value)} /></label>
        <label className="stack" style={{ flex: '3 1 280px', gap: 6 }}><span className="label">What I offer</span><input className="field" value={offer} onChange={(e) => setOffer(e.target.value)} /></label>
      </div>

      <div className="stack">
        <h3 className="head" style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 600 }}>When each approach is used</h3>
        {approaches.map((a) => (
          <div key={a.name} className="row wrap small" style={{ gap: '2px 20px', padding: '13px 0', borderTop: '1px solid var(--line-soft)', alignItems: 'flex-start' }}>
            <span style={{ flex: '1 1 190px', fontWeight: 500, fontSize: 14 }}>{a.name}</span>
            <span className="muted" style={{ flex: '2 1 260px', fontSize: 14 }}>{a.when}</span>
          </div>
        ))}
      </div>

      <label className="stack" style={{ gap: 6 }}>
        <span className="head" style={{ fontSize: 14, fontWeight: 600 }}>Rules it follows</span>
        <textarea className="field" rows={12} value={rules} onChange={(e) => setRules(e.target.value)} style={{ fontSize: 15, lineHeight: 1.6 }} />
        <span className="muted small">One rule per line, in your own words.</span>
      </label>

      <div className="stack" style={{ gap: 10 }}>
        <div className="stack g4">
          <h3 className="head" style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>DMs that got replies</h3>
          <span className="muted small" style={{ lineHeight: 1.45 }}>Nudgr learns your voice from these and from every lead that replies. It never copies them. Say who each one was for, so it learns how you get from a profile to a message.</span>
        </div>
        {examples.map((x, i) => (
          <div key={i} className="row between g12" style={{ alignItems: 'flex-start', padding: '14px 16px', borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--line)' }}>
            <div className="stack g4" style={{ minWidth: 0 }}>
              <span className="muted small">{x.profile || 'Profile not recorded'}</span>
              <span className="small" style={{ fontSize: 14, lineHeight: 1.5 }}>{x.dm.length > 140 ? `${x.dm.slice(0, 140)}…` : x.dm}</span>
            </div>
            <button className="btn quiet" aria-label={`Remove example ${i + 1}`} style={{ textDecoration: 'underline', textUnderlineOffset: 3, fontSize: 13 }} onClick={() => { const list = examples.filter((_, k) => k !== i); setExamples(list); save(list); }}>
              Remove
            </button>
          </div>
        ))}
        {adding ? (
          <div className="stack g12 rise" style={{ padding: 16, borderRadius: 10, border: '1px solid var(--field)' }}>
            <label className="stack" style={{ gap: 6 }}><span className="label">Who it was for</span><input className="field" value={draft.profile} onChange={(e) => setDraft({ ...draft, profile: e.target.value })} placeholder="e.g. Fitness coach on TikTok, 40K followers, posts client transformations" /></label>
            <label className="stack" style={{ gap: 6 }}><span className="label">The DM you sent</span><textarea className="field" rows={7} value={draft.dm} onChange={(e) => setDraft({ ...draft, dm: e.target.value })} /></label>
            <div className="row wrap g8">
              <button className="btn" disabled={pending} onClick={addExample}>Add example</button>
              {examples.length > 0 && <button className="btn quiet" onClick={() => setAdding(false)}>Cancel</button>}
            </div>
          </div>
        ) : (
          examples.length < 12 && <button className="btn" style={{ alignSelf: 'flex-start', borderStyle: 'dashed', color: 'var(--muted)' }} onClick={() => setAdding(true)}>Add a DM that worked</button>
        )}
      </div>

      <div className="row wrap g12">
        <button className="btn primary" disabled={pending} onClick={() => save()}>{pending ? 'Saving…' : 'Save'}</button>
        <Line note={note} />
      </div>
    </div>
  );
}
