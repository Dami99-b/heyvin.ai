// Made-up data for the demo account: one student in Lagos, over the last eight weeks.
import type { CheckIn, CircleActivity, CircleMember, Task, UserProfile } from "../types";
import { addDays, dayOf } from "./dates";
import { DEMO_UID, db } from "./storage";

const id = () => crypto.randomUUID();
const ago = (days: number, hour = 12) => {
  const date = addDays(new Date(), -days);
  date.setHours(hour, 15);
  return date;
};

/** One week, from yesterday back. */
const WEEK = [
  { hour: 7, stress: 20, hours: 3.5, source: "None", notes: "Woke up before everyone else. The house was quiet." },
  { hour: 18, stress: 80, hours: 1, source: "Heavy family chores", notes: "Kitchen duty. Did flashcards on my phone in between." },
  { hour: 10, stress: 45, hours: 2, source: "Loud street noise/Gen", notes: "Headphones on, coding while the generator was running." },
  { hour: 14, stress: 30, hours: 3, source: "None", notes: "Went to the library." },
  { hour: 20, stress: 75, hours: 1, source: "Power and tech cutoffs", notes: "No light. Read a printed chapter outside." },
  { hour: 9, stress: 60, hours: 1.5, source: "Relatives unexpected stay", notes: "Visitors. Said I had an exam and got an hour and a half." },
];

function checkIns(): CheckIn[] {
  const all: CheckIn[] = [];
  for (let week = 0; week < 8; week++) {
    WEEK.forEach((day, i) => {
      if ((week >= 3 && i === 5) || (week >= 5 && i === 3)) return; // fewer check-ins at the start
      const date = ago(week * 7 + i + 1, day.hour);
      all.push({
        id: id(), user_id: DEMO_UID, date: dayOf(date), day_of_week: date.getDay(), hour_of_day: day.hour,
        stress_level: Math.min(95, day.stress + week * 2), friction_source: day.source,
        hours_reclaimed: Math.max(0.5, Math.round((day.hours - week * 0.2) * 2) / 2), notes: day.notes, created_at: date.toISOString(),
      });
    });
  }
  return all;
}

const TASKS: [title: string, category: Task["category"], completed: boolean][] = [
  ["Finish the CSS grid exercises", "Academics", false],
  ["Ask Mum about keeping the door closed from eight to ten", "Personal Boundaries", false],
  ["Write a short LinkedIn summary", "Career Prep", true],
];

const MEMBERS = [
  { name: "Maya", location: "Lagos", score: 83, color_ring: "#E28E75", days: 60 },
  { name: "Kemi", location: "Ibadan", score: 64, color_ring: "#EDB870", days: 41 },
];

/** Signs in to a fresh demo account. Real accounts in this browser are not touched. */
export function startDemo(): UserProfile {
  db.clearUserData(DEMO_UID);
  const user: UserProfile = {
    uid: DEMO_UID, username: "Amina", email: "demo@example.com", location: "Lagos", based_in: "Nigeria",
    home_situation: "Living with parents", primary_goal: "University degree", created_at: new Date().toISOString(),
  };
  localStorage.setItem("heyvin_current_user", JSON.stringify(user));

  db.save<CheckIn>(DEMO_UID, "check_ins", checkIns());
  db.save<Task>(DEMO_UID, "tasks", TASKS.map(([title, category, completed], i) => ({
    id: id(), user_id: DEMO_UID, title, category, completed, hours_estimate: 2, created_at: ago(i + 1).toISOString(),
  })));
  db.save<CircleMember>(DEMO_UID, "circle_members", MEMBERS.map((m) => ({
    id: id(), user_id: DEMO_UID, member_user_id: m.name, name: m.name, initials: m.name[0], location: m.location,
    score: m.score, join_date: dayOf(ago(m.days)), color_ring: m.color_ring,
  })));
  db.save<CircleActivity>(DEMO_UID, "circle_activity", [
    { id: id(), user_id: "Maya", username: "Maya", activity_type: "rehearse", anonymized_label: "Maya finished a rehearsal 💬", created_at: ago(1, 18).toISOString() },
    { id: id(), user_id: "Kemi", username: "Kemi", activity_type: "calm", anonymized_label: "Kemi had a calm week 🌿", created_at: ago(2, 20).toISOString() },
  ]);
  return user;
}
