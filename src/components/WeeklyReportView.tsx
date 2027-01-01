import { useState, useEffect } from "react";
import { FileText, Sparkles, RefreshCw, Image, Share2, CheckCircle } from "lucide-react";
import { WeeklyReport, UserProfile } from "../types";
import { db } from "../lib/storage";
import { weekStart } from "../lib/dates";
import { currentScore } from "../lib/score";
import { aboutMe, askServer } from "../lib/api";
import { WrittenBy } from "./WrittenBy";

interface WeeklyReportViewProps {
  user: UserProfile;
  stealthActive: boolean;
}

export default function WeeklyReportView({ user, stealthActive }: WeeklyReportViewProps) {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [history, setHistory] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [showScreenshot, setShowScreenshot] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const thisWeek = weekStart();

  // Load from db on mount
  useEffect(() => {
    loadReports();
  }, [user.uid]);

  const loadReports = () => {
    const list = db.get<WeeklyReport>(user.uid, "weekly_reports");
    setHistory(list);
    
    setReport(list.find(r => r.week_start === thisWeek) ?? null);
  };

  const generateReport = async () => {
    setLoading(true);
    setErrorNotice(null);
    try {
      const score = currentScore(user.uid).score;
      const me = aboutMe(user, 7);
      const data = await askServer<{ report: string }>("generate-report", { userData: { ...me, score } });
      const newReport: WeeklyReport = {
        id: Math.random().toString(36).slice(2, 11),
        user_id: user.uid,
        week_start: thisWeek,
        report_text: data.report,
        score,
        hours_reclaimed: me.hoursReclaimed,
        created_at: new Date().toISOString(),
        check_ins: me.checkIns,
        source: data.source,
      };
      // One report for each week: writing it again replaces it.
      const others = db.get<WeeklyReport>(user.uid, "weekly_reports").filter(r => r.week_start !== thisWeek);
      db.save(user.uid, "weekly_reports", [...others, newReport]);
      loadReports();
    } catch (error) {
      setErrorNotice((error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // Parsing report text into the 4 requested sections
  // Each starts with: "This Week: ", "What's Working: ", "Next Week's Forecast: ", "Your Sovereignty Move: "
  const parseReport = (text: string) => {
    const sectionsObj = {
      thisWeek: "",
      whatsWorking: "",
      forecast: "",
      move: ""
    };

    if (!text) return sectionsObj;

    // Split by newline and attempt sorting
    const blocks = text.split(/\n+/);
    blocks.forEach(block => {
      if (block.startsWith("This Week:") || block.startsWith("This Week") || block.includes("This Week:")) {
        sectionsObj.thisWeek = block.replace(/This Week:\s*/i, "");
      } else if (block.startsWith("What's Working:") || block.startsWith("What's Working") || block.includes("What's Working:")) {
        sectionsObj.whatsWorking = block.replace(/What's Working:\s*/i, "");
      } else if (block.startsWith("Next Week's Forecast:") || block.startsWith("Next Week's Forecast") || block.includes("Forecast:")) {
        sectionsObj.forecast = block.replace(/Next Week's Forecast:\s*/i, "").replace(/Forecast:\s*/i, "");
      } else if (block.startsWith("Your Sovereignty Move:") || block.startsWith("Your Sovereignty Move") || block.includes("Sovereignty Move:")) {
        sectionsObj.move = block.replace(/Your Sovereignty Move:\s*/i, "").replace(/Sovereignty Move:\s*/i, "");
      }
    });

    // If parsing failed to find blocks (e.g. model output didn't use perfect separators), slice it up
    if (!sectionsObj.thisWeek && blocks.length >= 4) {
      sectionsObj.thisWeek = blocks[0];
      sectionsObj.whatsWorking = blocks[1];
      sectionsObj.forecast = blocks[2];
      sectionsObj.move = blocks[3];
    } else if (!sectionsObj.thisWeek) {
      // Just split by paragraph or sentences
      sectionsObj.thisWeek = text.slice(0, Math.floor(text.length / 4));
      sectionsObj.whatsWorking = text.slice(Math.floor(text.length / 4), Math.floor(text.length / 2));
      sectionsObj.forecast = text.slice(Math.floor(text.length / 2), Math.floor(3 * text.length / 4));
      sectionsObj.move = text.slice(Math.floor(3 * text.length / 4));
    }

    return sectionsObj;
  };

  const currentParsed = parseReport(report?.report_text || "");

  const handleShareClipboard = () => {
    setCopiedLink(true);
    navigator.clipboard.writeText(`I protected ${report?.hours_reclaimed ?? 0} hours of focus time this week. Sovereignty score: ${report?.score ?? 0}. Counted with Heyvin.`);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSelectHistoryReport = (hist: WeeklyReport) => {
    setReport(hist);
  };

  return (
    <div id="weekly_report_container" className="space-y-6 max-w-4xl mx-auto">
      {/* Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className={`text-2xl font-bold tracking-tight ${stealthActive ? "font-sans text-gray-900" : "font-serif text-amber-900"}`}>
            {stealthActive ? "Weekly Study Syllabus" : "Weekly Sovereignty Report"}
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {stealthActive ? "Academic review metrics and productivity performance digests." : "A look back at your week, from your own check-ins."}
          </p>
        </div>
        
        {(!report || report.week_start === thisWeek) && (
          <button
            onClick={generateReport}
            disabled={loading}
            className={`px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 ${
              stealthActive 
                ? "bg-blue-600 hover:bg-blue-700 text-white" 
                : "bg-amber-900 hover:bg-amber-950 text-orange-50"
            }`}
          >
            {loading ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {loading ? "Writing..." : report ? "Write it again" : "Write this week's report"}
          </button>
        )}
      </div>

      {errorNotice && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-sans flex items-center gap-2">
          <span>{errorNotice}</span>
        </div>
      )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-20 space-y-4">
          <div className={`w-8 h-8 border-4 border-t-transparent rounded-full animate-spin ${stealthActive ? "border-blue-600" : "border-amber-900"}`} />
          <p className="text-xs text-gray-500 font-medium animate-pulse">Reading your week...</p>
        </div>
      )}

      {/* Report Showcase */}
      {report && !loading && (
        <div className="space-y-6">
          {/* Dashboard Header Bar */}
          <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            stealthActive ? "bg-white border-gray-200" : "bg-[#FEFAF6] border-orange-100/50"
          }`}>
            <div>
              <span className={`text-lg font-bold font-serif ${stealthActive ? "font-sans text-gray-800" : "text-amber-950"}`}>
                Week of {new Date(`${report.week_start}T12:00:00`).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" })}
              </span>
              {report.check_ins !== undefined && (
                <p className="text-xs text-gray-500 mt-0.5">From {report.check_ins} check-in{report.check_ins === 1 ? "" : "s"}</p>
              )}
              <WrittenBy source={report.source} className="mt-0.5" />
            </div>
            <div className="flex items-center gap-3">
              <div className={`px-3 py-1 rounded-full text-xs font-bold ${
                stealthActive ? "bg-blue-50 text-blue-700 border border-blue-100" : "bg-orange-50 text-amber-800 border border-orange-100"
              }`}>
                Score: {report.score} pts
              </div>
              <div className="px-3 py-1 rounded-full bg-green-50 text-green-700 border border-green-100 text-xs font-bold">
                {report.hours_reclaimed} hrs reclaimed
              </div>
            </div>
          </div>

          {/* 4 Prose blocks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* This Week */}
            <div className={`p-5 rounded-2xl border bg-white ${
              stealthActive ? "border-l-4 border-l-blue-600 border-gray-100 shadow-sm" : "border-l-4 border-l-orange-400/80 border-[#fedbd0]/50 shadow-sm"
            }`}>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">This Week</h4>
              <p className="text-xs text-gray-700 leading-relaxed font-sans">{currentParsed.thisWeek}</p>
            </div>

            {/* What's Working */}
            <div className={`p-5 rounded-2xl border bg-white ${
              stealthActive ? "border-l-4 border-l-green-600 border-gray-100 shadow-sm" : "border-l-4 border-l-teal-400/80 border-[#fedbd0]/50 shadow-sm"
            }`}>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">What's Working</h4>
              <p className="text-xs text-gray-700 leading-relaxed font-sans">{currentParsed.whatsWorking}</p>
            </div>

            {/* Next Week's Forecast */}
            <div className={`p-5 rounded-2xl border bg-white ${
              stealthActive ? "border-l-4 border-l-purple-600 border-gray-100 shadow-sm" : "border-l-4 border-l-amber-500/80 border-[#fedbd0]/50 shadow-sm"
            }`}>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">What's Next (Forecast)</h4>
              <p className="text-xs text-gray-700 leading-relaxed font-sans">{currentParsed.forecast}</p>
            </div>

            {/* Your Sovereignty Move */}
            <div className={`p-5 rounded-2xl border bg-white ${
              stealthActive ? "border-l-4 border-l-rose-500 border-gray-100 shadow-sm" : "border-l-4 border-l-[#E28E75] border-[#fedbd0]/50 shadow-sm"
            }`}>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Your Sovereignty Move</h4>
              <p className="text-xs text-gray-700 leading-relaxed font-sans font-medium">{currentParsed.move}</p>
            </div>
          </div>

          {/* Shareable Insight screenshot widget */}
          <div className="flex flex-col gap-4">
            <button
              onClick={() => setShowScreenshot(!showScreenshot)}
              className={`w-fit px-4 py-2 rounded-xl text-xs font-medium border flex items-center gap-2 transition-all cursor-pointer ${
                stealthActive ? "border-gray-200 bg-white hover:bg-gray-50 text-gray-700" : "border-orange-100 bg-[#FEFAF6]/50 hover:bg-orange-50 text-amber-900"
              }`}
            >
              <Image size={14} className="text-gray-500" />
              {showScreenshot ? "Hide Shareable Card" : "View Shareable Poster Mockup"}
            </button>

            {showScreenshot && (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl flex flex-col md:flex-row gap-6">
                {/* Visual poster to screenshot */}
                <div id="screenshot-card" className="w-full max-w-sm rounded-2xl p-6 bg-gradient-to-br from-[#E28E75] to-[#B06450] text-[#FFF4F0] min-h-[300px] flex flex-col justify-between shadow-xl">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-widest bg-white/10 px-2.5 py-1 rounded-full">
                      Heyvin AI · SUCCESS AUDIT
                    </span>
                    <h5 className="text-[32px] font-bold font-serif leading-tight mt-6 tracking-tight">
                      Reclaimed {report.hours_reclaimed} Hrs
                    </h5>
                    <p className="text-xs opacity-90 mt-2 leading-relaxed">
                      "Because the woman who protects her study hours is not being selfish. She is strategic."
                    </p>
                  </div>
                  <div className="flex items-end justify-between border-t border-white/10 pt-4 mt-6">
                    <div>
                      <span className="text-[10px] uppercase opacity-75 font-mono">SOVEREIGNTY SCORE</span>
                      <p className="text-lg font-bold font-serif">{report.score} pts</p>
                    </div>
                    <span className="text-[11px] font-bold tracking-widest opacity-80 uppercase leading-none pb-1">
                      HEYVIN
                    </span>
                  </div>
                </div>

                {/* Info actions */}
                <div className="flex-1 flex flex-col justify-center space-y-4">
                  <div>
                    <h6 className="text-xs font-bold uppercase text-gray-500 mb-1">Share Achievement</h6>
                    <p className="text-xs text-gray-500 leading-relaxed">
                      Your journal and check-ins stay in this browser. Share only what you choose, like this card.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleShareClipboard}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-white border cursor-pointer hover:bg-gray-50 transition-all flex items-center gap-2"
                    >
                      {copiedLink ? <CheckCircle size={14} className="text-green-600" /> : <Share2 size={14} className="text-gray-500" />}
                      {copiedLink ? "Copied Poster Stats!" : "Copy stats to clipboard"}
                    </button>
                    <p className="text-[10px] text-gray-400">Screenshot left card to post on story!</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Historical reports list */}
      {history.length > 0 && (
        <div className="pt-4 border-t border-gray-100">
          <h4 className={`text-xs font-bold uppercase tracking-wider mb-3 ${stealthActive ? "text-gray-500" : "text-amber-800"}`}>
            Past Weekly Reports History
          </h4>
          <div className="divide-y divide-gray-50 max-h-40 overflow-y-auto">
            {history.map((hist, index) => (
              <div
                key={hist.id || index}
                onClick={() => handleSelectHistoryReport(hist)}
                className={`py-2 px-3 text-xs flex justify-between items-center rounded-lg cursor-pointer transition-all ${
                  report?.id === hist.id ? "bg-orange-50/50 font-medium text-amber-900" : "hover:bg-gray-50 text-gray-600"
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileText size={12} className="text-gray-400" />
                  <span>Week Start: {hist.week_start}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono">{hist.score} pts</span>
                  <span className="text-gray-400">({hist.hours_reclaimed} hrs reclaimed)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
