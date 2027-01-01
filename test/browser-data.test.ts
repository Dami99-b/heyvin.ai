import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

// The parts of a browser that the data code uses.
const saved = new Map<string, string>();
const storage = new Proxy({
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => { saved.set(key, String(value)); },
  removeItem: (key: string) => { saved.delete(key); },
}, { ownKeys: () => [...saved.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
Object.defineProperty(globalThis, "localStorage", { value: storage, configurable: true });
Object.defineProperty(globalThis, "window", { value: { dispatchEvent: () => true }, configurable: true });

const { checkPassword, db, DEMO_UID, setPassword } = await import("../src/lib/storage.ts");
const { calmestTimes, stressByDay, summarize } = await import("../src/lib/patterns.ts");
const { currentScore, weeklyScores } = await import("../src/lib/score.ts");
const { dayOf, weekStart } = await import("../src/lib/dates.ts");
const { startDemo } = await import("../src/lib/sample.ts");

beforeEach(() => saved.clear());

const checkIn = (daysAgo: number, hour: number, stress: number, hours: number) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return { id: `${daysAgo}-${hour}`, user_id: "ada", date: dayOf(date), day_of_week: date.getDay(), hour_of_day: hour, stress_level: stress, friction_source: "Heavy family chores", hours_reclaimed: hours, notes: "", created_at: date.toISOString() };
};

test("only the right password opens an account, and it is not stored as text", async () => {
  await setPassword("ada", "a good password");
  assert.equal(await checkPassword("ada", "a good password"), "right");
  assert.equal(await checkPassword("ada", "a good passworD"), "wrong");
  assert.equal(await checkPassword("somebody", "anything"), "none");
  assert.ok(![...saved.values()].some((value) => value.includes("a good password")));
});

test("deleting an account removes everything about it and nothing else", async () => {
  await setPassword("ada", "one");
  await setPassword("bola", "two");
  db.save("ada", "journal_entries", [{ id: "1" }]);
  db.save("ada", "a_table_added_later", [{ id: "1" }]);
  db.save("bola", "tasks", [{ id: "1" }]);
  db.clearUserData("ada");
  assert.ok(![...saved.keys()].some((key) => key.includes("ada")));
  assert.equal(await checkPassword("bola", "two"), "right");
  assert.equal(db.get("bola", "tasks").length, 1);
});

test("a new account has a score of 0 and no patterns", () => {
  assert.equal(currentScore("ada").score, 0);
  assert.deepEqual(calmestTimes("ada"), []);
  assert.equal(summarize("ada").calmestTime, undefined);
});

test("calm and busy times come from the check-ins", () => {
  db.save("ada", "check_ins", [checkIn(1, 7, 20, 3), checkIn(2, 7, 30, 3), checkIn(3, 19, 90, 1), checkIn(4, 19, 70, 1), checkIn(5, 13, 50, 2)]);
  const all = summarize("ada");
  assert.equal(all.calmestTime, "7 AM");
  assert.equal(all.busiestTime, "7 PM");
  assert.equal(all.hoursReclaimed, 10);
  assert.equal(all.averageStress, 52);
  assert.deepEqual(calmestTimes("ada").map((part) => part.hours), ["5 AM to 9 AM", "1 PM to 5 PM"]);
});

test("nothing is called calm when every hour is the same", () => {
  db.save("ada", "check_ins", [checkIn(1, 7, 50, 1), checkIn(2, 19, 52, 1)]);
  assert.equal(summarize("ada").calmestTime, undefined);
});

test("the score is worked out week by week", () => {
  db.save("ada", "check_ins", [0, 1, 2, 3, 4].map((day) => checkIn(day, 0, 30, 3)).concat(checkIn(8, 9, 80, 2)));
  const [before, now] = weeklyScores("ada");
  assert.deepEqual([before.consistency, before.protection, before.resilience, before.growth, before.score], [5, 4, 5, 10, 24]);
  assert.deepEqual([now.consistency, now.protection, now.resilience, now.growth, now.score], [25, 30, 0, 20, 75]);
});

test("a check-in belongs to the day on the visitor's own clock", () => {
  db.save("ada", "check_ins", [checkIn(0, 0, 60, 1), checkIn(1, 23, 20, 1)]);
  assert.deepEqual(stressByDay("ada", 3).map((day) => day.stress), [null, 20, 60]);
});

test("weeks start on Monday", () => {
  assert.equal(weekStart(new Date(2027, 0, 1)), "2026-12-28"); // a Friday
  assert.equal(weekStart(new Date(2027, 0, 3)), "2026-12-28"); // a Sunday
  assert.equal(weekStart(new Date(2027, 0, 4)), "2027-01-04"); // a Monday
});

test("the demo never touches a real account", async () => {
  await setPassword("ada", "one");
  db.save("ada", "tasks", [{ id: "1" }]);
  startDemo();
  assert.equal(db.get("ada", "tasks").length, 1);
  assert.ok(!db.getAllUsers().some((user) => user.uid === DEMO_UID));
  assert.ok(weeklyScores(DEMO_UID).length === 8 && currentScore(DEMO_UID).score > 50);
});
