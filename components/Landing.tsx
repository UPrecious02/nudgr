'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import '@/app/landing.css';

const LEADS = [
  { id: 1, name: 'Coach Dre', next: 'Ask what he thought of the demo', due: '2 days late', late: true },
  { id: 2, name: 'Maya Okoro', next: 'Send the demo link', due: 'Today', late: false },
  { id: 3, name: 'Bloom Skin Clinic', next: 'Send the follow-up email', due: 'Today', late: false },
];
const PERMS: [string, string][] = [
  ['add', 'Add leads and log DMs'],
  ['mail', 'Send emails'],
  ['approve', 'Emails wait for my approval'],
];
const FAQS: [string, string][] = [
  ['Does Nudgr log in to my TikTok or Instagram?', 'No. It never opens those sites or touches your account, so there is nothing to get you flagged. You add a lead with a screenshot and its profile link.'],
  ['Will the emails look automated?', 'No. They go out through your own mailbox as plain text, with your name at the bottom. No logo and no banner. You can edit every word first.'],
  ['Which platforms does it work with?', 'TikTok, Instagram, X, Facebook and LinkedIn. Each lead is labelled with the platform you found them on.'],
  ['Can someone else do the outreach for me?', 'Yes. Invite them, choose what they can see and do, and keep approval of every email they write.'],
];
const TRACK = ['Cold', 'Replied', 'Demo requested', 'Demo sent', 'Liked demo', 'Client'];
const DEMO = new Set([17, 52, 88, 131, 176]);
const REPLY = new Set([9, 40, 71, 113, 159]);
const DOTS = Array.from({ length: 200 }, (_, k) => (DEMO.has(k) ? 'demo' : REPLY.has(k) ? 'reply' : ''));

