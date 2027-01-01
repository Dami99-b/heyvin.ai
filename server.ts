import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { rateLimit } from "express-rate-limit";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());

// Feature 2: Rate limiter for protecting AI server loads against scrapers/overuse
const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // max 20 requests per window
  keyGenerator: (req) => {
    const bodyUserId = req.body?.user_id || req.body?.userId || req.body?.userData?.uid;
    const headerUserId = req.headers?.["user-id"];
    // Identify user by login identifier, fallback to express IP Address tracker
    return String(bodyUserId || headerUserId || req.ip || "anonymous_ip");
  },
  handler: (req, res) => {
    res.status(429).json({
      error: "Too Many Requests",
      message: "Heyvin is pacing AI server loads securely. You've hit your limit of 20 requests per 15 minutes. Please pause and take a brief breathing window."
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
});

// Feature 3: Structured JSON logging to the node console for production Vercel dashboards
const aiLoggerMiddleware = (req: any, res: any, next: any) => {
  const start = Date.now();
  const originalJson = res.json;

  res.json = function (body: any) {
    const duration = Date.now() - start;
    const userId = req.body?.user_id || req.body?.userId || req.body?.userData?.uid || req.headers?.["user-id"] || "anonymous";
    const status = res.statusCode >= 200 && res.statusCode < 300 ? "success" : "error";
    const endpointPath = req.originalUrl || req.url;

    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      userId: userId,
      user_id: userId,
      routeName: endpointPath,
      route: endpointPath,
      endpoint: endpointPath,
      responseTimeMs: duration,
      response_time_ms: duration,
      status: status,
      status_code: res.statusCode,
      error_message: res.statusCode >= 400 ? (body?.error || body?.message || "AI API Request failure") : undefined
    }));

    return originalJson.call(this, body);
  };

  next();
};

const aiRoutes = [
  "/api/generate-report",
  "/api/pattern-insights",
  "/api/rehearse-chat",
  "/api/analyze-journal",
  "/api/morning-briefing"
];

// Mount rate limit protection and structured logs recording
app.use(aiRoutes, aiRateLimiter, aiLoggerMiddleware);

// Vercel URL normalizing middleware to translate internal function rewrites back to expected routes
app.use((req, res, next) => {
  
  // 1. If we forwarded the original path via vercel.json rewrite query string, restore it
  const originalPath = req.query.__vercel_original_path as string;
  if (originalPath) {
    try {
      // Reconstruct req.url with original path, keeping all other query params intact
      const urlObj = new URL(req.url, "http://localhost");
      urlObj.pathname = originalPath;
      urlObj.searchParams.delete("__vercel_original_path");
      req.url = urlObj.pathname + urlObj.search;

      // Define writable path override so Express router matches on the restored path
      Object.defineProperty(req, "path", {
        value: urlObj.pathname,
        writable: true,
        configurable: true
      });

      // Synchronize req.query with the updated URL parameters
      const restoredQuery: Record<string, any> = {};
      urlObj.searchParams.forEach((val, key) => {
        restoredQuery[key] = val;
      });
      req.query = restoredQuery;

    } catch (e: any) {
      console.error("[ROUTE LOG] Error while reconstructing original url:", e);
    }
  }

  next();
});

// Lazy-initialize Gemini client
let aiClient: GoogleGenAI | null = null;
function getAI() {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn("GEMINI_API_KEY is not set. Using rich fallback logic.");
      return null;
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Helper to wrap promise with a strict timeout to avoid hangs or connection timeouts in low network or restricted containers
function withTimeout<T>(promise: Promise<T>, timeoutMs: number = 4200, errorMsg: string = "Connection timed out"): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(errorMsg));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

// REST APIs
app.get("/api/health", (req, res) => {
  res.json({ status: "healthy", time: new Date().toISOString() });
});

