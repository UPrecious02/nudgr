export const STAGES = ['Cold', 'Replied', 'Demo requested', 'Demo sent', 'Liked demo', 'Client', 'Closed'] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_COLOR: Record<Stage, string> = {
  Cold: '#6F6F6F',
  Replied: '#5B7FA6',
  'Demo requested': '#8667A8',
  'Demo sent': '#A51F2B',
  'Liked demo': '#C18B42',
  Client: '#43866A',
  Closed: '#555555',
};

export const PERMS = [
  { id: 'add', label: 'Add leads and log DMs', note: 'The Add prospect screen and the duplicate warning.' },
  { id: 'all', label: 'See leads added by others', note: 'Off: only the leads this person added.' },
  { id: 'page', label: 'Open client pages', note: 'Business insights, timeline and notes.' },
  { id: 'mail', label: 'Send emails', note: 'From your connected mailbox, after your approval.' },
  { id: 'demo', label: 'Demos and hours', note: 'Demo links, status and hours spent.' },
  { id: 'team', label: 'Team and settings', note: 'Invite people, change access, mailbox settings.' },
] as const;
export type Perm = (typeof PERMS)[number]['id'];

const HOSTS: [RegExp, string][] = [
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(x|twitter)\.com$/, 'X'],
  [/(^|\.)(facebook|fb)\.com$/, 'Facebook'],
  [/(^|\.)linkedin\.com$/, 'LinkedIn'],
];

/** Where a lead can come from. The first five are detected from the link; the rest are picked by hand. */
export const SOURCES = ['TikTok', 'Instagram', 'Facebook', 'LinkedIn', 'X', 'Website', 'Referral', 'Other'] as const;

function parse(url: string): URL | null {
  const raw = url.trim();
  if (!raw) return null;
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
}

export function detectPlatform(url: string): string {
  const u = parse(url);
  if (!u) return 'Other';
  const host = u.hostname.toLowerCase();
  return HOSTS.find(([re]) => re.test(host))?.[1] ?? 'Other';
}

/** One stable key per profile, so the same person pasted twice is caught as a duplicate. */
export function profileKey(url: string): string {
  const u = parse(url);
  if (!u || !u.hostname.includes('.')) return '';
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '').replace(/^twitter\.com$/, 'x.com');
  const path = u.pathname.replace(/\/+$/, '').toLowerCase();
  if (!path) return '';
  return host + path;
}

export function nextStep(lead: { stage: string; email?: string | null }): string {
  switch (lead.stage) {
    case 'Cold':
      return lead.email ? 'Send the follow-up email' : 'No email on file. Find one';
    case 'Replied':
      return 'Reply to them';
    case 'Demo requested':
      return 'Send the demo';
    case 'Demo sent':
      return 'Ask what they thought of the demo';
    case 'Liked demo':
      return 'Send the price and next steps';
    case 'Client':
      return 'Paying client';
    default:
      return 'Closed';
  }
}
