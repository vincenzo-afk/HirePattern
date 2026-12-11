// Curated interview question banks, one JSON file per company (data/questions/<slug>.json).
import q_tcs from "@/data/questions/tcs.json";
import q_infosys from "@/data/questions/infosys.json";
import q_zoho from "@/data/questions/zoho.json";
import q_wipro from "@/data/questions/wipro.json";
import q_cognizant from "@/data/questions/cognizant.json";
import q_accenture from "@/data/questions/accenture.json";
import q_capgemini from "@/data/questions/capgemini.json";
import q_hcltech from "@/data/questions/hcltech.json";
import q_tech_mahindra from "@/data/questions/tech-mahindra.json";
import q_ltimindtree from "@/data/questions/ltimindtree.json";
import q_amazon from "@/data/questions/amazon.json";
import q_freshworks from "@/data/questions/freshworks.json";
import q_google from "@/data/questions/google.json";
import q_microsoft from "@/data/questions/microsoft.json";
import q_flipkart from "@/data/questions/flipkart.json";
import q_goldman_sachs from "@/data/questions/goldman-sachs.json";
import q_deloitte from "@/data/questions/deloitte.json";
import q_ibm from "@/data/questions/ibm.json";
import q_oracle from "@/data/questions/oracle.json";
import q_walmart from "@/data/questions/walmart.json";

export interface BankQuestion {
  id: string;
  question: string;
  topic: string;
  round: string;
  difficulty: "Easy" | "Medium" | "Hard";
  hint: string;
  answer: string;
}

const BANK: Record<string, BankQuestion[]> = {
  "tcs": q_tcs,
  "infosys": q_infosys,
  "zoho": q_zoho,
  "wipro": q_wipro,
  "cognizant": q_cognizant,
  "accenture": q_accenture,
  "capgemini": q_capgemini,
  "hcltech": q_hcltech,
  "tech-mahindra": q_tech_mahindra,
  "ltimindtree": q_ltimindtree,
  "amazon": q_amazon,
  "freshworks": q_freshworks,
  "google": q_google,
  "microsoft": q_microsoft,
  "flipkart": q_flipkart,
  "goldman-sachs": q_goldman_sachs,
  "deloitte": q_deloitte,
  "ibm": q_ibm,
  "oracle": q_oracle,
  "walmart": q_walmart,
} as Record<string, BankQuestion[]>;

export const bankSlugs = Object.keys(BANK);
export const getBank = (slug: string): BankQuestion[] => BANK[slug] ?? [];
export const getQuestion = (slug: string, id: string) => getBank(slug).find((q) => q.id === id);

/** Behavioral / HR style questions (answered with a story, not a solution). */
export const isHR = (q: BankQuestion) =>
  /\b(hr|behaviou?ral|leadership|fit|googleyness|hiring manager|managerial|psychometric|teamwork|culture)\b/i.test(`${q.round} ${q.topic}`);

function shuffle<T>(a: T[], rand = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/**
 * Random questions the user hasn't seen yet. When everything matching has been seen, the cycle
 * restarts (still random), so a set is never empty and never repeats until the bank is exhausted.
 */
export function pickQuestions(slug: string, opts: { count: number; exclude?: Iterable<string>; kind?: "technical" | "hr" | "any"; topic?: string; rand?: () => number }) {
  const kind = opts.kind ?? "any";
  let pool = getBank(slug).filter((q) => (kind === "any" ? true : kind === "hr" ? isHR(q) : !isHR(q)));
  if (opts.topic) {
    const t = opts.topic.toLowerCase();
    const byTopic = pool.filter((q) => `${q.topic} ${q.question} ${q.round}`.toLowerCase().includes(t));
    if (byTopic.length) pool = byTopic;
  }
  const seen = new Set(opts.exclude ?? []);
  const fresh = pool.filter((q) => !seen.has(q.id));
  const source = fresh.length >= Math.min(opts.count, pool.length) ? fresh : pool; // exhausted: start a new cycle
  return { questions: shuffle(source, opts.rand).slice(0, opts.count), recycled: source === pool && seen.size > 0, total: pool.length };
}