app.post("/api/generate-report", async (req, res) => {
  const { userData } = req.body;
  const username = userData?.username || "Sovereign Woman";
  const location = userData?.location || "Lagos";
  const based_in = userData?.based_in || "Nigeria";
  const home_situation = userData?.home_situation || "Living with parents";
  const primary_goal = userData?.primary_goal || "University degree";
  
  const totalReclaimed = userData?.hoursReclaimed || 6.5;
  const stressRating = userData?.averageStress || 45;
  const score = userData?.score || 72;
  const completionRate = userData?.completionRate || "75%";
  
  const systemPrompt = `You are Heyvin's weekly report engine. Generate a warm, specific, data-driven weekly summary for a young woman named ${username} based in ${based_in} who has a home situation of "${home_situation}" and is working toward "${primary_goal}". Write in a voice that feels like a trusted mentor — not a therapist, not a productivity app. Direct, warm, and real. Use her actual data (Sovereignty Score: ${score}, Hours Reclaimed: ${totalReclaimed}hrs, Completion Rate: ${completionRate}, Average Stress Level: ${stressRating}%).

Write exactly 4 sections in plain text:
1. "This Week" — 2-3 sentences summarizing what her data shows (hours reclaimed, top friction sources, best windows used)
2. "What's Working" — 2 specific things her patterns show are going right (e.g. holding boundaries during demanding slots)
3. "Next Week's Forecast" — predicted high-friction periods and best study windows based on her local timezone or environment patterns, with reasoning
4. "Your Sovereignty Move" — ONE specific, actionable recommendation for next week. Not generic. Based on her actual data, designed specifically for her home situation of "${home_situation}" and goals of "${primary_goal}".

Keep total response under 350 words. Do not use bullet points or markdown headings. Write in flowing paragraphs. Do not start with "This week" or "Dear". Keep sections separate only with a blank line and start each block with the exact label (e.g. "This Week: ", "What's Working: ", etc.).`;

  try {
    const ai = getAI();
    if (!ai) {
      throw new Error("No Gemini API client initialized");
    }

    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: "Generate my weekly sovereignty report based on my parameters.",
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.7
        }
      })
    );

    const reportText = response.text || "";
    res.json({ report: reportText, success: true });
  } catch (error: any) {
    console.error("Gemini report generation failed:", error);
    
    // Provide a beautiful target-market fallback styled perfectly to prompt requirements
    const fallbackReports: Record<string, string> = {
      Lagos: `This Week: Your Lagos diary shows 6.8 hours reclaimed from noisy family slots this week. By checking in during early hours, you dodged peak traffic chaos and home grocery runs, securing critical pockets of academic focus.

What's Working: Creating a solid boundary on Tuesday and Thursday mornings was a master game-changer. Logging a Sovereignty Score of ${score} reflects how fiercely you guarded this sacred time despite the heavy house demands.

Next Week's Forecast: Weekday evenings are predicted to peak at 85% friction due to electrical blackouts and generators starting up nearby. Your best calm study window sits firmly between 7:00 AM and 10:00 AM before household chores double.

Your Sovereignty Move: Silence your phone and lock your study space on Monday morning. One hour of focused effort early is worth three hours of struggling through noisy generator fumes in the evening.`,
      Delhi: `This Week: Your Delhi logs show ${totalReclaimed} hours reclaimed, heavily powered by using your library slots and quiet rooftop breaks. Guarding these periods kept you resilient when family expectations around chores started to mount.

What's Working: Your task completion hit ${completionRate}, showing amazing discipline. Shifting your toughest math and tech practice to the late night slots kept you 3 steps ahead of the domestic noise.

Next Week's Forecast: Weekend afternoons will spike in friction due to incoming relatives and loud household gatherings. Your predictive calm sweet spot is Tuesday and Wednesday between 10:00 AM and 1:30 PM.

Your Sovereignty Move: Say a polite 'no' to social invitations on Saturday afternoon. Invest that afternoon pocket in your competitive prep because your focus compounds when you choose boundaries over social pressure.`,
      Mexico: `This Week: Mexico City has been busy, but you managed to secure ${totalReclaimed} hours of pure peace this week. You adapted quickly during high-stress moments and maintained your sovereignty metrics above target.

What's Working: Logging your check-ins consistently let you recognize stress before it got overwhelming. You protected your study goals without feeling guilty, which is the ultimate strategy.

Next Week's Forecast: Weekday evenings from 6:00 PM to 9:00 PM will continue to host your highest friction levels at home. Focus on studying during the afternoon shift while the house is naturally quiet.

Your Sovereignty Move: Treat your afternoon slots like non-negotiable appointments. Put on your headphones, set a 2-hour timer, and show up for yourself first before any domestic task can creep in.`
    };
    
    const selectedFallback = fallbackReports[location] || fallbackReports["Lagos"];
    res.json({ report: selectedFallback, success: false, note: "simulated-fallback" });
  }
});