const Check = ({ size = 14, w = 2.8 }: { size?: number; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export function Landing({ photo }: { photo: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const still = useRef(false);
  const fine = useRef(true);
  const [ph, setPh] = useState(0);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [sw, setSw] = useState<Record<string, boolean>>({ add: true, mail: true, approve: true });
  const [faq, setFaq] = useState(0);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let timer: ReturnType<typeof setInterval> | undefined;
    let io: IntersectionObserver | undefined;

    const stop = () => {
      clearInterval(timer);
      io?.disconnect();
      io = undefined;
      el.classList.remove('js-motion');
    };
    const sync = () => {
      stop();
      still.current = mq.matches;
      fine.current = pointer.matches;
      if (mq.matches) return setPh(4); // a still page: the story's last frame
      timer = setInterval(() => setPh((p) => (p + 1) % 6), 1700);
      // Sections play in when they enter the view and reset once they have fully left, so they replay on every pass.
      io = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (e.intersectionRatio >= 0.2) e.target.setAttribute('data-in', '');
            else if (!e.isIntersecting) e.target.removeAttribute('data-in');
          }),
        { threshold: [0, 0.2] },
      );
      el.classList.add('js-motion');
      el.querySelectorAll('[data-reveal]').forEach((n) => io!.observe(n));
    };
    sync();
    mq.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
      stop();
    };
  }, []);

  const replied = ph >= 4;
  const sheet = ph === 2 || ph === 3;
  const live = () => !still.current && fine.current;
  const glow = (e: React.MouseEvent<HTMLElement>, reach: number, bias: number) => {
    const r = e.currentTarget.getBoundingClientRect();
    const g = e.currentTarget.querySelector<HTMLElement>('.cursor-glow');
    if (g) g.style.transform = `translate3d(${((e.clientX - r.left) / r.width - bias) * r.width * reach}px,${((e.clientY - r.top) / r.height - 0.5) * r.height * reach}px,0)`;
  };
  const pull = (e: React.MouseEvent<HTMLElement>) => {
    if (!live()) return;
    glow(e, 0.5, 0.5);
    const b = e.currentTarget.querySelector<HTMLElement>('.mag');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    b.style.transform = Math.hypot(dx, dy) < 260 ? `translate3d(${(dx * 0.22).toFixed(1)}px,${(dy * 0.3).toFixed(1)}px,0)` : 'translate3d(0,0,0)';
  };
  const release = (e: React.MouseEvent<HTMLElement>) => {
    const b = e.currentTarget.querySelector<HTMLElement>('.mag');
    if (b) b.style.transform = 'translate3d(0,0,0)';
  };
  const d = (ms: number) => ({ transitionDelay: `${ms}ms` });

  return (
    <div className="lp" ref={root}>
      <div className="bg" aria-hidden="true"><i /><i /></div>

      <header className="w">
        <Link href="/" className="mark m">nudgr<i aria-hidden="true" /></Link>
        <nav aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#about">About</a>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>

      <main>
        <section className="w hero" onMouseMove={(e) => live() && glow(e, 0.4, 0.7)}>
          <div className="cursor-glow" aria-hidden="true" style={{ right: '12%', top: '50%', width: 380, height: 380, marginTop: -190, opacity: 0.15 }} />
          <div className="hero-copy">
            <h1>Stop losing clients in your DMs.</h1>
            <p className="lede">For freelancers and small agencies. Every prospect, conversation and follow-up in one place, so you know who to contact and when.</p>
            <div className="hero-cta">
              <Link href="/login?new=1" className="cta press m">Start managing your leads</Link>
              <span>Less chasing. More closing.</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="phone" role="img" aria-label="A cold DM goes unread, a follow-up email is sent, and the prospect replies">
              <div className="phone-top">
                <div className="avatar" />
                <div className="who"><b>Coach Dre</b>TikTok</div>
                <div className="chips">
                  <span className="chip ios m" style={{ opacity: replied ? 0 : 1, transform: replied ? 'translateY(-8px)' : 'none' }}>Cold</span>
                  <span className="chip on ios m" style={{ opacity: replied ? 1 : 0, transform: replied ? 'none' : 'translateY(8px)' }}>Replied</span>
                </div>
              </div>
              <div className="thread">
                <div className="bubble me">Hey Dre, I mocked up a site for your coaching. Want to see it?</div>
                <div className="status">
                  <span className={`ios ${ph === 0 ? '' : 'off'}`}>Delivered</span>
                  <span className={`ios ${ph >= 1 ? '' : 'off'}`}>3 days. Still unread.</span>
                </div>
                <div className="bubble them ios" style={{ opacity: replied ? 1 : 0, transform: replied ? 'none' : 'translateY(14px) scale(.9)' }}>Just saw your email. Sure, send it over.</div>
              </div>
              <div className="mail-sheet ios" style={{ transform: sheet ? 'none' : 'translateY(105%)' }}>
                <div className="grab" />
                <b>Follow-up email</b>
                <span>Hi Dre, I sent you a DM on TikTok a few days ago. Sending it here too in case it got buried.</span>
                <div className={`sendbar m ${ph === 3 ? 'sent' : ''}`}>
                  <span className={`ios ${ph === 3 ? 'off' : ''}`}>Sending from your mailbox…</span>
                  <span className={`ios ${ph === 3 ? '' : 'off'}`}><Check size={15} w={2.6} />Sent</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="w sec problem" data-reveal>
          <h2 className="h2 rv" style={{ maxWidth: '16ch' }}>Most cold DMs are never opened.</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="sent200" aria-hidden="true">
              {DOTS.map((kind, k) => <i key={k} className={`dot ${kind}`} style={d(k * 4)} />)}
            </div>
            <div className="legend rv" style={d(500)}>
              <span><i aria-hidden="true" />200 DMs I sent in three weeks</span>
              <span><i aria-hidden="true" style={{ background: '#f4f1eb' }} />10 replies</span>
              <span><i aria-hidden="true" style={{ background: '#a51f2b' }} />5 of them asked for a demo</span>
            </div>
          </div>
          <div className="truths">
            <p className="rv" style={d(120)}>There is no second way to reach them.</p>
            <p className="rv" style={d(190)}>Your leads live in an inbox and in your head.</p>
            <p className="rv" style={d(250)}>Nobody knows who is due a follow-up.</p>
          </div>
        </section>

        <section id="how" className="w sec moves">
          <h2 className="h2" data-reveal><span className="rv" style={{ display: 'block' }}>Three moves, every day.</span></h2>

          <div className="mv" data-reveal>
            <div className="mv-copy rv">
              <span className="m">1</span>
              <h3>Screenshot the profile</h3>
              <p className="sub">Upload one screenshot and paste the link. Nudgr reads the name, handle, bio and followers, and stops you messaging the same person twice.</p>
            </div>
            <div className="panel scan-demo rv" style={d(110)}>
              <div className="mini" aria-hidden="true">
                <div className="avatar" style={{ width: 24, height: 24 }} />
                <b style={{ width: 40, background: '#6f6f6f' }} /><b style={{ width: 28 }} /><b style={{ width: 50, marginTop: 10 }} /><b style={{ width: 44 }} /><b style={{ width: 30, background: '#6b1820' }} />
                <div className="scanline" />
              </div>
              <div className="read">
                <span className="cl" style={d(380)}>Coach Dre</span>
                <span className="cl" style={d(520)}>@liftwithdre · 18.4K followers</span>
                <span className="cl" style={d(680)}>TikTok profile. Nobody has DMed them yet.</span>
              </div>
            </div>
          </div>

          <div className="mv flip" data-reveal>
            <div className="mv-copy rv">
              <span className="m">2</span>
              <h3>Open Today</h3>
              <p className="sub">Every lead has a stage and a next-contact date. Today lists who is due, oldest first. Tick them off as you go. Try it.</p>
            </div>
            <div className="panel today rv" style={d(110)}>
              {LEADS.map((l) => {
                const isDone = !!done[l.id];
                return (
                  <div className="trow" key={l.id} data-done={isDone}>
                    <span><b>{l.name}</b>{l.next}</span>
                    <span className={`due ${l.late ? 'late' : ''}`}>{isDone ? 'Done' : l.due}</span>
                    <button className="tick" aria-label={`${isDone ? 'Undo ' : 'Mark done: '}${l.name}`} aria-pressed={isDone} onClick={() => setDone((m) => ({ ...m, [l.id]: !isDone }))}>
                      <span><Check size={13} w={3} /></span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mv" data-reveal>
            <div className="mv-copy rv">
              <span className="m">3</span>
              <h3>Follow up by email</h3>
              <p className="sub">When the DM goes unread, send a short email from your own mailbox that says you also sent a DM. Plain text and your name, one lead at a time.</p>
            </div>
            <div className="panel letter rv" style={d(110)}>
              <div className="head">
                <span><i>To </i>dre@liftwithdre.com</span>
                <span><i>Subject </i>I sent you a message on TikTok</span>
              </div>
              <span>Hi Dre,</span>
              <span>I sent you a DM on TikTok a few days ago. Sending it here too in case it got buried.</span>
              <span>Would you be open to seeing the idea I put together for your site?</span>
              <div className="foot">
                <span>Written by your assistant</span>
                <button className="approve" data-ok={ok} aria-label={ok ? 'Sent. Press to reset' : 'Approve'} onClick={() => setOk(!ok)}>
                  <span className={`ios ${ok ? 'off' : ''}`}>Approve</span>
                  <span className={`ios ${ok ? '' : 'off'}`}><Check />Sent</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="w sec team" data-reveal>
          <div className="team-copy rv">
            <h2 className="h2">Hand off the DMs. Keep the send button.</h2>
            <p className="sub">Invite an assistant and choose what they can do. They add leads from a phone in seconds. Their emails wait for one tap from you.</p>
          </div>
          <div className="perms">
            {PERMS.map(([id, label], k) => (
              <div className="perm rv" key={id} data-on={!!sw[id]} style={d(120 + k * 70)}>
                <span>{label}</span>
                <button className="sw" role="switch" aria-checked={!!sw[id]} aria-label={label} onClick={() => setSw((m) => ({ ...m, [id]: !m[id] }))}><span><i /></span></button>
              </div>
            ))}
          </div>
        </section>

        <section id="about" className="w sec about" data-reveal>
          <div className="portrait cu">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src="/precious.jpg" alt="Precious Triumph" loading="lazy" /> : <div className="mono" aria-hidden="true">PT</div>}
          </div>
          <div className="about-copy">
            <h2 className="h2 rv" style={d(100)}>Built by a freelancer who needed it.</h2>
            <p className="rv" style={d(170)}>I&apos;m Precious Triumph, a web developer in Lagos. In seven years I&apos;ve built more than 100 websites and web apps, and I win most of my clients with cold DMs.</p>
            <p className="rv" style={d(230)}>Those 200 dots further up are mine. Most people never opened the message, and I couldn&apos;t tell who was due a follow-up. So I built Nudgr for my own outreach, and I use it every day.</p>
            <div className="links rv" style={d(290)}>
              <a href="https://precioustriumph.com">
                See my work at precioustriumph.com
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M9 7h8v8" /></svg>
              </a>
              <a href="https://www.linkedin.com/in/precious-triumph">LinkedIn</a>
            </div>
          </div>
        </section>

        <section className="w sec faq" data-reveal>
          <h2 className="h2 rv">Before you ask</h2>
          {FAQS.map(([q, a], k) => (
            <div className="qa rv" key={q} style={d(80 + k * 60)}>
              <button className="q" aria-expanded={k === faq} onClick={() => setFaq(k)}>
                {q}
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
              </button>
              <div className="a" data-open={k === faq}><div><p>{a}</p></div></div>
            </div>
          ))}
        </section>

        <section className="w close" data-reveal onMouseMove={pull} onMouseLeave={release}>
          <div className="cursor-glow" aria-hidden="true" style={{ left: '50%', top: '50%', width: 420, height: 420, margin: '-210px 0 0 -210px', opacity: 0.16 }} />
          <h2 className="rv">Don&apos;t lose the lead.</h2>
          <div className="track rv" role="img" aria-label="A lead moving stage by stage from Cold to Client" style={d(70)}>
            {TRACK.map((name, k) => <span key={name} className="m" data-s={k === ph ? 'now' : k < ph ? 'past' : 'next'}>{name}</span>)}
          </div>
          <div className="rv" style={d(140)}>
            <Link href="/login?new=1" className="cta mag m">Start managing your leads</Link>
          </div>
        </section>
      </main>

      <footer className="w">
        <span>nudgr by <a href="https://precioustriumph.com">Precious Triumph</a>, PT Digital Studio</span>
        <Link href="/login">Sign in</Link>
      </footer>
    </div>
  );
}
