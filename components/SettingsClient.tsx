'use client';

import { useRef, useState, useTransition } from 'react';
import { deleteTemplate, disconnectMailbox, importTikTok, saveMailbox, saveTemplate, sendTestEmail } from '@/app/(app)/mail-actions';
import { parseTikTok, type Chat } from '@/lib/tiktok';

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
    setOff({});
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
  const days = Math.max(1, Math.ceil((chosen.length - replied) / perDay));

  return (
    <div className="stack g16">
      <p className="muted">
        Bring in the DMs you already sent. In TikTok open Settings &gt; Account &gt; Download your data, choose JSON and request it. When it is ready, unzip it and choose the .json file here. The file is read on this device and only the list below is saved.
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
          <div className="picklist">
            {chats.map((c) => (
              <label key={c.handle} className="row g12">
                <input type="checkbox" checked={!off[c.handle]} onChange={(e) => setOff((o) => ({ ...o, [c.handle]: !e.target.checked }))} style={{ width: 18, height: 18, accentColor: 'var(--accent)', flex: 'none' }} />
                <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>@{c.handle}</span>
                <span className={`small ${c.replied ? 'ok' : 'muted'}`}>{c.replied ? 'Replied' : 'No answer'}</span>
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
