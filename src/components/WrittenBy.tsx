import type { Source } from "../lib/api";

/** Says who wrote an answer, so that nobody takes built-in words for AI, or AI for a person. */
export function WrittenBy({ source, className = "" }: { source?: Source; className?: string }) {
  if (!source || source === "safety") return null;
  return (
    <p className={`text-[11px] text-gray-500 font-sans not-italic ${className}`}>
      {source === "ai"
        ? "Written by AI (Google Gemini). It can be wrong."
        : "The AI is not available right now, so this is a built-in answer."}
    </p>
  );
}
