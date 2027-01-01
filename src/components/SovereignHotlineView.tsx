import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Compass, CornerDownLeft, Heart, Loader2, Send } from "lucide-react";
import type { UserProfile } from "../types";
import { aboutMe, askServer, type Source } from "../lib/api";
import { WrittenBy } from "./WrittenBy";

interface Message {
  id: string;
  from: "me" | "mentor";
  text: string;
  at: string;
  source?: Source;
}

const TOPICS = [
  { name: "Interruptions at home", icon: CornerDownLeft, hint: "Chores that arrive in the middle of a lecture." },
  { name: "Talking to family", icon: Heart, hint: "Getting your study hours respected." },
  { name: "Power cuts", icon: Compass, hint: "Planning around light and generator times." },
  { name: "Exam panic", icon: AlertCircle, hint: "Too much syllabus and too little time." },
];

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export const SovereignHotlineView: React.FC<{ user: UserProfile; stealthActive: boolean }> = ({ user, stealthActive }) => {
  const storageKey = `heyvin_support_messages_${user.uid}`;
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      // Chats saved by older versions have another shape and are left out.
      return (JSON.parse(localStorage.getItem(storageKey) || "[]") as Message[]).filter((m) => m.from);
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState("");
  const [topic, setTopic] = useState(TOPICS[0].name);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(messages));
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [messages, storageKey]);

  const add = (message: Omit<Message, "id" | "at">) =>
    setMessages((all) => [...all, { ...message, id: crypto.randomUUID(), at: new Date().toISOString() }]);

  const send = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    add({ from: "me", text });
    setInput("");
    setError("");
    setLoading(true);
    try {
      const data = await askServer<{ reply: string }>("support/message", { message: text, category: topic, userData: aboutMe(user) });
      add({ from: "mentor", text: data.reply, source: data.source });
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto py-6 px-2 sm:px-6 font-sans text-left space-y-6 animate-fadeIn">
      <div className="border-b border-orange-100 pb-5 space-y-2">
        <h2 className="text-2xl sm:text-3xl font-serif font-black text-amber-950 tracking-tight">
          {stealthActive ? "Study Support Desk" : "AI Mentor"}
        </h2>
        <p className="text-sm text-[#7A6860] leading-relaxed max-w-2xl">
          {stealthActive
            ? "Ask for help with planning and workload."
            : "Describe what is getting in the way, and get an idea of what to do or the words to say."}
        </p>
        <p className="text-xs text-[#4A3932] bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed max-w-2xl">
          {stealthActive
            ? "Answers are written by AI (Google Gemini) and can be wrong."
            : "This is an AI, not a person and not a counsellor. What you send goes to Google Gemini to write the answer. If you are in danger, call your local emergency number: 112 in Nigeria and India, 911 in Mexico."}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-gray-100 shadow-xs space-y-2">
          <h3 className="text-xs font-bold uppercase text-gray-500 tracking-wider">What is it about?</h3>
          {TOPICS.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={topic === item.name}
              onClick={() => setTopic(item.name)}
              className={`w-full text-left p-3 rounded-xl border text-xs transition-all cursor-pointer ${
                topic === item.name ? "border-[#7C2D3E] bg-[#7C2D3E]/5" : "border-gray-100 bg-white hover:bg-gray-50"
              }`}
            >
              <span className="flex items-center gap-2 font-bold text-amber-950">
                <item.icon size={13} className={topic === item.name ? "text-[#7C2D3E]" : "text-gray-400"} />
                {item.name}
              </span>
              <span className="text-[11px] text-[#7A6860] block mt-1 leading-normal">{item.hint}</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 bg-white border border-gray-100 rounded-2xl shadow-sm flex flex-col h-[540px]">
          <div ref={list} className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
            {messages.length === 0 && (
              <p className="text-gray-500 text-center pt-16 px-6 leading-relaxed">
                For example: "My mother wants me to help cook for a family meeting, but I have an exam tomorrow."
              </p>
            )}
            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.from === "me" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl p-3.5 leading-relaxed shadow-xs ${
                    message.from === "me" ? "bg-[#7C2D3E] text-white rounded-tr-none" : "bg-[#FAF7F2] text-gray-800 border border-orange-100/40 rounded-tl-none"
                  }`}
                >
                  <p className="whitespace-pre-line">{message.text}</p>
                  <div className={`flex flex-wrap items-end justify-between gap-x-4 mt-2 text-[11px] ${message.from === "me" ? "text-rose-100" : "text-gray-500"}`}>
                    <WrittenBy source={message.source} />
                    <span>{time(message.at)}</span>
                  </div>
                </div>
              </div>
            ))}
            {loading && (
              <p className="flex items-center gap-2 text-gray-500 text-xs">
                <Loader2 size={13} className="animate-spin text-[#7C2D3E]" /> Writing an answer...
              </p>
            )}
            {error && <p role="alert" className="text-xs text-red-800 bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>}
          </div>

          <form onSubmit={send} className="p-4 border-t border-gray-100 flex gap-2.5 items-end">
            <textarea
              aria-label="Your message"
              value={input}
              maxLength={2000}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) void send(e); }}
              placeholder="What is happening?"
              className="flex-1 min-w-0 p-3 h-18 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#7C2D3E]/10 focus:outline-none text-gray-800 placeholder-gray-400 resize-none"
            />
            <button
              type="submit"
              aria-label="Send"
              disabled={loading || !input.trim()}
              className="p-3.5 rounded-xl bg-[#7C2D3E] hover:bg-[#60202e] disabled:opacity-35 text-white shadow-md transition-all cursor-pointer"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
