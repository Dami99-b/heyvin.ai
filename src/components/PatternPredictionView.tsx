import { useEffect, useState } from "react";
import { Lightbulb, Lock } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CheckIn, UserProfile } from "../types";
import { db } from "../lib/storage";
import { CHECK_INS_NEEDED, calmestTimes, stressByPart } from "../lib/patterns";
import { aboutMe, askOnce, type Source } from "../lib/api";
import { WrittenBy } from "./WrittenBy";

interface PatternPredictionViewProps {
  user: UserProfile;
  stealthActive: boolean;
}

export default function PatternPredictionView({ user, stealthActive }: PatternPredictionViewProps) {
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [insight, setInsight] = useState<{ text: string; source?: Source } | null>(null);

  useEffect(() => {
    const logged = db.get<CheckIn>(user.uid, "check_ins");
    setCheckIns(logged);
    setInsight(null);
    if (logged.length < CHECK_INS_NEEDED) return;
    let current = true;
    askOnce<{ insights: string }>("pattern-insights", { userData: aboutMe(user) })
      .then((data) => current && setInsight({ text: data.insights, source: data.source }))
      .catch((error: Error) => current && setInsight({ text: error.message }));
    return () => { current = false; };
  }, [user.uid]);

  if (checkIns.length < CHECK_INS_NEEDED) {
    return (
      <div id="predict-locked-container" className="flex flex-col items-center justify-center py-20 text-center max-w-md mx-auto space-y-4">
        <div className="w-16 h-16 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-orange-400">
          <Lock size={28} />
        </div>
        <h2 className="text-lg font-bold font-serif text-amber-950">{stealthActive ? "Not enough entries yet" : "Your patterns will show up here"}</h2>
        <p className="text-sm text-gray-500 leading-relaxed font-sans">
          Log at least <strong>{CHECK_INS_NEEDED} check-ins</strong> at different times of day. Heyvin then shows when your home is usually calm and when it is not.
        </p>
        <div className="text-xs bg-orange-50 px-4 py-2 rounded-full font-bold text-amber-800">
          {checkIns.length} of {CHECK_INS_NEEDED} check-ins
        </div>
      </div>
    );
  }

  const parts = stressByPart(user.uid);
  const calm = calmestTimes(user.uid);
  const card = stealthActive ? "bg-white border-gray-200 shadow-sm" : "bg-[#FEFAF6] border-orange-100/60 shadow-sm";
  const heading = `text-xs font-bold uppercase tracking-wider ${stealthActive ? "text-gray-500" : "text-amber-800"}`;

  return (
    <div id="pattern_prediction_container" className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h2 className={`text-2xl font-bold tracking-tight ${stealthActive ? "font-sans text-gray-900" : "font-serif text-amber-900"}`}>
          {stealthActive ? "Study Hours by Time of Day" : "Your Patterns"}
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Averages of your own {checkIns.length} check-ins. The more you log, the more you can trust them.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className={`p-6 rounded-2xl border ${card}`}>
          <h3 className={`${heading} mb-4`}>Average stress by time of day</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={parts} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f1f1" />
                <XAxis dataKey="name" stroke="#6b7280" tick={{ fontSize: 10 }} />
                <YAxis stroke="#6b7280" domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Tooltip
                  formatter={(value, _name, item) => [`${value}% from ${item?.payload?.count} check-in${item?.payload?.count === 1 ? "" : "s"}`, "Stress"]}
                  labelFormatter={(name) => parts.find((part) => part.name === name)?.hours ?? name}
                  contentStyle={{ borderRadius: "10px", fontSize: "12px", backgroundColor: "#fff", border: "1px solid #ddd" }}
                />
                <Bar dataKey="stress" isAnimationActive={false} fill={stealthActive ? "#2563EB" : "#E28E75"} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-gray-500 text-center mt-2">A gap means you have no check-in for that time yet.</p>
        </div>

        <div className="space-y-3">
          <h3 className={heading}>Your calmest times</h3>
          {calm.map((part) => (
            <div key={part.name} className="p-4 bg-white border border-gray-100 rounded-xl flex justify-between items-center gap-3">
              <div>
                <p className="text-sm font-bold text-gray-800">{part.hours}</p>
                <p className="text-xs text-gray-500 mt-0.5">From {part.count} check-in{part.count === 1 ? "" : "s"}</p>
              </div>
              <span className="text-xs font-bold text-green-700 bg-green-50 px-2.5 py-1 rounded-full whitespace-nowrap">{part.stress}% stress</span>
            </div>
          ))}
        </div>
      </div>

      <div className={`p-5 rounded-2xl border bg-white border-l-4 ${stealthActive ? "border-gray-100 border-l-blue-600" : "border-orange-100/50 border-l-[#EDB870]"}`}>
        <div className="flex items-center gap-1 text-xs uppercase tracking-wider text-gray-500 mb-2 font-bold font-sans">
          <Lightbulb size={12} className={stealthActive ? "text-blue-600" : "text-[#EDB870]"} />
          <span>What this says</span>
        </div>
        <p className={`text-sm text-gray-700 leading-relaxed font-sans ${insight ? "" : "animate-pulse"}`}>{insight?.text ?? "Reading your check-ins..."}</p>
        <WrittenBy source={insight?.source} className="mt-2" />
      </div>
    </div>
  );
}
