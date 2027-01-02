'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { SOURCES, detectPlatform, profileKey } from '@/lib/constants';
import { DmWriter } from '@/components/DmWriter';
import { addLead, checkDuplicate, type Duplicate } from '@/app/(app)/actions';
import { writeInsights } from '@/app/(app)/mail-actions';

type Step = 'start' | 'reading' | 'check' | 'saved';
type Fields = { name: string; handle: string; followers: string; bio: string; website: string; niche: string; email: string };
const EMPTY: Fields = { name: '', handle: '', followers: '', bio: '', website: '', niche: '', email: '' };

/** Shrinks a screenshot to a small JPEG so storage lasts and the AI read is fast. */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1100 / bitmap.height, 760 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the image'))), 'image/jpeg', 0.72));
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function AddProspect({ companyId, web }: { companyId: string; web: boolean }) {
  const [step, setStep] = useState<Step>('start');
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [link, setLink] = useState('');
  const [dup, setDup] = useState<Duplicate | null>(null);
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [unsure, setUnsure] = useState<string[]>([]);
  const [insights, setInsights] = useState<{ does?: string; problems?: string; angle?: string } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ id: string; next: string } | null>(null);
  // "Research this business": on unless it was switched off last time, which is remembered on this device.
  const [research, setResearch] = useState(true);
  const [found, setFound] = useState<'idle' | 'running' | 'done' | string>('idle');
  useEffect(() => {
    try {
      if (window.localStorage.getItem('nudgr_research') === 'off') setResearch(false);
    } catch {
      /* stays on */
    }
  }, []);
  const flipResearch = () => {
    const next = !research;
    setResearch(next);
    try {
      window.localStorage.setItem('nudgr_research', next ? 'on' : 'off');
    } catch {
      /* the choice then lasts for this page only */
    }
  };
  const fileRef = useRef<HTMLInputElement>(null);

  const key = profileKey(link);
  const detected = detectPlatform(link);
  const [picked, setPicked] = useState(''); // a source chosen by hand; it wins over what the link says
  const [pickOpen, setPickOpen] = useState(false);
  const platform = picked || detected;
  const known = platform !== 'Other' || picked === 'Other';
  useEffect(() => { if (!link.trim()) { setPicked(''); setPickOpen(false); } }, [link]); // a new prospect starts from what its own link says
  const who = fields.name.trim() || fields.handle.trim() || 'this prospect';

  // Duplicate check as soon as a full profile link is in the box.
  useEffect(() => {
    setDup(null);
    if (!key) return;
    let live = true;
    const t = setTimeout(async () => {
      const found = await checkDuplicate(link).catch(() => null);
      if (live) setDup(found);
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, link]);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  async function pick(file?: File | null) {
    if (!file) return;
    setNote('');
    try {
      const blob = await compress(file);
      setShot({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setNote('That file is not an image we can read. Try another screenshot.');
    }
  }

  async function read() {
    if (!shot) return;
    setStep('reading');
    setNote('');
    try {
      const res = await fetch('/api/read-screenshot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: await toBase64(shot.blob) }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The screenshot could not be read.');
      setFields({ ...EMPTY, ...data.fields });
      setUnsure(data.unsure ?? []);
      setInsights(data.insights ?? null);
    } catch (err) {
      const why = err instanceof Error ? err.message : 'The screenshot could not be read.';
      setNote(why.includes('by hand') ? why : `${why} Fill in the fields by hand.`);
    }
    setStep('check');
  }

  async function save() {
    setBusy(true);
    setNote('');
    let path: string | null = null;
    if (shot) {
      path = `${companyId}/${crypto.randomUUID()}.jpg`;
      const { createClient } = await import('@/lib/supabase/client');
      const { error } = await createClient().storage.from('screenshots').upload(path, shot.blob, { contentType: 'image/jpeg' });
      if (error) {
        setBusy(false);
        setNote(`The screenshot did not upload: ${error.message}`);
        return;
      }
    }
    const res = await addLead({ profile_url: link, platform, ...fields, screenshot_path: path, insights });
    setBusy(false);
    if (res.ok) {
      setSaved({ id: res.id, next: res.next });
      setStep('saved');
      if (web && research) {
        setFound('running');
        writeInsights(res.id, { research: true })
          .then((r) => setFound(r.ok ? (r.note ?? 'done') : r.error))
          .catch(() => setFound('The research did not finish. Run it from their page.'));
      } else setFound('idle');
    } else {
      if ('duplicate' in res) setDup(res.duplicate);
      setNote(res.error);
    }
  }

  function reset() {
    setStep('start');
    setShot(null);
    setLink('');
    setFields(EMPTY);
    setUnsure([]);
    setInsights(null);
    setNote('');
    setSaved(null);
  }

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setFields((f) => ({ ...f, [k]: e.target.value }));
  const flag = (k: string) => (unsure.includes(k) ? 'field flag' : 'field');
  const hint = (k: string, text: string) => unsure.includes(k) && <span className="warn small">{text}</span>;

  if (step === 'saved' && saved) {
    return (
      <div className="card stack g12 rise" style={{ maxWidth: 560 }}>
        <div className="stack g4">
          <h2 className="ok" style={{ fontSize: 18 }}>Prospect added: {who}</h2>
          <p className="muted">Stage: Cold. Follow-up due {saved.next}.</p>
          <span className={`small ${found === 'done' ? 'ok' : 'muted'}`} role="status">
            {found === 'running' ? 'Researching the business. Stay on this screen for about a minute.' : found === 'done' ? 'Research done. The insights are on their page.' : found === 'idle' ? (web ? 'Not researched. You can run it from their page.' : '') : found}
          </span>
        </div>
        <DmWriter leadId={saved.id} who={who} link={link.trim()} profile={{ ...fields, platform: platform === 'Other' ? '' : platform }} hold />
        <div className="row wrap g12" style={{ paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          <button className="btn primary" onClick={reset}>Add another prospect</button>
          <Link className="btn" href={`/leads/${saved.id}`}>Open their page</Link>
        </div>
      </div>
    );
  }

  const canRead = !!shot && !!key && !dup;
  const canNext = !!key && !dup && !busy && (fields.name.trim() !== '' || fields.handle.trim() !== '');
  const stepLabel = step === 'check' ? 'Step 2 of 2' : 'Step 1 of 2';

  return (
    <div className="stack g24" style={{ maxWidth: 560 }}>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <span className="muted small" style={{ marginBottom: -12 }}>{stepLabel}</span>

      {!shot ? (
        <button
          className="drop"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}
        >
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" />
          </svg>
          <span className="head" style={{ fontSize: 17, fontWeight: 600 }}>Upload the profile screenshot</span>
          <span className="muted small">TikTok, Instagram, X, Facebook or LinkedIn</span>
        </button>
      ) : (
        <div className="row g16">
          <div className="shot" style={{ backgroundImage: `url(${shot.url})` }} role="img" aria-label="Profile screenshot">
            {step === 'reading' && <div className="scan" />}
          </div>
          <div className="stack g4 grow">
            <span className="head" style={{ fontSize: 16, fontWeight: 600 }}>{step === 'reading' ? 'Reading screenshot' : 'Screenshot added'}</span>
            <span className="muted small">Kept on the lead&apos;s page as a record of the profile today.</span>
            <button className="btn" style={{ alignSelf: 'flex-start', marginTop: 6 }} onClick={() => fileRef.current?.click()} disabled={step === 'reading'}>
              Replace
            </button>
          </div>
        </div>
      )}

      <div className="stack g8">
        <label className="label" htmlFor="link">Profile link</label>
        <input id="link" className="field" inputMode="url" placeholder="Paste the profile link" value={link} onChange={(e) => setLink(e.target.value)} autoComplete="off" />
        {key && !dup && (
          <div className="stack rise" style={{ gap: 10 }}>
            <div className="row wrap" style={{ gap: '8px 12px' }}>
              <span className="muted small">Source</span>
              <button type="button" className="source" data-known={known} aria-expanded={pickOpen} onClick={() => setPickOpen(!pickOpen)}>
                <i aria-hidden="true" />
                {known ? platform : 'Choose where they are from'}
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              <span className={`tiny ${known ? 'muted' : 'warn'}`}>{picked ? 'Set by you.' : known ? 'Detected from the link.' : 'Nudgr could not tell from this link.'}</span>
            </div>
            {pickOpen && (
              <div className="row wrap g8 rise" role="listbox" aria-label="Where this lead is from">
                {SOURCES.map((name) => (
                  <button type="button" key={name} className="source-opt" role="option" aria-selected={known && platform === name} onClick={() => { setPicked(name); setPickOpen(false); }}>{name}</button>
                ))}
              </div>
            )}
            <span className="ok small">Nobody has DMed them yet.</span>
          </div>
        )}
        {link.trim() !== '' && !key && <span className="warn small">That does not look like a full profile link.</span>}
        {dup && (
          <div className="notice stack g4 rise" role="alert">
            <strong>You&apos;ve already contacted this lead</strong>
            <span className="small">
              {dup.name} was added{dup.added_by_name ? ` by ${dup.added_by_name}` : ''} on {new Date(dup.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}. Stage: {dup.stage}.
            </span>
            <Link href={`/leads/${dup.id}`} className="small" style={{ color: 'var(--warn)' }}>Open their page</Link>
          </div>
        )}
      </div>

      {step === 'reading' && (
        <div className="stack g12">
          <span className="muted">Reading the name, handle, bio, followers and website…</span>
          <div className="skeleton" style={{ height: 46 }} />
          <div className="skeleton" style={{ height: 46, animationDelay: '120ms' }} />
          <div className="skeleton" style={{ height: 84, animationDelay: '240ms' }} />
        </div>
      )}

      {step === 'check' && (
        <div className="stack g16 rise">
          <h2>Check the details</h2>
          <label className="stack g4"><span className="label">Name</span><input className={flag('name')} value={fields.name} onChange={set('name')} /></label>
          <div className="two">
            <label className="stack g4"><span className="label">Handle</span><input className={flag('handle')} value={fields.handle} onChange={set('handle')} /></label>
            <label className="stack g4"><span className="label">Followers</span><input className={flag('followers')} value={fields.followers} onChange={set('followers')} /></label>
          </div>
          <label className="stack g4"><span className="label">Bio</span><textarea className={flag('bio')} rows={3} value={fields.bio} onChange={set('bio')} /></label>
          <label className="stack g4">
            <span className="label">Website</span>
            <input className={flag('website')} value={fields.website} onChange={set('website')} />
            {hint('website', 'The link may be cut off in the screenshot. Check it.')}
          </label>
          <div className="two">
            <label className="stack g4"><span className="label">Niche</span><input className={flag('niche')} value={fields.niche} onChange={set('niche')} /></label>
            <label className="stack g4"><span className="label">Email, if you have it</span><input className={flag('email')} type="email" value={fields.email} onChange={set('email')} /></label>
          </div>
        </div>
      )}

      {web && (
        <button className="switch-row" role="switch" aria-checked={research} onClick={flipResearch}>
          <span className="stack" style={{ gap: 2, minWidth: 0 }}>
            <span style={{ fontWeight: 500 }}>Research this business</span>
            <span className="muted tiny">{research ? 'Searches the web and reads their site. Uses your credit.' : 'Off. Use this when you have already messaged them.'}</span>
          </span>
          <span className="sw" data-on={research} aria-hidden="true"><i /></span>
        </button>
      )}

      {note && <p role="alert" className="warn small">{note}</p>}

      <div className="stack g4">
        {step === 'check' ? (
          <button className="btn primary big full" disabled={!canNext} onClick={save}>{busy ? 'Saving…' : 'Add prospect'}</button>
        ) : (
          <button className="btn primary big full" disabled={!canRead || step === 'reading'} onClick={read}>{step === 'reading' ? 'Reading…' : 'Read screenshot'}</button>
        )}
        {(step === 'start' || step === 'reading') && (
          <button className="btn quiet full" disabled={!key || !!dup} onClick={() => setStep('check')}>
            Screenshot unclear? Fill in by hand
          </button>
        )}
      </div>
    </div>
  );
}
