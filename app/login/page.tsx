'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const up = mode === 'up';

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get('email') ?? '').trim();
    const password = String(f.get('password') ?? '');
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    if (up) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name: String(f.get('name') ?? '').trim(), company: String(f.get('company') ?? '').trim() } },
      });
      if (error) setMsg({ text: error.message });
      else if (!data.session) setMsg({ text: 'Check your email and open the confirmation link, then sign in.', ok: true });
      else return router.replace('/overview');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg({ text: error.message === 'Invalid login credentials' ? 'That email and password do not match.' : error.message });
      else return router.replace('/overview');
    }
    setBusy(false);
  }

  return (
    <div className="auth">
      <span className="wordmark" style={{ alignSelf: 'flex-start' }}>
        nudgr<i aria-hidden="true" />
      </span>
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
            <input className="field" type="email" name="email" autoComplete="email" required />
          </label>
          <label className="stack g4">
            <span className="label">Password</span>
            <input className="field" type="password" name="password" autoComplete={up ? 'new-password' : 'current-password'} minLength={8} required />
          </label>
          {msg && (
            <p role="alert" className={msg.ok ? 'ok small' : 'warn small'}>
              {msg.text}
            </p>
          )}
          <button className="btn primary big full" disabled={busy}>
            {busy ? 'One moment…' : up ? 'Create account' : 'Sign in'}
          </button>
          <button type="button" className="btn quiet full" onClick={() => { setMode(up ? 'in' : 'up'); setMsg(null); }}>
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
