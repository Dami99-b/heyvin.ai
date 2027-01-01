import express from "express";
import type { NextFunction, Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { rateLimit } from "express-rate-limit";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const thisFile = fileURLToPath(import.meta.url);
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
const AI_TIMEOUT_MS = 20_000; // vercel.json lets the function run for 30 seconds

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // one proxy in front (Vercel), so req.ip is the visitor
app.use(express.json({ limit: "32kb" }));

// On Vercel every /api request reaches this one function. vercel.json passes the path
// that was really asked for, and it has to be restored before anything else looks at it.
app.use((req, _res, next) => {
  const original = req.query.__vercel_original_path;
  if (typeof original === "string" && original.startsWith("/api/")) {
    const url = new URL(req.url, "http://localhost");
    url.searchParams.delete("__vercel_original_path");
    req.url = original + url.search;
  }
  next();
});

// ---------------------------------------------------------------------------
// Limits and logs for the routes that cost money
// ---------------------------------------------------------------------------

// Counted by address. A user id sent by the browser can be changed for every request.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests", message: "That is 20 AI requests in 15 minutes. Please take a short break and try again." },
});

// One JSON line for each AI request. It never contains what the user wrote.
function logAI(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on("finish", () => {
    console.log(JSON.stringify({
      time: new Date().toISOString(), route: req.baseUrl + req.path, status: res.statusCode,
      ms: Date.now() - start, source: res.locals.source, reason: res.locals.reason,
    }));
  });
  next();
}

const ai = express.Router();
ai.use(aiLimiter, logAI);

// ---------------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------------

/** Why there is no AI answer. Sent to the browser too, so it never holds details. */
type Reason = "no-key" | "key-rejected" | "model-not-found" | "quota" | "timeout" | "error";
type Answer = { text: string } | { reason: Reason };

let client: GoogleGenAI | null = null;
function gemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

function reasonFor(error: unknown): Reason {
  const { status, message = "" } = error as { status?: number; message?: string };
  if (message === "timeout") return "timeout";
  if (status === 401 || status === 403 || /api[ _]key/i.test(message)) return "key-rejected";
  if (status === 404) return "model-not-found";
  if (status === 429) return "quota";
  return "error";
}

async function ask(system: string, input: string, options: { json?: boolean; temperature?: number } = {}): Promise<Answer> {
  const google = gemini();
  if (!google) return { reason: "no-key" };
  let timer: NodeJS.Timeout | undefined;
  try {
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), AI_TIMEOUT_MS); });
    const answer = await Promise.race([
      google.models.generateContent({
        model: MODEL,
        contents: [{ role: "user", parts: [{ text: input }] }],
        config: {
          systemInstruction: system,
          temperature: options.temperature ?? 0.7,
          ...(options.json ? { responseMimeType: "application/json" } : {}),
        },
      }),
      late,
    ]);
    const text = answer.text?.trim();
    return text ? { text } : { reason: "error" };
  } catch (error) {
    const reason = reasonFor(error);
    console.warn(JSON.stringify({ time: new Date().toISOString(), event: "gemini-failed", reason, message: String((error as Error)?.message).slice(0, 300) }));
    return { reason };
  } finally {
    clearTimeout(timer);
  }
}

/** Sends the AI's words, or words written here when there are none. The browser is told which. */
function send(res: Response, field: string, answer: Answer, builtIn: () => string, extra: Record<string, unknown> = {}) {
  const fromAI = "text" in answer;
  res.locals.source = fromAI ? "ai" : "built-in";
  if (!fromAI) res.locals.reason = answer.reason;
  res.json({
    ...extra,
    [field]: fromAI ? answer.text : builtIn(),
    source: res.locals.source,
    ...(fromAI ? {} : { reason: answer.reason }),
  });
}

// ---------------------------------------------------------------------------
// What the browser sends
// ---------------------------------------------------------------------------

/** One line of plain text with a length limit. Anything else becomes the default. */
function line(value: unknown, fallback = "", max = 120): string {
  return typeof value === "string" && value.trim() ? value.replace(/\s+/g, " ").trim().slice(0, max) : fallback;
}

