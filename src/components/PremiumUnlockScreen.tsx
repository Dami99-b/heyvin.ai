import React from "react";
import { ArrowRight, BookText, Crown, FileText, MapIcon, MessageSquare, Moon } from "lucide-react";

const FEATURES = [
  { icon: BookText, name: "Journal", text: "Write freely and get a short AI reflection on each entry." },
  { icon: FileText, name: "Weekly report", text: "Your week in four short sections, from your own check-ins." },
  { icon: MapIcon, name: "Heatmap and patterns", text: "When your home is usually calm, and when it is not." },
  { icon: MessageSquare, name: "AI Mentor", text: "Ideas and exact words for the hard conversations." },
  { icon: Moon, name: "Dark theme", text: "For studying late at night." },
];

/** Shown in front of the Premium screens. Nothing is sold in this prototype. */
export const PremiumUnlockScreen: React.FC<{ onUnlock: () => void; featureName: string }> = ({ onUnlock, featureName }) => (
  <div id="premium_unlock_screen" className="w-full max-w-4xl mx-auto py-8 px-4 font-sans text-left animate-fadeIn">
    <div className="bg-gradient-to-br from-amber-950 via-[#40121a] to-amber-900 text-orange-50 rounded-2xl p-6 sm:p-10 border border-amber-500/30 shadow-2xl space-y-6">
      <div className="space-y-3">
        <h2 className="text-3xl font-serif font-black tracking-tight text-white flex items-center gap-3">
          <Crown size={26} className="text-amber-400 shrink-0" /> Heyvin Premium
        </h2>
        <p className="text-sm text-rose-100 leading-relaxed max-w-xl">
          <strong className="text-amber-300">{featureName}</strong> is part of Premium. Turn it on to use these:
        </p>
      </div>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 py-5 border-y border-white/10">
        {FEATURES.map(({ icon: Icon, name, text }) => (
          <li key={name} className="flex gap-3 items-start">
            <span className="p-2 bg-amber-500/10 text-amber-400 rounded-lg shrink-0"><Icon size={15} /></span>
            <span>
              <span className="font-bold text-white text-sm block">{name}</span>
              <span className="text-rose-200/90 text-xs leading-relaxed block">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-rose-100">Free while this is a prototype. No card and no payment.</p>
        <button
          type="button"
          onClick={onUnlock}
          className="py-3.5 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 transition-all font-bold text-amber-950 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          Turn on Premium <ArrowRight size={14} />
        </button>
      </div>
    </div>
  </div>
);
