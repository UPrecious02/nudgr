'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

type Props = { company: string; person: string; role: string; due: number; total: number; canTeam: boolean; canAdd: boolean; signOut: () => Promise<void> };

const Icon = ({ d, w = 1.8 }: { d: React.ReactNode; w?: number }) => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
const Plus = ({ size = 16 }: { size?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export function Nav({ company, person, role, due, total, canTeam, canAdd, signOut }: Props) {
  const path = usePathname();
  const all = useSearchParams().get('stage') === 'All';
  const on = (key: string) => {
    if (key === 'leads') return path === '/today' && all;
    if (key === 'today') return path === '/today' && !all;
    if (key === 'more') return path.startsWith('/team') || path.startsWith('/settings');
    return path.startsWith(`/${key}`);
  };
  const cur = (key: string) => (on(key) ? ('page' as const) : undefined);

  return (
    <>
      <nav className="side" aria-label="Main">
        <div className="stack g4" style={{ padding: '0 12px 18px' }}>
          <Link href="/overview" className="wordmark">
            nudgr<i aria-hidden="true" />
          </Link>
          <span className="muted" style={{ fontSize: 12 }}>{company}</span>
        </div>
        {canAdd && (
          <Link href="/add" className="btn" style={{ minHeight: 40, marginBottom: 14 }}>
            <Plus /> Add prospect
          </Link>
        )}
        <Link className="nav" href="/overview" aria-current={cur('overview')}>Overview</Link>
        <Link className="nav" href="/today?stage=All" aria-current={cur('leads')}>
          Leads<span className="count num">{total}</span>
        </Link>
        <Link className="nav" href="/today" aria-current={cur('today')}>
          Today<span className="count num">{due}</span>
        </Link>
        <Link className="nav" href="/pipeline" aria-current={cur('pipeline')}>Pipeline</Link>
        <div style={{ marginTop: 'auto' }} />
        {canTeam && <Link className="nav" href="/team" aria-current={cur('team')}>Team</Link>}
        {canTeam && <Link className="nav" href="/settings" aria-current={cur('settings')}>Settings</Link>}
        <div className="stack g4" style={{ marginTop: 10, padding: 12, borderTop: '1px solid var(--line)' }}>
          <span style={{ fontSize: 13, fontWeight: 500 }}>{person}</span>
          <span className="muted" style={{ fontSize: 12 }}>{role}</span>
          <form action={signOut}>
            <button className="btn quiet" style={{ minHeight: 32, padding: 0, fontSize: 12 }}>Sign out</button>
          </form>
        </div>
      </nav>

      <nav className="tabbar" aria-label="Main">
        <Link href="/overview" aria-current={cur('overview')}>
          <Icon d={<><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>} />
          Overview
        </Link>
        <Link href="/today" aria-current={path === '/today' ? 'page' : undefined}>
          <Icon d={<><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>} />
          Today
        </Link>
        {canAdd ? (
          <Link href="/add" className="plus" aria-label="Add prospect">
            <Plus size={24} />
          </Link>
        ) : (
          <span />
        )}
        <Link href="/pipeline" aria-current={cur('pipeline')}>
          <Icon d={<path d="M5 5v14M12 5v9M19 5v11" />} />
          Pipeline
        </Link>
        <Link href={canTeam ? '/team' : '/today?stage=All'} aria-current={canTeam ? cur('more') : cur('leads')}>
          <Icon w={2.6} d={<path d="M5 12h.01M12 12h.01M19 12h.01" />} />
          {canTeam ? 'More' : 'Leads'}
        </Link>
      </nav>
    </>
  );
}
