export interface Skill { name: string; weight: number; keywords: string[] }
export interface Company {
  slug: string; name: string; role: string; summary: string; source: "curated" | "pipeline";
  rounds: string[]; skills: Skill[]; question_types: string[]; sample_questions: string[];
}
export interface SkillScore { skill: string; required: number; yours: number; weight: number; evidence: string[] }
export interface PlanTask { title: string; resource: string }
export interface PlanDay { day: number; focus: string; tasks: PlanTask[] }
export interface AnalysisResult {
  company: string; generated_at: string; engine: "groq" | "local";
  match_score: number; strengths: string[]; missing_skills: { skill: string; reason: string }[];
  skill_scores: SkillScore[]; plan: PlanDay[];
  /** Days until the drive that the plan was built for (5-30). Older saved plans have 30. */
  days?: number;
  /** Gaps deliberately left out because there isn't time: low weight, so they cost the fewest marks. */
  skipped?: string[];
}
export interface MockQuestion {
  id: string;
  question: string;
  topic: string;
  difficulty: "Easy" | "Medium" | "Hard";
  hint: string;
  answer?: string;
  round?: string;
  source: "bank" | "ai";
}
