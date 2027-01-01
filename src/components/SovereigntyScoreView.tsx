import { Award, Crown } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { gradeFor, weeklyScores } from "../lib/score";

interface SovereigntyScoreViewProps {
  userId: string;
  stealthActive: boolean;
}

const date = (day: Date) => day.toLocaleDateString("en", { day: "numeric", month: "short" });

export default function SovereigntyScoreView({ userId, stealthActive }: SovereigntyScoreViewProps) {
  const weeks = weeklyScores(userId);
  const now = weeks[weeks.length - 1];
  const before = weeks[weeks.length - 2];
  const best = weeks.reduce((a, b) => (b.score > a.score ? b : a));
  const grade = gradeFor(now.score);

  const accent = stealthActive ? "#2563EB" : "#E28E75";
  const card = stealthActive ? "bg-white border-gray-200" : "bg-[#FEFAF6]/60 border-orange-100/60";
  const heading = `text-sm font-semibold uppercase tracking-wider ${stealthActive ? "text-gray-500" : "text-amber-800"}`;
  const number = `font-bold ${stealthActive ? "font-sans text-gray-800" : "font-serif text-amber-950"}`;
  const radius = 58;
  const around = 2 * Math.PI * radius;

  const parts = [
    { name: "Check-ins", value: now.consistency, max: 25, goal: "5 days of the last 7" },
    { name: "Time protected", value: now.protection, max: 30, goal: "14 hours in 7 days" },
    { name: "Hard days", value: now.resilience, max: 25, goal: "An hour of study on stressful days, and tasks finished" },
    { name: "Progress", value: now.growth, max: 20, goal: "More than the 7 days before" },
  ];

  return (
    <div id="sovereignty_score_container" className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h2 className={`text-2xl tracking-tight ${number}`}>{stealthActive ? "Study Score" : "Sovereignty Score"}</h2>
        <p className="text-sm text-gray-500 mt-1">The last seven days, worked out from your own check-ins and tasks.</p>
      </div>

      <div className={`grid grid-cols-1 md:grid-cols-12 gap-6 p-6 rounded-2xl border ${card}`}>
        <div className="md:col-span-4 relative w-44 h-44 mx-auto">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 144 144" aria-hidden="true">
            <circle cx="72" cy="72" r={radius} fill="none" stroke="#F1ECE6" strokeWidth="10" />
            <circle
              cx="72" cy="72" r={radius} fill="none" stroke={accent} strokeWidth="10" strokeLinecap="round"
              strokeDasharray={around} strokeDashoffset={around * (1 - now.score / 100)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-4xl ${number}`}>{now.score}</span>
            <span className="text-xs text-gray-500">out of 100</span>
          </div>
        </div>

        <div className="md:col-span-8 flex flex-col justify-center space-y-3">
          <p className={`text-lg flex items-center gap-2 ${number}`}>
            {!stealthActive && <Crown size={16} className="text-[#C9983A]" />} {stealthActive ? grade.cover : grade.name}
          </p>
          <p className="text-sm text-gray-600 leading-relaxed">{grade.text}</p>
          <p className="text-sm text-gray-600">
            {before
              ? now.score === before.score
                ? "The same as the seven days before."
                : `${Math.abs(now.score - before.score)} points ${now.score > before.score ? "more" : "less"} than the seven days before.`
              : "Your first seven days. Next week you can compare."}
          </p>
        </div>
      </div>

      <div>
        <h3 className={`${heading} mb-3`}>Where the points come from</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {parts.map((part) => (
            <div key={part.name} className={`p-4 rounded-xl border ${card}`}>
              <p className="text-xs font-semibold text-gray-600">{part.name}</p>
              <p className={`text-xl mt-1 ${number}`}>
                {part.value}<span className="text-sm font-normal text-gray-500"> of {part.max}</span>
              </p>
              <div className="w-full bg-gray-100 h-1.5 rounded-full mt-2 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${(100 * part.value) / part.max}%`, backgroundColor: accent }} />
              </div>
              <p className="text-xs text-gray-500 mt-2 leading-snug">{part.goal}</p>
            </div>
          ))}
        </div>
      </div>

      {weeks.length > 1 && (
        <div className={`p-6 rounded-2xl border ${card}`}>
          <h3 className={`${heading} mb-4`}>Week by week</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeks.map((week) => ({ name: date(week.ends), score: week.score }))} margin={{ top: 10, right: 30, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="name" stroke="#6B7280" tick={{ fontSize: 11 }} />
                <YAxis stroke="#6B7280" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => [value, "Score"]}
                  labelFormatter={(day) => `7 days to ${day}`}
                  contentStyle={{ borderRadius: "12px", border: "1px solid #fedbd0", backgroundColor: "#ffffff" }}
                />
                <Line type="monotone" dataKey="score" isAnimationActive={false} stroke={accent} strokeWidth={3} dot={{ r: 4, stroke: accent, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="flex items-center gap-2 mt-4 text-xs text-gray-600">
            <Award size={14} /> Your best: {best.score} points, in the seven days to {date(best.ends)}.
          </p>
        </div>
      )}
    </div>
  );
}
