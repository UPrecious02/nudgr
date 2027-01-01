const TZ = process.env.APP_TZ || 'Africa/Lagos';

/** Today's date (YYYY-MM-DD) in the app's time zone. */
export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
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

export function timeLabel(ts: string, today: string): string {
  const d = new Date(ts);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  if (day === today) return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' }).format(d);
}
