/** Holidays whose date moves every year. The owner sets them in Settings, because they follow the moon sighting. */
export type Moving = { ramadan?: string; fitr?: string; adha?: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function readMoving(v: unknown): Moving {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const pick = (k: string) => (typeof o[k] === 'string' && ISO.test(o[k] as string) ? (o[k] as string) : undefined);
  return { ramadan: pick('ramadan'), fitr: pick('fitr'), adha: pick('adha') };
}

/** Greetings on fixed dates, as "MM-DD". */
const FIXED: Record<string, string> = {
  '01-01': 'Happy New Year',
  '02-14': "Happy Valentine's Day",
  '05-01': "Happy Workers' Day",
  '05-27': "Happy Children's Day",
  '06-12': 'Happy Democracy Day',
  '10-01': 'Happy Independence Day',
  '12-25': 'Merry Christmas',
  '12-26': 'Happy Boxing Day',
};

/** Easter Sunday for a year (Gregorian calendar), as YYYY-MM-DD. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const plus = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The greeting for a date, or null on an ordinary day. */
export function holidayGreeting(today: string, moving: Moving = {}): string | null {
  if (moving.fitr && (today === moving.fitr || today === plus(moving.fitr, 1))) return 'Eid Mubarak. Happy Sallah';
  if (moving.adha && (today === moving.adha || today === plus(moving.adha, 1))) return 'Eid Mubarak. Happy Sallah';
  if (moving.ramadan && today === moving.ramadan) return 'Ramadan Mubarak';
  const easter = easterSunday(Number(today.slice(0, 4)));
  if (today === easter || today === plus(easter, 1)) return 'Happy Easter';
  return FIXED[today.slice(5)] ?? null;
}
