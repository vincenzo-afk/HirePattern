import type { BankQuestion } from "./questions";

export interface Evaluation {
  score: number;               // 0-10
  verdict: "Strong" | "Solid" | "Needs work";
  feedback: string;            // 1-3 sentences on the answer itself
  improve: string[];           // concrete, short
  presence: string | null;     // from the camera frame (framing, eye line, lighting)
  screen: string | null;       // from the shared screen (code / notes visible)
  follow_up: string | null;    // at most one follow-up question
  reply: string;               // what the interviewer says out loud in response (conversational, no score)
  engine: "groq" | "local";
}

export const verdictFor = (s: number): Evaluation["verdict"] => (s >= 7.5 ? "Strong" : s >= 5 ? "Solid" : "Needs work");

const words = (t: string) => t.toLowerCase().match(/[a-z0-9+#]+/g) ?? [];
const STOP = new Set("the a an and or of to in is it for on with that this as be are was by at from you your i we can will".split(" "));

/**
 * Offline evaluator (no AI key): rewards answers that cover the model answer's key terms and have
 * reasonable length. Honest about being a heuristic in its feedback.
 */
export function evaluateLocal(q: BankQuestion, transcript: string): Evaluation {
  const said = new Set(words(transcript));
  const key = Array.from(new Set(words(q.answer).filter((w) => w.length > 3 && !STOP.has(w))));
  const hit = key.filter((w) => said.has(w));
  const coverage = key.length ? hit.length / key.length : 0;
  const n = words(transcript).length;
  const lengthScore = n < 15 ? 0.2 : n < 40 ? 0.6 : n <= 350 ? 1 : 0.8;
  const score = Math.round(Math.min(10, coverage * 7 + lengthScore * 3) * 10) / 10;
  const missed = key.filter((w) => !said.has(w)).slice(0, 4);
  const improve: string[] = [];
  if (n < 40) improve.push("Give a fuller answer: state your approach, then walk through it step by step.");
  if (missed.length) improve.push(`A strong answer would also mention: ${missed.join(", ")}.`);
  if (n > 350) improve.push("Tighten it: lead with the answer, then support it.");
  return {
    score,
    verdict: verdictFor(score),
    feedback: n === 0
      ? "No answer was captured for this question."
      : `Your answer covered about ${Math.round(coverage * 100)}% of the key points in the model answer. (Offline scoring: add a Groq key for detailed AI feedback.)`,
    improve,
    presence: null,
    screen: null,
    follow_up: null,
    reply: localReply(score, n),
    engine: "local",
  };
}

const REPLIES = {
  empty: ["I didn't quite catch an answer there. That's fine, let's keep going."],
  strong: ["Nice, that's a clear answer.", "Good, you covered the key points well.", "Great, that's exactly the kind of answer I was looking for.", "Okay, solid explanation."],
  solid: ["Okay, that's a reasonable answer.", "Alright, you got the main idea there.", "Fair enough, that covers part of it.", "Okay, I see where you're going with that."],
  weak: ["Okay, thanks. That one could use a bit more depth, but let's move on.", "Alright. We can come back to that in the feedback.", "Okay, no worries. Let's try the next one."],
};
export function localReply(score: number, n: number, rand = Math.random): string {
  const pool = n === 0 ? REPLIES.empty : score >= 7.5 ? REPLIES.strong : score >= 5 ? REPLIES.solid : REPLIES.weak;
  return pool[Math.floor(rand() * pool.length)];
}

/** The candidate asked to hear the question again instead of answering. */
export const wantsRepeat = (t: string) =>
  t.trim().split(/\s+/).length <= 12 && /\b(repeat|say (that|it) again|come again|pardon|didn'?t (catch|hear|get)|one more time)\b/i.test(t);