function longText(value: unknown, max = 6000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

function person(value: any) {
  return {
    name: line(value?.username, "friend", 40),
    country: line(value?.based_in, "her country", 40),
    home: line(value?.home_situation, "with family", 80),
    goal: line(value?.primary_goal, "her studies", 80),
  };
}

/** What her own check-ins show. The browser works it out, because they are kept there. */
function facts(value: any) {
  return {
    checkIns: number(value?.checkIns) ?? 0,
    hours: number(value?.hoursReclaimed) ?? 0,
    stress: number(value?.averageStress),
    score: number(value?.score),
    completed: line(value?.completionRate, "", 10),
    calm: line(value?.calmestTime, "", 20),
    busy: line(value?.busiestTime, "", 20),
    friction: line(value?.topFriction, "", 80),
  };
}

const describe = (f: ReturnType<typeof facts>) => [
  `Check-ins: ${f.checkIns}`,
  `Hours protected: ${f.hours}`,
  f.stress === null ? "" : `Average stress: ${f.stress}%`,
  f.score === null ? "" : `Sovereignty score: ${f.score} of 100`,
  f.completed ? `Tasks finished: ${f.completed}` : "",
  f.calm ? `Calmest time in her check-ins: ${f.calm}` : "",
  f.busy ? `Most stressful time in her check-ins: ${f.busy}` : "",
  f.friction ? `Interruption she logs most: ${f.friction}` : "",
].filter(Boolean).join("\n");

// Words that mean somebody may be hurt. An AI must not be the one to answer these. It is
// better to show the help message once too often than to miss it.
const IN_DANGER = new RegExp([
  /\b(kill(ing)? myself|suicid\w*|end my life|want to die|hurt(ing)? myself|self[- ]?harm\w*)\b/,
  /\b(hit|hits|hitting|hurts|slap(s|ped)?|rape[sd]?|molest(s|ed)?|abus(es?|ed|ing)|threaten(s|ed|ing)?|chok(es?|ed|ing)) me\b/,
  /\bbeat(s|ing)? me\b(?! (to it|at (it|that|this|chess|ludo|whot|cards?|games?|football|maths?))\b)/,
  /\b((he|she|they) (will|might|is going to|are going to) (hurt|kill|beat) me|(not safe|unsafe) at home|(afraid|scared) to go home)\b/,
  /\b(me (pega|golpea|viola|amenaza)|quiero morir(me)?|matarme)\b/, // Spanish
  /\b(marna chaht[ai]|mujhe maa?rt[aei])\b/, // Hindi
].map((words) => words.source).join("|"), "i");
const GET_HELP = "What you wrote sounds serious, and you deserve help from a person, not an app. If you are in danger now, call your local emergency number (112 in Nigeria and India, 911 in Mexico). If you can, tell someone you trust today. Heyvin is an AI and cannot call anyone for you.";

const VOICE = "Write in a warm, direct and plain voice. Use only the facts you are given and never invent events, numbers or habits. You are an AI, so never claim to be a person.";

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

app.get("/api/health", (_req, res) => {
  res.json({ status: "healthy", ai: process.env.GEMINI_API_KEY ? "configured" : "off", time: new Date().toISOString() });
});

ai.post("/generate-report", async (req, res) => {
  const who = person(req.body?.userData);
  const week = facts(req.body?.userData);
  const answer = await ask(
    `You write Heyvin's weekly report for ${who.name}, who lives in ${who.country} (${who.home}) and is working toward: ${who.goal}.
${VOICE}
Write exactly four short sections separated by a blank line, each starting with its label:
"This Week: " what her numbers show, in 2 or 3 sentences.
"What's Working: " one or two things that went well according to the numbers.
"Next Week's Forecast: " when to expect friction and when it is calm, going only by her own check-ins.
"Your Sovereignty Move: " one specific thing to do next week.
No bullet points, no headings, under 300 words.`,
    describe(week),
  );
  send(res, "report", answer, () => builtInReport(week));
});

ai.post("/pattern-insights", async (req, res) => {
  const who = person(req.body?.userData);
  const all = facts(req.body?.userData);
  const answer = await ask(
    `You explain the patterns in the check-ins of ${who.name}, who lives in ${who.country} (${who.home}) and is working toward: ${who.goal}.
${VOICE}
Write 3 sentences, under 80 words, with no title and no bullet points: when stress is highest, when it is lowest, and one practical tip.`,
    describe(all),
  );
  send(res, "insights", answer, () => builtInPattern(all));
});

ai.post("/rehearse-chat", async (req, res) => {
  const who = person(req.body?.userData);
  const situation = line(req.body?.situation, "", 400);
  const reply = longText(req.body?.reply, 1000);
  if (!reply) return res.status(400).json({ error: "Write what you would say first." });
  const answer = await ask(
    `You coach ${who.name}, who lives in ${who.country} (${who.home}) and is working toward: ${who.goal}. She is practising how to protect her study time politely.
${VOICE}
Judge her reply and answer in one block, under 100 words, that starts with one of these labels:
"Heyvin Analysis [Clear and firm]: " if it is polite and sets a limit without apologising.
"Heyvin Analysis [Too apologetic]: " if it says sorry or asks for permission.
"Heyvin Analysis [Unclear]: " if it avoids the point.
Then say what worked, what to change, and one sentence she could say instead.`,
    `The situation: ${situation || "a request that interrupts her study time"}\nHer reply: ${reply}`,
  );
  send(res, "text", answer, () => builtInRehearsal(reply));
});

const MOODS = ["Overwhelmed", "Heavy", "Okay", "Calm", "Strong"] as const;
type Mood = (typeof MOODS)[number];

ai.post("/analyze-journal", async (req, res) => {
  const content = longText(req.body?.content);
  if (!content) return res.status(400).json({ error: "Content is required" });
  if (IN_DANGER.test(content)) {
    res.locals.source = "safety";
    return res.json({ mood: "Overwhelmed", ai_reflection: GET_HELP, source: "safety" });
  }
  const answer = await ask(
    `You read one journal entry by a young woman with a busy home life and answer with a JSON object with two keys:
"mood": one of ${MOODS.map((m) => `"${m}"`).join(", ")}.
"reflection": at most 2 sentences. Say what you heard, then one gentle thought. Do not preach and do not diagnose.
${VOICE}`,
    content,
    { json: true },
  );
  if ("text" in answer) {
    try {
      const { mood, reflection } = JSON.parse(answer.text);
      if (MOODS.includes(mood) && typeof reflection === "string" && reflection.trim()) {
        return send(res, "ai_reflection", { text: reflection.trim() }, () => "", { mood });
      }
    } catch { /* not JSON: use the built-in words */ }
  }
  const mood = builtInMood(content);
  send(res, "ai_reflection", "text" in answer ? { reason: "error" } : answer, () => REFLECTIONS[mood], { mood });
});

ai.post("/morning-briefing", async (req, res) => {
  const day = line(req.body?.userData?.dayOfWeek, "today", 12);
  const tasks = Math.max(0, number(req.body?.userData?.pendingTaskCount) ?? 0);
  const calm = line(req.body?.userData?.calmestTime, "", 20);
  const mood = line(req.body?.userData?.lastJournalMood, "", 20);
  const answer = await ask(
    `You write Heyvin's morning note for a young woman with a busy home. ${VOICE}
Write 3 short sentences, under 60 words: greet the day, use one of the facts, and say what to protect today.`,
    [`Day: ${day}`, `Tasks waiting: ${tasks}`, calm && `Calmest time in her check-ins: ${calm}`, mood && `Mood in her last journal entry: ${mood}`].filter(Boolean).join("\n"),
  );
  send(res, "briefing", answer, () => [
    day === "today" ? "Good morning." : `Happy ${day}.`,
    tasks ? `You have ${tasks} ${tasks === 1 ? "task" : "tasks"} waiting.` : "Your task list is clear, so choose one thing that matters today.",
    calm ? `Your calmest check-ins are around ${calm}, so do the hardest part then.` : "Log a check-in after you study, and I can tell you when your home is calmest.",
  ].join(" "));
});

ai.post("/support/message", async (req, res) => {
  const message = longText(req.body?.message, 2000);
  if (!message) return res.status(400).json({ error: "Message text is required" });
  if (IN_DANGER.test(message)) {
    res.locals.source = "safety";
    return res.json({ reply: GET_HELP, source: "safety" });
  }
  const who = person(req.body?.userData);
  const topic = line(req.body?.category, "family pressure", 60);
  const answer = await ask(
    `You are Heyvin's AI mentor. You talk with ${who.name}, a student who lives in ${who.country} (${who.home}). The topic is: ${topic}.
${VOICE} You are not a counsellor. If she may be in danger, tell her first to contact someone she trusts or her local emergency number.
Write 2 or 3 short paragraphs, 80 to 140 words: show that you understood, then give one concrete thing to do, such as the exact words she could say. No bullet points.`,
    message,
    { temperature: 0.8 },
  );
  send(res, "reply", answer, () => builtInSupport(topic));
});

app.use("/api", ai);
app.use("/api", (_req, res) => { res.status(404).json({ error: "Not found" }); });
app.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = error?.status >= 400 && error.status < 500 ? error.status : 500;
  res.status(status).json({ error: status === 413 ? "That text is too long." : status < 500 ? "The request could not be read." : "Something went wrong." });
});

