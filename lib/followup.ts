export const DEFAULT_TZ = process.env.APP_TZ || 'Africa/Lagos';

/** A time zone name the server understands, or the default when it is missing or not a real zone. */
export function safeTz(tz?: string | null): string {
  if (!tz) return DEFAULT_TZ;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

/** Today's date (YYYY-MM-DD) in the company's time zone. */
export function todayISO(tz: string = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** The hour of the day (0 to 23) in a time zone. Used for the greeting until the person's own clock takes over. */
export function hourIn(tz: string = DEFAULT_TZ): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date())) % 24;
}

/** "Friday 1 January" */
export function longDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(d);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * The date a lead comes due: `days` after `from`.
 * Each holiday inside the wait adds a day, and the due date never lands on a holiday.
 * `holidays` is a list of "MM-DD" strings.
 */
export function followUpDate(from: string, days: number, holidays: string[] = [], skipHolidays = true): string {
  const isHoliday = (iso: string) => skipHolidays && holidays.includes(iso.slice(5));
  let due = from;
  let left = Math.max(1, days);
  while (left > 0) {
    due = addDays(due, 1);
    if (!isHoliday(due)) left -= 1;
  }
  return due;
}

export function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86400000);
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return 'No date';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(d);
}

/** "Today", "2 days late" or "Mon 4 Jan". */
export function dueLabel(next: string | null | undefined, today: string): { text: string; late: boolean } {
  if (!next) return { text: 'No date', late: false };
  const diff = daysBetween(next, today);
  if (diff === 0) return { text: 'Today', late: false };
  if (diff > 0) return { text: `${diff} ${diff === 1 ? 'day' : 'days'} late`, late: true };
  return { text: shortDate(next), late: false };
}

export function timeLabel(ts: string, today: string, tz: string = DEFAULT_TZ): string {
  const d = new Date(ts);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  if (day === today) return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(d);
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short' }).format(d);
}
