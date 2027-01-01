import type { UserProfile } from "../types";
import { summarize } from "./patterns";

/** Who wrote an answer: Gemini, Heyvin's own built-in words, or the safety message. */
export type Source = "ai" | "built-in" | "safety";

/** Asks one of the server's AI routes. Throws an Error with a message that can be shown. */
export async function askServer<T>(route: string, body: unknown): Promise<T & { source: Source }> {
  let response: Response;
  try {
    response = await fetch(`/api/${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Heyvin could not be reached. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message || data?.error || "Something went wrong. Please try again.");
  return data;
}

/** The only things about a person that are sent with an AI request: no email, no notes, no journal. */
export function aboutMe(user: UserProfile, days?: number) {
  return {
    username: user.username,
    based_in: user.based_in,
    home_situation: user.home_situation,
    primary_goal: user.primary_goal,
    ...summarize(user.uid, days),
  };
}

const asked = new Map<string, Promise<unknown>>();

/** Like askServer, but the same question is asked only once while the page is open. */
export function askOnce<T>(route: string, body: unknown): Promise<T & { source: Source }> {
  const question = route + JSON.stringify(body);
  const before = asked.get(question);
  if (before) return before as Promise<T & { source: Source }>;
  const answer = askServer<T>(route, body);
  asked.set(question, answer);
  answer.catch(() => asked.delete(question)); // ask again after a failure
  return answer;
}