// ---------------------------------------------------------------------------
// Words for when Gemini does not answer. They only repeat what the check-ins say.
// ---------------------------------------------------------------------------

function builtInReport(f: ReturnType<typeof facts>): string {
  if (!f.checkIns) {
    return `This Week: There are no check-ins yet, so there is nothing to report.

What's Working: You opened this page, which is a start.

Next Week's Forecast: After about five check-ins at different times of day, this section can show when your home is calm.

Your Sovereignty Move: Log one check-in after your next study session.`;
  }
  return `This Week: You logged ${f.checkIns} ${f.checkIns === 1 ? "check-in" : "check-ins"} and protected ${f.hours} ${f.hours === 1 ? "hour" : "hours"} for yourself.${f.stress === null ? "" : ` Your average stress was ${f.stress}%.`}${f.score === null ? "" : ` Your sovereignty score is ${f.score}.`}

What's Working: ${f.calm ? `Your calmest check-ins were around ${f.calm}.` : "You kept a record of your days."}${f.completed ? ` You have finished ${f.completed} of your tasks.` : ""}

Next Week's Forecast: ${f.busy ? `Going by your own check-ins, expect the most friction around ${f.busy}${f.friction ? ` (${f.friction})` : ""}.` : "Log check-ins at different times of day to see when friction is highest."}

Your Sovereignty Move: ${f.calm ? `Put your hardest study block around ${f.calm}, and tell your family about it the evening before.` : "Choose one hour next week, and tell your family about it the evening before."}`;
}

