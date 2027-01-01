import type { CheckIn, Task } from "../types";
import { addDays, dayOf, daysAgo } from "./dates";
import { db } from "./storage";

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;

/** What someone's own check-ins and tasks show. Nothing in here is guessed. */
export function summarize(userId: string, days?: number) {
  const checkIns = db.get<CheckIn>(userId, "check_ins").filter((c) => !days || daysAgo(new Date(c.created_at)) < days);
  const tasks = db.get<Task>(userId, "tasks");

  const byHour = new Map<number, number[]>();
  const friction = new Map<string, number>();
  for (const c of checkIns) {
    byHour.set(c.hour_of_day, [...(byHour.get(c.hour_of_day) ?? []), Number(c.stress_level) || 0]);
    if (c.friction_source && !/^none/i.test(c.friction_source)) friction.set(c.friction_source, (friction.get(c.friction_source) ?? 0) + 1);
  }
  const hours = [...byHour].map(([hour, levels]) => ({ hour, stress: mean(levels) })).sort((a, b) => a.stress - b.stress);
  // With little difference between the hours there is no calm or busy time to name.
  const differs = hours.length > 1 && hours[hours.length - 1].stress - hours[0].stress >= 10;

  return {
    checkIns: checkIns.length,
    hoursReclaimed: checkIns.reduce((sum, c) => sum + Number(c.hours_reclaimed || 0), 0),
    averageStress: checkIns.length ? Math.round(mean(checkIns.map((c) => Number(c.stress_level) || 0))) : undefined,
    completionRate: tasks.length ? `${Math.round((100 * tasks.filter((t) => t.completed).length) / tasks.length)}%` : undefined,
    calmestTime: differs ? clock(hours[0].hour) : undefined,
    busiestTime: differs ? clock(hours[hours.length - 1].hour) : undefined,
    topFriction: [...friction].sort((a, b) => b[1] - a[1])[0]?.[0],
  };
}

/** Average stress for each of the last days, oldest first, or null for a day without a check-in. */
export function stressByDay(userId: string, days: number, now = new Date()) {
  const checkIns = db.get<CheckIn>(userId, "check_ins");
  return Array.from({ length: days }, (_, i) => {
    const date = dayOf(addDays(now, i + 1 - days));
    const levels = checkIns.filter((c) => dayOf(new Date(c.created_at)) === date).map((c) => Number(c.stress_level) || 0);
    return { date, stress: levels.length ? Math.round(mean(levels)) : null };
  });
}

// ---------------------------------------------------------------------------
// Parts of the day
// ---------------------------------------------------------------------------

/** With fewer check-ins than this, calm and busy times would only be chance. */
export const CHECK_INS_NEEDED = 5;

const PARTS = [
  { name: "Night", from: 0, to: 4, hours: "12 AM to 5 AM" },
  { name: "Early", from: 5, to: 8, hours: "5 AM to 9 AM" },
  { name: "Morning", from: 9, to: 12, hours: "9 AM to 1 PM" },
  { name: "Afternoon", from: 13, to: 16, hours: "1 PM to 5 PM" },
  { name: "Evening", from: 17, to: 20, hours: "5 PM to 9 PM" },
  { name: "Late", from: 21, to: 23, hours: "9 PM to 12 AM" },
];

/** Average stress in each part of the day, or null where there is no check-in. */
export function stressByPart(userId: string) {
  const checkIns = db.get<CheckIn>(userId, "check_ins");
  return PARTS.map(({ name, from, to, hours }) => {
    const levels = checkIns.filter((c) => c.hour_of_day >= from && c.hour_of_day <= to).map((c) => Number(c.stress_level) || 0);
    return { name, hours, count: levels.length, stress: levels.length ? Math.round(mean(levels)) : null };
  });
}

/** The calmer half of the parts that have check-ins, calmest first, or nothing while there are too few. */
export function calmestTimes(userId: string) {
  if (db.get<CheckIn>(userId, "check_ins").length < CHECK_INS_NEEDED) return [];
  const logged = stressByPart(userId).filter((part) => part.stress !== null).sort((a, b) => a.stress! - b.stress!);
  return logged.slice(0, Math.min(3, Math.ceil(logged.length / 2)));
}
