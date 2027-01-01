import { useState, useEffect } from "react";
import { db } from "../lib/storage";
import { dayOf } from "../lib/dates";
import { askOnce, type Source } from "../lib/api";
import { WrittenBy } from "./WrittenBy";
import { Sparkles, Loader2 } from "lucide-react";

interface BriefingRecord {
  id: string;
  user_id: string;
  briefing_date: string; // YYYY-MM-DD
  content: string;
  created_at: string;
}

interface MorningBriefingCardProps {
  userId: string;
  stealthActive: boolean;
  pendingTasksCount: number;
  calmestTime?: string;
  lastJournalMood?: string;
}

export function MorningBriefingCard({
  userId,
  stealthActive,
  pendingTasksCount,
  calmestTime,
  lastJournalMood
}: MorningBriefingCardProps) {
  const [briefingText, setBriefingText] = useState<string>("");
  const [source, setSource] = useState<Source | undefined>();
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadOrCreateBriefing() {
      setLoading(true);
      const todayStr = dayOf(new Date());
      
      // Try to read from db cache
      const cached = db.get<BriefingRecord>(userId, "daily_briefings");
      const todayBrief = cached.find((b) => b.briefing_date === todayStr);

      if (todayBrief) {
        setBriefingText(todayBrief.content);
        setSource("ai");
        setLoading(false);
        return;
      }

      try {
        const data = await askOnce<{ briefing: string }>("morning-briefing", {
          userData: {
            dayOfWeek: new Date().toLocaleDateString("en", { weekday: "long" }),
            pendingTaskCount: pendingTasksCount,
            calmestTime,
            lastJournalMood,
          },
        });
        setBriefingText(data.briefing);
        setSource(data.source);
        if (data.source === "ai") { // one AI note a day is enough
          db.upsert<BriefingRecord>(userId, "daily_briefings", {
            id: Math.random().toString(36).substring(2, 11), user_id: userId, briefing_date: todayStr,
            content: data.briefing, created_at: new Date().toISOString(),
          });
        }
      } catch (error) {
        setBriefingText((error as Error).message);
        setSource(undefined);
      } finally {
        setLoading(false);
      }
    }

    loadOrCreateBriefing();
  }, [userId]); // once a day, not again for every task that is ticked off

  const readableDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric"
  });

  return (
    <div className="bg-white border-l-4 border-l-[#7C2D3E] border-y border-r border-[#EDE8E0] rounded-r-xl rounded-l-md p-6 shadow-sm space-y-3 relative overflow-hidden transition-all">
      {/* Absolute faint background brand indicator */}
      <div className="absolute right-3 top-3 opacity-10 font-serif text-[44px] uppercase select-none leading-none tracking-tighter">
        {stealthActive ? "Plan" : "Brief"}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={15} className={stealthActive ? "text-blue-600" : "text-[#7C2D3E] animate-pulse"} />
          <span className="text-[10px] uppercase font-extrabold tracking-widest text-[#7A6860] font-sans">
            {stealthActive ? "DAILY PLANNING MEMO" : "TODAY'S MORNING BRIEFING"}
          </span>
        </div>
        <span className="text-[11px] font-mono text-gray-400 font-semibold uppercase">
          {readableDate}
        </span>
      </div>

      {loading ? (
        <div className="py-4 flex items-center gap-3 text-xs text-gray-500 font-sans">
          <Loader2 size={16} className="animate-spin text-[#7C2D3E]" />
          <span>Writing today's note...</span>
        </div>
      ) : (
        <p className="font-serif text-[15px] leading-relaxed text-[#1A1414] italic">
          {briefingText}
        </p>
      )}

      <WrittenBy source={source} />
    </div>
  );
}