function builtInPattern(f: ReturnType<typeof facts>): string {
  if (!f.calm || !f.busy) return "Log a few more check-ins at different times of day, and the calm and busy parts of your day will show up here.";
  return `Across your ${f.checkIns} check-ins, stress is highest around ${f.busy} and lowest around ${f.calm}.${f.friction ? ` The interruption you log most is "${f.friction}".` : ""} Keep your hardest work for the time around ${f.calm}.`;
}

function builtInRehearsal(reply: string): string {
  const text = reply.toLowerCase();
  if (/\bsorry\b|apolog|please let me|\bbeg\b|forgive me/.test(text)) {
    return "Heyvin Analysis [Too apologetic]: You can be polite without saying sorry. Try: \"I will help at six, when this is finished.\"";
  }
  if (!/exam|stud|class|assignment|book|degree|deadline|homework|test|\bat \d|\bafter\b|\bwhen\b|\bby \d/.test(text)) {
    return "Heyvin Analysis [Unclear]: Say what you are doing and when you will be free. Try: \"I have an exam tomorrow. I can help after seven.\"";
  }
  return "Heyvin Analysis [Clear and firm]: You gave a reason or a time and did not apologise for it. Say it once, calmly, and do not add more reasons.";
}

function builtInMood(content: string): Mood {
  const text = content.toLowerCase();
  const has = (...words: string[]) => words.some((word) => text.includes(word));
  if (has("exhausted", "cry", "scream", "can't handle", "overwhelmed", "too much", "frustrated")) return "Overwhelmed";
  if (has("heavy", "sad", "chores", "stuck", "tired", "burden")) return "Heavy";
  if (has("proud", "strong", "conquer", "achieve", "resolved")) return "Strong";
  if (has("calm", "peace", "chill", "quiet", "focus")) return "Calm";
  return "Okay";
}

const REFLECTIONS: Record<Mood, string> = {
  Overwhelmed: "That sounds like a lot at once, and it makes sense that you feel swamped. A three-minute pause to breathe is a real way to get some space back.",
  Heavy: "Carrying your studies and the work at home together is heavy. Tomorrow is another chance to keep one hour for yourself.",
  Okay: "Thank you for writing this down. One focused hour at a time is enough.",
  Calm: "It is good that today had some quiet in it. Notice what made it calm, so you can do it again.",
  Strong: "You sound sure of yourself today. Write down what you did, so you can read it on a harder day.",
};

function builtInSupport(topic: string): string {
  if (/power|utility|blackout/i.test(topic)) {
    return "Power cuts are tiring, and they always seem to come at the wrong time. Download what you need while there is light, and keep your phone for study only once it goes.\n\nIf mornings are more reliable at your place, try one early block tomorrow before the house wakes up.";
  }
  if (/panic|exam|syllabus/i.test(topic)) {
    return "It is hard to think when everything feels due at once. Take one page and write down only what is due this week.\n\nThen pick the smallest item and give it 25 minutes. You do not have to solve the whole syllabus tonight.";
  }
  return "It is hard to keep a plan when people need you at any moment. A time works better than an argument. You could say: \"I will do it at twelve, as soon as this is handed in.\"\n\nSay it once, calmly, and then do it at twelve. People stop asking twice when the time you give is true.";
}

// ---------------------------------------------------------------------------
// Running on a normal server (Vercel imports the app instead)
// ---------------------------------------------------------------------------

async function start() {
  const built = thisFile.endsWith("server.js");
  if (built || process.env.NODE_ENV === "production") {
    const dist = built ? path.dirname(thisFile) : path.join(process.cwd(), "dist");
    app.use(express.static(dist, { index: false }));
    app.get("*", (_req, res) => { res.sendFile(path.join(dist, "index.html")); });
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  }
  app.listen(PORT, () => console.log(`Heyvin is running on http://localhost:${PORT}`));
}

if (!process.env.VERCEL && !process.env.HEYVIN_TEST) void start();

export default app;
