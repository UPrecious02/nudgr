'use client';

import { startTransition, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from '@/app/(app)/actions';

const Wordmark = () => (
  <Link href="/" className="wordmark" style={{ alignSelf: 'flex-start' }} aria-label="Nudgr home">
    nudgr<i aria-hidden="true" />
  </Link>
);

/** The screen shown when a page crashes. It writes what happened to the console and lets the person try again. */
export function CrashScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const page = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [trying, setTrying] = useState(false);
  const [when] = useState(() => new Date());
  const reference = error.digest ?? 'none';
  const whenText = when.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  useEffect(() => {
    // The full message is in the server log (Vercel) under the same reference.
    console.error('[Nudgr] A page crashed', { reference, page, when: when.toISOString(), message: error.message });
  }, [error, reference, page, when]);

  const retry = () => {
    setTrying(true);
    // A crash while the server was building the page needs a fresh copy from the server, not only a re-draw.
    startTransition(() => {
      router.refresh();
      reset();
    });
    window.setTimeout(() => setTrying(false), 4000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Nudgr error\nReference: ${reference}\nPage: ${page}\nWhen: ${when.toISOString()}`);
      setCopied(true);
    } catch {
      setOpen(true);
    }
  };

  return (
    <div className="fault">
      <Wordmark />
      <main>
        {/* a heart-monitor trace: it draws across, holds, fades and starts again */}
        <svg className="rise" aria-hidden="true" width="120" height="48" viewBox="0 0 60 24" fill="none" stroke="var(--accent-text)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12h18l3-7 4 14 3-7h9l2-3 2 3h15" opacity=".25" />
          <path className="beat" pathLength={100} d="M2 12h18l3-7 4 14 3-7h9l2-3 2 3h15" />
          <circle className="beat-dot" cx="58" cy="12" r="1" fill="var(--accent-text)" stroke="none" />
        </svg>
        <div className="stack rise" style={{ gap: 10, animationDelay: '60ms' }}>
          <h1>Something broke on our side</h1>
          <p>Your leads and messages are safe. Try again. If this page comes back, sign out and sign in again.</p>
        </div>
        <div className="stack g12 rise" style={{ animationDelay: '110ms' }}>
          <button className="btn primary full" style={{ minHeight: 50 }} disabled={trying} onClick={retry}>{trying ? 'Trying again…' : 'Try again'}</button>
          <form action={signOut}>
            <button className="btn quiet full">Sign out</button>
          </form>
        </div>
        <section className="fault-more rise" aria-label="Error details" style={{ animationDelay: '160ms' }} data-open={open}>
          <button className="fault-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span>Error details</span>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {open && (
            <div className="stack" style={{ gap: 14, padding: '2px 0 20px' }}>
              <dl>
                <dt>Reference</dt><dd className="num">{reference}</dd>
                <dt>Page</dt><dd>{page}</dd>
                <dt>When</dt><dd>{whenText}</dd>
              </dl>
              <div className="row wrap" style={{ gap: '8px 14px' }}>
                <button className="btn" style={{ minHeight: 40, padding: '0 14px', fontSize: 13 }} onClick={copy}>{copied ? 'Copied' : 'Copy details'}</button>
                <span className="muted tiny">Also written to the console and the server log.</span>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

// "404" as a 5 by 7 dot pattern, set in a faint field of dots. One dot of the zero has got away.
const DIGIT: Record<string, string[]> = {
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
};
const CELL = 26;
const R = 7.5;
const COLS = 19;
const ROWS = 9;
const TOP = CELL * 2;
const GAP = { x: 11, y: 3 };

function dots() {
  const lit = new Set<string>();
  '404'.split('').forEach((ch, d) => DIGIT[ch].forEach((row, y) => row.split('').forEach((c, x) => c === '1' && lit.add(`${1 + d * 6 + x},${1 + y}`))));
  lit.delete(`${GAP.x},${GAP.y}`);
  const out: { x: number; y: number; on: boolean; n: number }[] = [];
  let n = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (x === GAP.x && y === GAP.y) continue;
    const on = lit.has(`${x},${y}`);
    out.push({ x: x * CELL + CELL / 2, y: TOP + y * CELL + CELL / 2, on, n: on ? ++n : 0 });
  }
  return out;
}
const DOTS = dots();
const GX = GAP.x * CELL + CELL / 2;
const GY = TOP + GAP.y * CELL + CELL / 2;

/** The 404 drawing. The dots lean away from the pointer or a finger and settle back. */
function LostDots() {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const nodes = Array.from(svg.querySelectorAll<SVGCircleElement>('circle[data-d]'));
    let frame = 0;
    let at: { x: number; y: number } | null = null;
    const draw = () => {
      frame = 0;
      const box = svg.getBoundingClientRect();
      const k = (COLS * CELL) / box.width; // screen pixels to drawing units
      const reach = 95;
      nodes.forEach((node, i) => {
        const d = DOTS[i];
        let tx = 0;
        let ty = 0;
        if (at) {
          const dx = d.x - (at.x - box.left) * k;
          const dy = d.y - (at.y - box.top) * k;
          const dist = Math.hypot(dx, dy);
          if (dist < reach && dist > 0.01) {
            const push = (1 - dist / reach) ** 2 * 22;
            tx = (dx / dist) * push;
            ty = (dy / dist) * push;
          }
        }
        node.style.transform = tx || ty ? `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)` : '';
      });
    };
    const move = (e: PointerEvent) => {
      at = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const leave = () => {
      at = null;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', leave, { passive: true });
    document.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', leave);
      document.removeEventListener('pointerleave', leave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <svg ref={ref} className="lost-art rise" role="img" aria-label="404 drawn in dots, with one red dot drifting away" viewBox={`0 0 ${COLS * CELL} ${ROWS * CELL + TOP}`}>
      {DOTS.map((d, i) => (
        <circle key={i} data-d cx={d.x} cy={d.y} r={d.on ? R : R * 0.72} fill={d.on ? 'var(--text)' : '#2A2A2A'} className={d.on && d.n % 5 === 0 ? 'tw' : undefined} style={d.on && d.n % 5 === 0 ? { animationDelay: `${(d.n * 137) % 2600}ms` } : undefined} />
      ))}
      <circle cx={GX} cy={GY} r={R} fill="none" stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="2.5 3" opacity=".9" />
      {[[0.9, -0.9, 0.5], [1.7, -1.75, 0.32], [2.4, -2.55, 0.18]].map(([dx, dy, o], i) => (
        <circle key={`t${i}`} className="trail" cx={GX + dx * CELL} cy={GY + dy * CELL} r={R * 0.32} fill="var(--accent)" opacity={o} style={{ animationDelay: `${i * 160}ms` }} />
      ))}
      <g className="away">
        <circle cx={GX + 3.3 * CELL} cy={GY - 3.5 * CELL} r={R * 1.15} fill="var(--accent)" />
        <circle className="ring" cx={GX + 3.3 * CELL} cy={GY - 3.5 * CELL} r={R * 1.15} fill="none" stroke="var(--accent-text)" strokeWidth="1" />
      </g>
    </svg>
  );
}

/** The screen for an address that does not exist. */
export function LostScreen() {
  return (
    <div className="fault lost">
      <Wordmark />
      <main>
        <LostDots />
        <div className="stack rise" style={{ gap: 10, animationDelay: '90ms' }}>
          <span className="lost-code">404 · Page not found</span>
          <h1>This page got away.</h1>
          <p>The link is wrong, or the page was removed. Your leads are right where you left them.</p>
        </div>
        <div className="stack g12 rise lost-go" style={{ animationDelay: '150ms' }}>
          <Link className="btn primary full" style={{ minHeight: 50 }} href="/overview">Back to Overview</Link>
          <Link className="btn quiet full" href="/today">See who is due today</Link>
        </div>
      </main>
    </div>
  );
}
