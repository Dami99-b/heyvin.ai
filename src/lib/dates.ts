const DAY = 86_400_000;

/** A day in the visitor's own time zone, as YYYY-MM-DD. toISOString() would give the day in London. */
export function dayOf(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Whole calendar days between two moments: 0 for today, 1 for yesterday. */
export function daysAgo(date: Date, now = new Date()): number {
  return Math.round((addDays(now, 0).getTime() - addDays(date, 0).getTime()) / DAY);
}

/** The Monday of this week, as YYYY-MM-DD. */
export function weekStart(now = new Date()): string {
  return dayOf(addDays(now, -((now.getDay() + 6) % 7)));
}