app.post("/api/pattern-insights", async (req, res) => {
  const { user_id, checkins, userData } = req.body;
  const count = checkins?.length || 0;
  const username = userData?.username || "Sovereign Woman";
  const based_in = userData?.based_in || "Nigeria";
  const home_situation = userData?.home_situation || "Living with parents";
  const primary_goal = userData?.primary_goal || "University degree";
  
  const systemPrompt = `You are Heyvin's pattern intelligence engine. Generate a brief, warm 3-sentence analysis of these check-in patterns for a young woman named ${username} based in ${based_in} who has a home situation of "${home_situation}" and is working towards "${primary_goal}". 
- Highlight recurring friction peaks (e.g. evening noise).
- Praise her for morning/afternoon calm windows she created.
- End with an encouraging, micro-strategic older-sister tip customized for a "${home_situation}" environment in "${based_in}".
Keep response under 80 words. No titles, no bullet points, no generic platitudes. Make it direct and highly relatable.`;

  try {
    const ai = getAI();
    if (!ai) {
      throw new Error("No Gemini API client initialized");
    }

    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Analyze check-in logs containing ${count} entries. Last stress average is ${req.body.averageStress || 50}%.`,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.7
        }
      })
    );

    const text = response.text || "";
    res.json({ insights: text.trim(), success: true });
  } catch (error: any) {
    console.error("Gemini insights failed:", error);
    
    let fallbackText = "Your Lagos check-ins show stress peaks around 7:00 PM when household noise is high. However, your morning study sessions are incredibly calm and effective. Protect that early study hour fiercely — it's the foundation of your personal success.";
    if (based_in === 'India' || based_in === 'India') {
      fallbackText = "Your Delhi metrics show sudden stress peaks during weekend family gatherings. However, your Tuesday / Thursday study windows are beautiful sweet spots. Use noise isolation and stay on course — your future is compiling beautifully.";
    } else if (based_in === 'Mexico') {
      fallbackText = "Your CDMX logs highlight evening traffic and household chaos peaking after 6:00 PM. But your afternoon slots remain serene and highly productive. Keep securing those hours — every session reclaimed is a victory.";
    }

    res.json({
      insights: fallbackText,
      success: false
    });
  }
});

app.post("/api/rehearse-chat", async (req, res) => {
  const { messages, systemPrompt, temperature } = req.body;
  const username = req.body.username || "Sovereign Woman";
  const based_in = req.body.based_in || "Nigeria";
  const home_situation = req.body.home_situation || "Living with parents";
  const primary_goal = req.body.primary_goal || "University degree";

  try {
    const ai = getAI();
    if (!ai) {
      throw new Error("No Gemini API client initialized");
    }

    const contents = (messages || []).map((m: any) => ({
      role: m.role === 'model' || m.role === 'assistant' || m.role === 'coach' || m.role === 'family' ? 'model' : 'user',
      parts: m.parts ? m.parts : [{ text: m.text }]
    }));

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: "Evaluate my practice session" }] });
    }

    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: contents,
        config: {
          systemInstruction: systemPrompt,
          temperature: temperature || 0.7
        }
      })
    );

    const aiText = response.text || "";
    res.json({ text: aiText, success: true });
  } catch (error: any) {
    console.error("Server rehearsal chat failed:", error);

    let userMsg = "";
    if (messages && messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      userMsg = lastMsg.text || (lastMsg.parts && lastMsg.parts[0]?.text) || "";
    }

    let score = "Excellent Assertive Posture";
    let suggestions = "Your response is firm, respectful, and establishes study blocks perfectly.";
    
    const lower = userMsg.toLowerCase();
    const referencesAcademics = lower.includes("exam") || lower.includes("study") || lower.includes("class") || lower.includes("assignment") || lower.includes("book") || lower.includes("degree");
    
    if (lower.includes("sorry") || lower.includes("please let me") || lower.includes("beg") || lower.includes("apologize")) {
      score = "Appeasing Boundary Posture";
      suggestions = "Avoid over-apologizing when protecting study time. You do not require permission to invest in your career.";
    } else if (!referencesAcademics && userMsg.length > 0) {
      score = "General Avoidance";
      suggestions = "State your objective academic deadline clearly. Relatives respect tight assignments and schedules more easily.";
    }

    const fallbackText = `Heyvin Analysis [${score}]: ${suggestions} (Strategic Older-sister guidance: Staying firm keeps your academics protected from domestic chores in ${based_in}).`;
    res.json({ text: fallbackText, success: false, note: "fallback-applied" });
  }
});

// Analyze Journal Entry with Gemini & Mood detection fallback
app.post("/api/analyze-journal", async (req, res) => {
  const { content } = req.body;
  if (!content || !content.trim()) {
    return res.status(400).json({ error: "Content is required" });
  }

  const systemInstructions = `You are Heyvin's journal companion. Read this journal entry written by a young woman navigating a high-stress home. 
Analyze and respond with a JSON object containing exactly two keys:
1. "mood": Categorize the dominant mood as exactly one of: "Overwhelmed", "Heavy", "Okay", "Calm", "Strong".
2. "reflection": In 2 sentences max, reflect back what you heard (validate), then offer one gentle reframe or forward-looking thought. Never be preachy. Sound like a wise friend, not a therapist.

JSON format:
{
  "mood": "Overwhelmed" | "Heavy" | "Okay" | "Calm" | "Strong",
  "reflection": "..."
}`;

  const ai = getAI();
  if (!ai) {
    // Intelligent local sentiment analysis fallback
    let mood: 'Overwhelmed' | 'Heavy' | 'Okay' | 'Calm' | 'Strong' = "Okay";
    const lower = content.toLowerCase();
    
    if (lower.includes("exhausted") || lower.includes("cry") || lower.includes("scream") || lower.includes("can't handle") || lower.includes("overwhelmed") || lower.includes("too much")) {
      mood = "Overwhelmed";
    } else if (lower.includes("heavy") || lower.includes("sad") || lower.includes("chores") || lower.includes("stuck") || lower.includes("tired") || lower.includes("burden")) {
      mood = "Heavy";
    } else if (lower.includes("proud") || lower.includes("strong") || lower.includes("conquer") || lower.includes("won") || lower.includes("resolved")) {
      mood = "Strong";
    } else if (lower.includes("calm") || lower.includes("peace") || lower.includes("chill") || lower.includes("quiet") || lower.includes("focus")) {
      mood = "Calm";
    }

    const fallbacks: Record<string, string> = {
      Overwhelmed: "That sounds incredibly stressful, and it is completely understandable that you are feeling swamped right now. Remember that taking even a brief three-minute breathing pause is a powerful way to reclaim your immediate head space.",
      Heavy: "There is deep weight in balancing academic dreams with heavy household demands, and your feelings are entirely valid. You are taking brave steps, and tomorrow brings another opportunity to carve out your protected study pocket.",
      Okay: "Thank you for offloading these thoughts safely here. It is a steady journey, and taking it one focused hour at a time is exactly how you write your future.",
      Calm: "I am so glad you have stepped into this peaceful frequency today. Cherish these calm moments; they are a beautiful testament to the physical and mental boundaries you are successfully establishing.",
      Strong: "Your resolve and mental clarity are absolute fire today! Continue riding this wave of high sovereignty, and protect those goals as fiercely as you did today."
    };

    return res.json({
      mood,
      ai_reflection: fallbacks[mood] || fallbacks.Okay,
      success: true,
      note: "local-simulation"
    });
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [{ role: "user", parts: [{ text: content }] }],
        config: {
          systemInstruction: systemInstructions,
          temperature: 0.7,
          responseMimeType: "application/json"
        }
      })
    );

    const text = response.text || "";
    const parsed = JSON.parse(text);
    res.json({ mood: parsed.mood || "Okay", ai_reflection: parsed.reflection || "I hear you, and your strength is clear.", success: true });
  } catch (error) {
    console.warn("AI Journal analysis failed, applying fallback:", error);
    
    // Intelligent local sentiment analysis fallback
    let mood: 'Overwhelmed' | 'Heavy' | 'Okay' | 'Calm' | 'Strong' = "Okay";
    const lower = content.toLowerCase();
    
    if (lower.includes("exhausted") || lower.includes("cry") || lower.includes("scream") || lower.includes("can't handle") || lower.includes("overwhelmed") || lower.includes("too much")) {
      mood = "Overwhelmed";
    } else if (lower.includes("heavy") || lower.includes("sad") || lower.includes("chores") || lower.includes("stuck") || lower.includes("tired") || lower.includes("burden")) {
      mood = "Heavy";
    } else if (lower.includes("proud") || lower.includes("strong") || lower.includes("conquer") || lower.includes("won") || lower.includes("resolved")) {
      mood = "Strong";
    } else if (lower.includes("calm") || lower.includes("peace") || lower.includes("chill") || lower.includes("quiet") || lower.includes("focus")) {
      mood = "Calm";
    }

    const fallbacks: Record<string, string> = {
      Overwhelmed: "That sounds incredibly stressful, and it is completely understandable that you are feeling swamped right now. Remember that taking even a brief three-minute breathing pause is a powerful way to reclaim your immediate head space.",
      Heavy: "There is deep weight in balancing academic dreams with heavy household demands, and your feelings are entirely valid. You are taking brave steps, and tomorrow brings another opportunity to carve out your protected study pocket.",
      Okay: "Thank you for offloading these thoughts safely here. It is a steady journey, and taking it one focused hour at a time is exactly how you write your future.",
      Calm: "I am so glad you have stepped into this peaceful frequency today. Cherish these calm moments; they are a beautiful testament to the physical and mental boundaries you are successfully establishing.",
      Strong: "Your resolve and mental clarity are absolute fire today! Continue riding this wave of high sovereignty, and protect those goals as fiercely as you did today."
    };

    res.json({
      mood,
      ai_reflection: fallbacks[mood] || fallbacks.Okay,
      success: false,
      note: "fallback-applied"
    });
  }
});

// Morning Briefing Daily Aggregator
app.post("/api/morning-briefing", async (req, res) => {
  const { userData } = req.body;
  if (!userData) {
    return res.status(400).json({ error: "User data is required" });
  }

  const {
    dayOfWeek,
    pendingTaskCount,
    lastSovereigntyScore,
    predictedSafeWindow,
    lastJournalMood
  } = userData;

  const systemInstructions = `You are Heyvin's morning briefing engine. Given the user's data, write a crisp 3-sentence morning brief for a young woman starting her day.

Sentence 1: Acknowledge today (e.g. "Happy ${dayOfWeek || 'Tuesday'}! Since ${dayOfWeek || 'Tuesdays'} usually offer quiet early hours, it's a great opportunity to start strong.")
Sentence 2: Incorporate one specific detail from her data (e.g., her pending task count [${pendingTaskCount || 0} tasks], her last sovereignty rating [${lastSovereigntyScore || 70}/100], or her predicted safe study window for today [${predictedSafeWindow || '2-4 PM'}]).
Sentence 3: One encouraging, forward-looking sentence about what to protect or prioritize today to secure her sovereignty.

Sound like a sharp, warm mentor. No fluff. No generic, overly dramatic motivation. Keep the total response under 60 words.`;

  const inputContext = `User data for briefing:
- Day of week: ${dayOfWeek}
- Pending tasks count: ${pendingTaskCount}
- Last sovereignty score: ${lastSovereigntyScore}
- Predicted safe window today: ${predictedSafeWindow}
- Last logged journal mood: ${lastJournalMood || 'None'}`;

  const ai = getAI();
  if (!ai) {
    // High quality personalized fallback content under 60 words
    const s1 = `Happy ${dayOfWeek || 'Day'}! Since mornings are typically your sweet spot, utilize this quiet window before the household wakes.`;
    const s2 = `You have ${pendingTaskCount || 2} key tasks pending and a predicted safe pocket today at ${predictedSafeWindow || '2:00 PM'}.`;
    const s3 = `Make sure to safeguard those hours fiercely and claim your space today.`;
    
    return res.json({
      briefing: `${s1} ${s2} ${s3}`,
      success: true,
      note: "local-simulation"
    });
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [{ role: "user", parts: [{ text: inputContext }] }],
        config: {
          systemInstruction: systemInstructions,
          temperature: 0.7
        }
      })
    );

    const text = response.text || "";
    res.json({ briefing: text.trim(), success: true });
  } catch (error) {
    console.warn("AI morning briefing failed, applying fallback:", error);
    
    // High quality personalized fallback content under 60 words
    const s1 = `Happy ${dayOfWeek}! Since mornings are typically your sweet spot, utilize this quiet window before the household wakes.`;
    const s2 = `You have ${pendingTaskCount || 2} key tasks pending and a predicted safe pocket at ${predictedSafeWindow || '2:00 PM'}.`;
    const s3 = `Make sure to safeguard those hours fiercely and claim your space today.`;
    
    res.json({
      briefing: `${s1} ${s2} ${s3}`,
      success: false,
      note: "fallback-applied"
    });
  }
});

// Premium Feature: Older Sister Support Hotline counselor endpoint
app.post("/api/support/message", async (req, res) => {
  const { message, category, counselor, userContext } = req.body;
  if (!message) {
    return res.status(400).json({ error: "Message text is required" });
  }

  const { username, basedIn, homeSituation } = userContext || {};

  const systemInstructions = `You are ${counselor || 'an Older Sister Mentor'} at Heyvin.
Your goal is to support and advise ${username || 'sister'}, a junior scholar operating under stressful domestic situations in ${basedIn || 'Lagos, Nigeria'}.
She is living with: ${homeSituation || 'relatives'} and dealing with: "${category || 'Generic family pressure'}".

Analyze her situation and write a deeply empathetic, highly encouraging, and strictly practical message. 
Keep your response concise (between 80 to 140 words).

In your answer:
1. Speak with intense empathy, warmth, and sisterly care, acknowledging how difficult it is to balance intense research/software studies with intensive home or chore and electrical blackout responsibilities.
2. Provide a concrete, tactical solution (e.g., an exact speech script she can use, how to negotiate a clear study window, or how to buffer spontaneous requests politely).
3. Do not sound like a clinical chatbot. Use authentic local framing (e.g., if Lagos, speak directly about power generator cuts, heavy traffic, and respectful Nigerian family setups. If Delhi, talk about library slots, sibling interruptions, and Indian academic intensity).
4. Do not include excessive bulleted bullet-points. Format as 2-3 short, beautifully spaced human-like paragraphs. No generic marketing or motivational buzzwords.`;

  const inputContext = `User message: "${message}"
Domestic background: Living in ${basedIn || 'Lagos'}, situation: "${homeSituation || 'spontaneous chores'}".`;

  const ai = getAI();
  if (!ai) {
    // High-quality personalized local counselor fallback (silent simulation)
    let fallbackReply = `Sister, I hear you so clearly. Protecting your time in ${basedIn || "Lagos"} is a daily battle. Remember, saying 'I will handle this chore immediately at 12:00 PM once this homework module is submitted' is far more effective than an abrupt argument. Refocus on your morning slot, we have your back.`;
    
    if (String(basedIn).toLowerCase() === "india" || String(counselor).toLowerCase().includes("devika")) {
      fallbackReply = `I understand completely, dear. In Delhi, libraries and silent rooftop slots are our sacred shields. When noisy family functions arise, prepare a simple, elegant 'No' script ahead of time. Your technical degree is the key to your future. Try to study for 45 minutes without looking at chat alerts, and we will talk again.`;
    } else if (String(category).toLowerCase().includes("power") || String(category).toLowerCase().includes("utility")) {
      fallbackReply = `Utility stress is real and exhausting. Try to pre-download lectures and compile code offline. Safeguard your phone's battery strictly for study modules and configure an alarm for 5:30 AM before household noise schedules commence. You are doing so well!`;
    }

    return res.json({
      reply: fallbackReply,
      success: true,
      note: "local-simulation"
    });
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: [{ role: "user", parts: [{ text: inputContext }] }],
        config: {
          systemInstruction: systemInstructions,
          temperature: 0.8
        }
      }),
      5000,
      "Older Sister connection timed out"
    );

    res.json({ reply: response.text || "", success: true });
  } catch (error: any) {
    console.warn("[Hotline AI Response Failed] Fallback selected:", error.message || error);
    
    // Fallback engine
    let fallbackReply = `Sister, I hear you so clearly. Protecting your time in Lagos is a daily battle. Remember, saying 'I will handle this chore immediately at 12:00 PM once this homework module is submitted' is far more effective than an abrupt argument. Refocus on your morning slot, we have your back.`;
    
    if (String(basedIn).toLowerCase() === "india" || String(counselor).toLowerCase().includes("devika")) {
      fallbackReply = `I understand completely, dear. In Delhi, libraries and silent rooftop slots are our sacred shields. When noisy family functions arise, prepare a simple, elegant 'No' script ahead of time. Your technical degree is the key to your future. Try to study for 45 minutes without looking at chat alerts, and we will talk again.`;
    } else if (String(category).toLowerCase().includes("power") || String(category).toLowerCase().includes("utility")) {
      fallbackReply = `Utility stress is real and exhausting. Try to pre-download lectures and compile code offline. Safeguard your phone's battery strictly for study modules and configure an alarm for 5:30 AM before household noise schedules commence. You are doing so well!`;
    }

    res.json({ reply: fallbackReply, success: false, note: "counselor-fallback-applied" });
  }
});

// Setup Vite Dev server / Serve built files in production
async function start() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Heyvin Server] running on http://localhost:${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
  });
}

if (!process.env.VERCEL) {
  start();
}

export default app;
