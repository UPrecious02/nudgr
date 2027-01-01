// Reads the "Download your data" file from TikTok (JSON format) and pulls out the DM conversations.
// Runs in the browser, so the file itself never leaves the person's computer.

/** `long` marks a real back-and-forth (both sides wrote many times): almost always a friend, not a cold DM. */
export type Chat = { handle: string; dmAt: string; replied: boolean; first: string; reply: string; long?: boolean };

/** Both sides wrote at least this many messages. A cold DM that got a reply rarely gets this far. */
const LONG_CHAT = 8;

type Msg = { Date?: unknown; From?: unknown; Content?: unknown };

const CHAT_KEY = /^chat history with\s+(.+?)\s*:?\s*$/i;
const text = (v: unknown, max = 220) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** TikTok writes "2026-12-10 14:03:22" in UTC. */
function toISO(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v.trim()) ? `${v.trim().replace(' ', 'T')}Z` : v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function walk(node: unknown, visit: (key: string, value: unknown) => void, depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 8) return;
  if (Array.isArray(node)) return;
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    visit(k, v);
    walk(v, visit, depth + 1);
  }
}

export function parseTikTok(json: unknown, meHint = ''): { me: string; chats: Chat[]; found: number } {
  const raw: { other: string; msgs: Msg[] }[] = [];
  let userName = '';
  walk(json, (k, v) => {
    const m = CHAT_KEY.exec(k);
    if (m && Array.isArray(v)) raw.push({ other: m[1].replace(/^@/, ''), msgs: v as Msg[] });
    if (k === 'userName' && typeof v === 'string' && !userName) userName = v;
  });

  // Who "me" is: the name typed in, else the profile's username, else whoever wrote in the most conversations.
  let me = meHint.trim().replace(/^@/, '') || userName;
  if (!me) {
    const seen = new Map<string, number>();
    for (const c of raw) {
      const senders = new Set(c.msgs.map((x) => text(x.From, 80).toLowerCase()).filter(Boolean));
      for (const s of senders) seen.set(s, (seen.get(s) ?? 0) + 1);
    }
    me = [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  }

  const chats: Chat[] = [];
  for (const c of raw) {
    if (!c.other || same(c.other, me)) continue;
    const msgs = c.msgs
      .map((x) => ({ at: toISO(x.Date), from: text(x.From, 80), body: text(x.Content) }))
      .filter((x): x is { at: string; from: string; body: string } => !!x.at)
      .sort((a, b) => a.at.localeCompare(b.at));
    const mine = msgs.filter((x) => same(x.from, me));
    if (mine.length === 0) continue; // they wrote first and got no answer: not one of our cold DMs
    const theirs = msgs.filter((x) => !same(x.from, me));
    chats.push({ handle: c.other, dmAt: mine[0].at, replied: theirs.length > 0, first: mine[0].body, reply: theirs[theirs.length - 1]?.body ?? '', long: mine.length >= LONG_CHAT && theirs.length >= LONG_CHAT });
  }
  chats.sort((a, b) => a.dmAt.localeCompare(b.dmAt));
  return { me, chats, found: raw.length };
}
