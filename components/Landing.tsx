'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import '@/app/landing.css';

const LEADS = [
  { id: 1, name: 'Coach Dre', next: 'DM unread. Send the follow-up email' },
  { id: 2, name: 'Maya Okoro', next: 'Send the demo link' },
  { id: 3, name: 'Bloom Skin Clinic', next: 'Send the price and next steps' },
];
const STEPS: [string, string][] = [
  ['Screenshot the profile', 'Upload one screenshot and paste the link. Nudgr reads the name, handle, bio and followers, and stops you messaging the same person twice. Tap the screenshot to try it.'],
  ['Open Today', 'Every lead has a stage and a next-contact date. Today lists who is due, oldest first. Tick them off as you go. Try it.'],
  ['Follow up by email', 'When the DM goes unread, send a short email from your own mailbox that says you also sent a DM. Plain text and your name, one lead at a time. Press Send to try it.'],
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
const LEAD_NOTES = ["Coach Dre hasn't opened your DM.", 'He replied to your follow-up email.', 'He asked to see a demo.', 'Demo delivered. Ask what he thought.', 'He liked it. Send the price.', "Client won. That's one you didn't lose."];
const DEMO = new Set([17, 52, 88, 131, 176]);
const REPLY = new Set([9, 40, 71, 113, 159]);
const DOTS = Array.from({ length: 200 }, (_, k) => (DEMO.has(k) ? 'demo' : REPLY.has(k) ? 'reply' : ''));
const STEP_MS = 7000;

const Check = ({ size = 14, w = 2.8 }: { size?: number; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
const Words = ({ text }: { text: string }) => (
  <>
    {text.split(' ').map((word, i) => (
      <span key={i}>
        {i > 0 && ' '}
        <span className="wd">{word}</span>
      </span>
    ))}
  </>
);

/** One dot rises and settles, softly. `amp` is how strongly (1 = full). */
function wobble(el: Element, delay = 0, amp = 1) {
  if (!('animate' in el)) return;
  const lift = window.matchMedia('(max-width: 640px)').matches ? 3 : 4;
  el.animate(
    [
      { transform: 'translateY(0) scale(1)' },
      { transform: `translateY(${(-lift * amp).toFixed(2)}px) scale(${(1 + 0.4 * amp).toFixed(3)})`, offset: 0.4 },
      { transform: `translateY(${(lift * 0.2 * amp).toFixed(2)}px) scale(${(1 - 0.05 * amp).toFixed(3)})`, offset: 0.78 },
      { transform: 'translateY(0) scale(1)' },
    ],
    { duration: 1500, delay, easing: 'cubic-bezier(.45,0,.55,1)', composite: 'add' },
  );
}

/** A ring of movement spreading out from a point, like a hand over water. */
function ripple(box: Element, cx: number, cy: number, radius: number, speed: number, gain = 1) {
  box.querySelectorAll('.dot').forEach((dot) => {
    const r = dot.getBoundingClientRect();
    const dist = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
    if (dist <= radius) wobble(dot, dist * speed, gain * (1 - (0.75 * dist) / radius));
  });
}

type Scan = 'idle' | 'run' | 'done';

export function Landing({ photo }: { photo: string | null }) {
  const root = useRef<HTMLDivElement>(null);
  const still = useRef(false);
  const fine = useRef(true);
  const [ph, setPh] = useState(0);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [sw, setSw] = useState<Record<string, boolean>>({ add: true, mail: true, approve: true });
  const [faq, setFaq] = useState(0);
  const [ok, setOk] = useState(false);
  const [lead, setLead] = useState(0);
  const [step, setStep] = useState(0);
  const [scan, setScan] = useState<Scan>('idle');

  // The 130 ms clock reads these, so it always sees the latest values.
  const stepRef = useRef(0);
  const scanRef = useRef<Scan>('idle');
  const started = useRef<number | null>(null); // when the current step's timer began
  const autoScanned = useRef(false);
  const scanTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dotPos = useRef<{ el: HTMLElement; x: number; y: number; on: boolean }[] | null>(null);
  const mouse = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const liveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  stepRef.current = step;
  scanRef.current = scan;

  const restart = () => { started.current = Date.now(); };
  const goStep = (k: number) => { restart(); setStep(k); };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    let clock: ReturnType<typeof setInterval> | undefined;
    let io: IntersectionObserver | undefined;
    let beat = -1;

    const tick = () => {
      // hero story: one shared clock, six phases of 1.7 s
      setPh(Math.floor(Date.now() / 1700) % 6);

      // three moves: each step holds for seven seconds while the section is in view
      const box = el.querySelector('[data-steps]');
      if (box) {
        const now = Date.now();
        const cur = stepRef.current;
        if (!box.hasAttribute('data-in')) started.current = null;
        else {
          if (started.current == null) started.current = now;
          const gone = now - started.current;
          if (cur === 0 && gone > 900 && !autoScanned.current && scanRef.current === 'idle') {
            autoScanned.current = true;
            setScan('run');
            clearTimeout(scanTimer.current);
            scanTimer.current = setTimeout(() => setScan('done'), 1300);
          }
          if (gone >= STEP_MS) {
            const next = (cur + 1) % 3;
            started.current = now;
            if (next === 0) {
              autoScanned.current = false;
              clearTimeout(scanTimer.current);
              setScan('idle');
            }
            setStep(next);
          }
        }
        const p = started.current == null ? 0 : Math.min(1, (Date.now() - started.current) / STEP_MS);
        box.querySelectorAll<HTMLElement>('[data-tm]').forEach((b, k) => { b.style.transform = `scaleX(${(k === stepRef.current ? p : 0).toFixed(3)})`; });
      }

      // every half second: the next headline word lifts; every four seconds a calm wave crosses the dots
      const n = Math.floor(Date.now() / 520);
      if (n === beat) return;
      beat = n;
      if (!fine.current) return; // touch screens keep to the scroll fade
      const words = el.querySelectorAll('.wd');
      const at = n % (words.length + 3);
      words.forEach((w, k) => (k === at ? w.setAttribute('data-on', '') : w.removeAttribute('data-on')));
      const dots = el.querySelector('[data-dots]');
      if (n % 8 === 0 && dots && !dots.hasAttribute('data-live') && dots.closest('[data-reveal]')?.hasAttribute('data-in')) {
        const b = dots.getBoundingClientRect();
        ripple(dots, b.left + b.width * (0.5 + 0.4 * Math.sin(n * 0.7)), b.top + b.height * (0.5 + 0.3 * Math.cos(n * 0.9)), Math.hypot(b.width, b.height), 2.5, 0.7);
      }
    };

    const stop = () => {
      clearInterval(clock);
      io?.disconnect();
      io = undefined;
      el.classList.remove('js-motion');
      el.querySelectorAll('.wd[data-on]').forEach((w) => w.removeAttribute('data-on'));
    };
    const sync = () => {
      stop();
      still.current = mq.matches;
      fine.current = pointer.matches;
      if (mq.matches) return setPh(4); // a still page: the story's last frame, steps change on tap only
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
      clock = setInterval(tick, 130);
    };
    sync();
    mq.addEventListener('change', sync);
    pointer.addEventListener('change', sync);
    return () => {
      mq.removeEventListener('change', sync);
      pointer.removeEventListener('change', sync);
      clearTimeout(scanTimer.current);
      clearTimeout(liveTimer.current);
      cancelAnimationFrame(frame.current);
      stop();
    };
  }, []);

  const replied = ph >= 4;
  const sheet = ph === 2 || ph === 3;
  const read = scan === 'done';
  const live = () => !still.current && fine.current;

  // Glows: each section's own glow follows the mouse while it is inside, then goes back to roaming.
  const follow = (e: React.MouseEvent<HTMLElement>, cx: number) => {
    const g = e.currentTarget.querySelector<HTMLElement>('.cursor-glow');
    if (!g) return;
    const r = e.currentTarget.getBoundingClientRect();
    g.style.animationName = 'none';
    g.style.transform = `translate3d(${(e.clientX - r.left - r.width * cx).toFixed(1)}px,${(e.clientY - r.top - r.height * 0.5).toFixed(1)}px,0)`;
  };
  const letGo = (e: React.MouseEvent<HTMLElement>) => {
    const g = e.currentTarget.querySelector<HTMLElement>('.cursor-glow');
    if (g) { g.style.transform = ''; g.style.animationName = ''; }
    const b = e.currentTarget.querySelector<HTMLElement>('.mag');
    if (b) b.style.transform = 'translate3d(0,0,0)';
  };
  // The page glow follows the mouse everywhere else.
  const trail = (e: React.MouseEvent<HTMLElement>) => {
    if (!live()) return;
    const g = e.currentTarget.querySelector<HTMLElement>('.page-glow');
    if (!g) return;
    const r = e.currentTarget.getBoundingClientRect();
    const own = (e.target as Element).closest?.('section')?.querySelector('.cursor-glow');
    g.style.transform = `translate3d(${(e.clientX - r.left).toFixed(1)}px,${(e.clientY - r.top).toFixed(1)}px,0)`;
    g.style.opacity = own ? '0' : '0.2';
  };
  const pull = (e: React.MouseEvent<HTMLElement>) => {
    if (!live()) return;
    follow(e, 0.5);
    const b = e.currentTarget.querySelector<HTMLElement>('.mag');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    b.style.transform = Math.hypot(dx, dy) < 260 ? `translate3d(${(dx * 0.22).toFixed(1)}px,${(dy * 0.3).toFixed(1)}px,0)` : 'translate3d(0,0,0)';
  };
  // The dots under the cursor swell and part around it, every frame, so the movement follows the mouse itself.
  const enterDots = (box: HTMLElement) => {
    clearTimeout(liveTimer.current);
    const r = box.getBoundingClientRect();
    dotPos.current = Array.from(box.querySelectorAll<HTMLElement>('.dot')).map((el) => {
      const d = el.getBoundingClientRect();
      return { el, x: d.left + d.width / 2 - r.left, y: d.top + d.height / 2 - r.top, on: false };
    });
    box.setAttribute('data-live', '');
  };
  const overDots = (e: React.MouseEvent<HTMLElement>) => {
    if (!live()) return;
    const box = e.currentTarget;
    if (!dotPos.current) enterDots(box);
    mouse.current = { x: e.clientX, y: e.clientY };
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (!dotPos.current) return;
      const r = box.getBoundingClientRect();
      const reach = 110;
      const x = mouse.current.x - r.left;
      const y = mouse.current.y - r.top;
      for (const dot of dotPos.current) {
        const dx = dot.x - x;
        const dy = dot.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist >= reach) {
          if (dot.on) { dot.el.style.transform = ''; dot.on = false; }
          continue;
        }
        let f = 1 - dist / reach;
        f = f * f * (3 - 2 * f);
        const push = dist ? (7 * f) / dist : 0;
        dot.el.style.transform = `translate(${(dx * push).toFixed(1)}px,${(dy * push).toFixed(1)}px) scale(${(1 + 0.6 * f).toFixed(2)})`;
        dot.on = true;
      }
    });
  };
  const leaveDots = (e: React.MouseEvent<HTMLElement>) => {
    const box = e.currentTarget;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    dotPos.current?.forEach((dot) => { dot.el.style.transform = ''; });
    dotPos.current = null;
    clearTimeout(liveTimer.current);
    liveTimer.current = setTimeout(() => box.removeAttribute('data-live'), 320);
  };
  const runScan = () => {
    clearTimeout(scanTimer.current);
    restart();
    autoScanned.current = true;
    if (read) return setScan('idle');
    if (still.current) return setScan('done');
    setScan('run');
    scanTimer.current = setTimeout(() => setScan('done'), 1300);
  };
  const d = (ms: number) => ({ transitionDelay: `${ms}ms` });

  return (
    <div className="lp" ref={root} onMouseMove={trail} onMouseLeave={(e) => { const g = e.currentTarget.querySelector<HTMLElement>('.page-glow'); if (g) g.style.opacity = '0'; }}>
      <div className="bg" aria-hidden="true"><i /><i /></div>
      <div className="page-glow" aria-hidden="true" />

      <header className="w">
        <Link href="/" className="mark m">nudgr<i aria-hidden="true" /></Link>
        <nav aria-label="Page">
          <a href="#how">How it works</a>
          <a href="#about">About</a>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>

      <main>
        <section className="w hero" onMouseMove={(e) => live() && follow(e, 0.72)} onMouseLeave={letGo}>
          <div className="cursor-glow" aria-hidden="true" />
          <div className="hero-copy">
            <h1>
              <span><Words text="Stop losing" /></span>
              <span><Words text="clients in" /></span>
              <span><Words text="your DMs." /></span>
            </h1>
            <p className="lede">For freelancers and small agencies. Every prospect, conversation and follow-up in one place, so you know who to contact and when.</p>
            <div className="hero-cta">
              <Link href="/login?new=1" className="cta press m">Start managing your leads</Link>
              <span>Less chasing. More closing.</span>
            </div>
          </div>
          <div className="hero-art">
            <div className="phone" role="img" aria-label="A cold DM goes unread, a follow-up email is sent, and the prospect replies">
              <span className="pbtn pb1" /><span className="pbtn pb2" /><span className="pbtn pb3" /><span className="pbtn pb4" />
              <div className="screen">
              <span className="island" /><span className="homebar" />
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
          </div>
        </section>

        <section className="w sec problem" data-reveal>
          <h2 className="h2 rv" style={{ maxWidth: '16ch' }}><Words text="Most cold DMs are never opened." /></h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="sent200" aria-hidden="true" data-dots onMouseMove={overDots} onMouseLeave={leaveDots}>
              {DOTS.map((kind, k) => <i key={k} className={`dot ${kind}`} style={{ ...d(k * 4), ['--w' as string]: `${(k % 24) * 45 + Math.floor(k / 24) * 70}ms` }} />)}
            </div>
            <div className="legend rv" style={d(500)}>
              <span><i aria-hidden="true" /><span className="long">200 DMs I sent in three weeks</span><span className="short">200 DMs in 3 weeks</span></span>
              <span><i aria-hidden="true" style={{ background: '#f4f1eb' }} />10 replies</span>
              <span><i aria-hidden="true" style={{ background: '#a51f2b' }} /><span className="long">5 of them asked for a demo</span><span className="short">5 demo requests</span></span>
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

          <div className="steps" data-reveal data-steps>
            <div className="step-list rv">
              {STEPS.map(([title, text], k) => (
                <div className="st" key={title}>
                  <i className="tm" data-tm data-on={k === step} aria-hidden="true" />
                  <h3><button className="sq" aria-expanded={k === step} onClick={() => goStep(k)}><span>{k + 1}</span>{title}</button></h3>
                  <div className="a" data-open={k === step}><div><p>{text}</p></div></div>
                </div>
              ))}
            </div>

            <div className="panel rv" style={d(110)}>
              <div className="pn" data-on={step === 0}>
                <div className="scan-demo">
                  <button className="mini press" data-run={scan === 'run'} onClick={runScan} aria-label="Read the screenshot">
                    <span className="avatar" style={{ width: 24, height: 24 }} />
                    <b style={{ width: 40, background: '#6f6f6f' }} /><b style={{ width: 28 }} /><b style={{ width: 50, marginTop: 10 }} /><b style={{ width: 44 }} /><b style={{ width: 30, background: '#6b1820' }} />
                    <span className="scanline" />
                  </button>
                  <div className="read" data-read={read}>
                    <span className="fld"><span className="fc">Coach Dre</span></span>
                    <span className="fld"><span className="fc" style={d(140)}>@liftwithdre · 18.4K followers</span></span>
                    <span className="hint">
                      <span className="ios">{scan === 'run' ? 'Reading the profile…' : 'Tap the screenshot to read it.'}</span>
                      <span className="fc" style={d(280)}>TikTok profile. Nobody has DMed them yet.</span>
                    </span>
                    <button className="ghost" disabled={!read} onClick={() => goStep(1)}>Find him in Today</button>
                  </div>
                </div>
              </div>

              <div className="pn" data-on={step === 1}>
                <div className="today">
                  {LEADS.map((l) => {
                    const isDone = !!done[l.id];
                    return (
                      <div className="trow" key={l.id} data-done={isDone}>
                        <span><b>{l.name}</b>{l.next}</span>
                        <span className="due">{isDone ? 'Done' : 'Today'}</span>
                        <button className="tick" aria-label={`${isDone ? 'Undo ' : 'Mark done: '}${l.name}`} aria-pressed={isDone} onClick={() => { restart(); setDone((m) => ({ ...m, [l.id]: !isDone })); }}>
                          <span><Check size={13} w={3} /></span>
                        </button>
                      </div>
                    );
                  })}
                  <button className="ghost press" onClick={() => goStep(2)}>Follow up with Coach Dre</button>
                </div>
              </div>

              <div className="pn letter" data-on={step === 2}>
                <div className="head">
                  <span><i>To </i>dre@liftwithdre.com</span>
                  <span><i>Subject </i>I sent you a message on TikTok</span>
                </div>
                <span>Hi Dre,</span>
                <span>I sent you a DM on TikTok a few days ago. Sending it here too in case it got buried.</span>
                <span>Would you be open to seeing the idea I put together for your site?</span>
                <div className="foot">
                  <span>From your own mailbox</span>
                  <button className="approve" data-ok={ok} aria-label={ok ? 'Sent. Press to reset' : 'Send the email'} onClick={() => { restart(); setOk(!ok); setDone((m) => ({ ...m, 1: !ok })); }}>
                    <span className={`ios ${ok ? 'off' : ''}`}>Send</span>
                    <span className={`ios ${ok ? '' : 'off'}`}><Check />Sent</span>
                  </button>
                </div>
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
            {/* next/image serves a small, phone-sized copy instead of the full camera file */}
            {photo ? <div className="ph"><Image src={photo} alt="Precious Triumph" fill sizes="(max-width: 640px) 100vw, 360px" /></div> : <div className="mono" aria-hidden="true">PT</div>}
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

        <section id="faq" className="w sec faq" data-reveal>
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

        <section className="w close" data-reveal onMouseMove={pull} onMouseLeave={letGo}>
          <div className="cursor-glow" aria-hidden="true" style={{ '--lead': lead } as React.CSSProperties} />
          <h2 className="rv">Don&apos;t lose the lead.</h2>
          <div className="track rv" role="group" aria-label="Move Coach Dre through the stages" style={d(70)}>
            {TRACK.map((name, k) => (
              <button key={name} aria-pressed={k === lead} data-s={k === lead ? 'now' : k < lead ? 'past' : 'next'} onClick={() => setLead(k)}>{name}</button>
            ))}
          </div>
          <div className="nudge rv" style={d(100)}>
            <span aria-live="polite">{LEAD_NOTES[lead]}</span>
            <button className="ghost press" onClick={() => setLead(lead === 5 ? 0 : lead + 1)}>{lead === 5 ? 'Start over' : 'Nudge him'}</button>
          </div>
          <div className="rv" style={d(140)}>
            <Link href="/login?new=1" className="cta mag m">Start managing your leads</Link>
          </div>
        </section>
      </main>

      <footer className="w ft" data-reveal>
        <div className="ft-top">
          <div className="ft-lead rv">
            <span className="m">Don&apos;t lose the lead.</span>
            <span>Nudgr keeps every cold DM you send and tells you who to follow up with today.</span>
          </div>
          <nav className="ft-nav rv" aria-label="Footer" style={d(80)}>
            <div>
              <span>Product</span>
              <a href="#how">How it works</a>
              <a href="#about">About</a>
              <a href="#faq">Questions</a>
            </div>
            <div>
              <span>Account</span>
              <Link href="/login">Sign in</Link>
              <Link href="/login?new=1">Create an account</Link>
            </div>
            <div className="wide">
              <span>Contact</span>
              <a href="mailto:hello@nudgr.precioustriumph.com">hello@nudgr.precioustriumph.com</a>
              <a href="https://precioustriumph.com">precioustriumph.com</a>
            </div>
          </nav>
        </div>
        <div className="ft-mark" role="img" aria-label="Nudgr">
          {'nudgr'.split('').map((c, k) => <span key={k} className="wl" style={d(40 + k * 70)}>{c}</span>)}
          <span className="wdot" aria-hidden="true" />
        </div>
        <div className="ft-base">
          <span suppressHydrationWarning>© {new Date().getFullYear()} Nudgr</span>
          <span>Built by <a href="https://precioustriumph.com">Precious Triumph</a>, PT Digital Studio</span>
        </div>
      </footer>
    </div>
  );
}
