import type { CheckIn, Task } from "../types";
import { addDays, daysAgo } from "./dates";
import { db } from "./storage";

const WEEKLY_GOAL_HOURS = 14;

export interface WeekScore {
  /** The last of its seven days. */
  ends: Date;
  score: number;
  consistency: number; // up to 25: days with a check-in, five are enough
  protection: number; // up to 30: hours protected, out of 14
  resilience: number; // up to 25: hard days that still had an hour of study, and tasks finished
  growth: number; // up to 20: compared with the seven days before
}

/**
 * Scores out of 100 for stretches of seven days that end today, oldest first. They are
 * worked out from the check-ins each time, so a score can never disagree with them.
 */
export function weeklyScores(userId: string, weeks = 8, now = new Date()): WeekScore[] {
  const checkIns = db.get<CheckIn>(userId, "check_ins");
  const tasks = db.get<Task>(userId, "tasks");
  const finished = tasks.length ? tasks.filter((task) => task.completed).length / tasks.length : 0;

  const scores: WeekScore[] = [];
  let before: number | null = null;
  for (let week = weeks - 1; week >= 0; week--) {
    const logged = checkIns.filter((c) => Math.floor(daysAgo(new Date(c.created_at), now) / 7) === week);
    if (!logged.length && before === null && week > 0) continue; // before the first check-in

    const days = new Set(logged.map((c) => daysAgo(new Date(c.created_at), now))).size;
    const hours = logged.reduce((sum, c) => sum + Number(c.hours_reclaimed || 0), 0);
    const hardDays = logged.filter((c) => c.stress_level > 60 && c.hours_reclaimed >= 1).length;

    const consistency = Math.min(25, days * 5);
    const protection = Math.min(30, Math.floor((hours / WEEKLY_GOAL_HOURS) * 30));
    const resilience = logged.length ? Math.min(15, hardDays * 5) + Math.floor(finished * 10) : 0;
    const total = consistency + protection + resilience;
    const growth = !logged.length ? 0 : before === null ? 10 : total > before ? 20 : before - total <= 5 ? 15 : 5;

    scores.push({ ends: addDays(now, -7 * week), score: total + growth, consistency, protection, resilience, growth });
    before = total;
  }
  return scores;
}

export const currentScore = (userId: string): WeekScore => weeklyScores(userId).at(-1)!;

/** What a score is called. `cover` is for the StudySync screen. */
const GRADES = [
  { from: 80, name: "Sovereign 🛡️", cover: "Excellent", text: "You are protecting your study time most days." },
  { from: 60, name: "Holding Ground ⚔️", cover: "Good", text: "You keep a good part of your time, even on loud days." },
  { from: 40, name: "Gaining Footing 🌱", cover: "Getting there", text: "Some of your limits are holding. Add one more study hour." },
  { from: 0, name: "Rebuilding 💜", cover: "Starting", text: "A hard week, or only a few check-ins. Start with 20 minutes today." },
];

export const gradeFor = (score: number) => GRADES.find((grade) => score >= grade.from)!;
