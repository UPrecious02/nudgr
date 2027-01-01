'use client';

import { setRemember } from './actions';
import { AWAY_HOURS, REMEMBER_DAYS } from '@/lib/remember';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type Msg = { text: string; ok?: boolean } | null;

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [remember, setRemember2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState<'idle' | 'busy' | 'done' | string>('idle');
  const up = mode === 'up';

  // Arriving from the confirmation link on another device or browser.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get('new')) setMode('up');
    if (query.get('away')) setMsg({ text: 'You were signed out after being away for a while. Sign in again.' });
    if (query.get('confirmed')) {
      setMsg({ text: 'Email confirmed. Sign in to continue.', ok: true });
      window.history.replaceState(null, '', '/login');
    }
  }, []);

  const redirectTo = () => `${window.location.origin}/auth/callback`;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get('password') ?? '');
    const address = email.trim();
    setBusy(true);
    setMsg(null);
    const { createClient } = await import('@/lib/supabase/client');
    const supabase = createClient();
    if (up) {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: {
          emailRedirectTo: redirectTo(),
          data: { name: String(f.get('name') ?? '').trim(), company: String(f.get('company') ?? '').trim() },
        },
      });
      if (error) setMsg({ text: error.message });
      else if (data.user && data.user.identities?.length === 0) {
        // Supabase answers a repeat sign-up with a user that has no identities, and sends no email.
        setMode('in');
        setMsg({ text: 'That email already has an account. Sign in instead.' });
      } else if (!data.session) {
        setSentTo(address);
        setResent('idle');
      } else return router.replace('/overview');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: address, password });
      if (error) {
        const text =
          error.message === 'Invalid login credentials'
            ? 'That email and password do not match.'
            : error.message === 'Email not confirmed'
              ? 'Confirm your email first. Open the link we sent you, then sign in.'
              : error.message;
        setMsg({ text });
      } else {
        await setRemember(remember).catch(() => {});
        return router.replace('/overview');
      }
    }
    setBusy(false);
  }

  async function resend() {
    if (!sentTo) return;
    setResent('busy');
    const { createClient } = await import('@/lib/supabase/client');
    const { error } = await createClient().auth.resend({ type: 'signup', email: sentTo, options: { emailRedirectTo: redirectTo() } });
    setResent(error ? error.message : 'done');
  }

  const wordmark = (
    <Link href="/" className="wordmark" style={{ alignSelf: 'flex-start' }} aria-label="Nudgr home">
      nudgr<i aria-hidden="true" />
    </Link>
  );

  if (sentTo) {
    return (
      <div className="auth">
        {wordmark}
        <main className="rise">
          <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="5" width="18" height="14" rx="3" />
            <path d="M4 8l8 5.5L20 8" />
          </svg>
          <div className="stack g8">
            <h1 style={{ fontSize: 32 }}>Check your email</h1>
            <p className="muted">
              We sent a confirmation link to <span style={{ color: 'var(--text)', overflowWrap: 'anywhere' }}>{sentTo}</span>. Open it to finish creating your account.
            </p>
          </div>
          <div className="stack g8">
            <button
              className="btn primary big full"
              onClick={() => {
                setSentTo(null);
                setMode('in');
                setMsg(null);
                setBusy(false);
              }}
            >
              I&apos;ve confirmed, sign in
            </button>
            <button className="btn quiet full" disabled={resent === 'busy' || resent === 'done'} onClick={resend}>
              {resent === 'busy' ? 'Sending…' : resent === 'done' ? 'Sent again' : 'Send the email again'}
            </button>
            {resent !== 'idle' && resent !== 'busy' && resent !== 'done' && (
              <p role="alert" className="warn small">{resent}</p>
            )}
          </div>
          <p className="muted small" style={{ paddingTop: 20, borderTop: '1px solid var(--line)' }}>
            Nothing after a minute? Look in spam, or{' '}
            <button
              className="btn quiet"
              style={{ minHeight: 0, padding: 0, textDecoration: 'underline', fontSize: 13 }}
              onClick={() => {
                setSentTo(null);
                setBusy(false);
              }}
            >
              use a different email
            </button>
            .
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="auth">
      {wordmark}
      <main>
        <div className="stack g8">
          <h1 style={{ fontSize: 32 }}>{up ? 'Create your account' : 'Sign in'}</h1>
          <p className="muted">{up ? 'One company, your whole pipeline. Invite your team after.' : 'Pick up where your leads left off.'}</p>
        </div>

        <form className="stack g16" onSubmit={submit}>
          {up && (
            <div className="stack g16 rise">
              <label className="stack g4">
                <span className="label">Your name</span>
                <input className="field" name="name" autoComplete="name" required />
              </label>
              <label className="stack g4">
                <span className="label">Company name</span>
                <input className="field" name="company" autoComplete="organization" />
                <span className="muted small">Leave empty if a teammate invited you.</span>
              </label>
            </div>
          )}
          <label className="stack g4">
            <span className="label">Email</span>
            <input className="field" type="email" name="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="stack g4">
            <span className="label">Password</span>
            <input className="field" type="password" name="password" autoComplete={up ? 'new-password' : 'current-password'} minLength={8} required />
          </label>
          {!up && (
            <label className="tick">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember2(e.target.checked)} />
              <span>
                Remember me for {REMEMBER_DAYS} days
                <span className="muted small">Leave it off on a shared device. You are then signed out after {AWAY_HOURS} hours away.</span>
              </span>
            </label>
          )}
          {msg && (
            <p role="alert" className={msg.ok ? 'ok small' : 'warn small'}>
              {msg.text}
            </p>
          )}
          <button className="btn primary big full" disabled={busy}>
            {busy ? 'One moment…' : up ? 'Create account' : 'Sign in'}
          </button>
          <button
            type="button"
            className="btn quiet full"
            onClick={() => {
              setMode(up ? 'in' : 'up');
              setMsg(null);
            }}
          >
            {up ? 'I already have an account' : 'New here? Create an account'}
          </button>
        </form>

        <p className="muted small" style={{ paddingTop: 20, borderTop: '1px solid var(--line)' }}>
          Invited by a teammate? Create an account with the same email they invited. You will land in their company.
        </p>
      </main>
    </div>
  );
}
