# HirePattern

**The drive is in 9 days. You don't know what this company tests. HirePattern tells you, then spends your 9 days on what's worth the most marks.**

![HirePattern dashboard](docs/dashboard.png)

**Try it in 30 seconds, no sign-up:**
- [`/dashboard?demo=1`](http://localhost:3000/dashboard?demo=1): a sample student's 9-day Zoho plan, with the gaps it chose to skip
- [`/analyze`](http://localhost:3000/analyze): click **Use demo resume**, pick a company and a deadline, then press **Find my gaps**
- [`/interview`](http://localhost:3000/interview): a spoken mock interview that talks back

---

## The problem

Campus placement in India is high stakes and badly timed:

- **Every company tests something different.** Zoho goes deep on C pointers and puzzles. TCS NQT is timed aptitude. Amazon is DSA plus Leadership Principles. A student who spent the term on React walks into a Zoho C round unprepared.
- **Drives are announced late.** Students often get one or two weeks' notice. A generic three-month roadmap doesn't help when the test is next Friday.
- **You usually get one attempt per company per season.** A failed drive is a lost offer, not a practice run.
- **Most students never say an answer out loud before the real panel.** Their first mock interview is the real one.

The result is wasted weeks, panic the night before, and failed rounds the student could have passed with the right two weeks of work.

## The insight

Students don't need more content. They need someone to **triage** for them, the way a senior who cleared that company would:

> "You have 7 days for Zoho. Spend 4 on C pointers and pattern programs, because that's most of the test and your resume shows none of it. Skip OOP theory for now: it's worth the least and you won't have time."

HirePattern does that triage automatically. It reads your resume against the company's pattern and builds a plan that fits **your** deadline. When time is short, it tells you plainly what to skip, so you stop feeling guilty about not covering everything.

## What it does

| | |
|---|---|
| **Company pattern intel** | 20 companies (TCS, Infosys, Zoho, Wipro, Cognizant, Accenture, Capgemini, HCLTech, Tech Mahindra, LTIMindtree, Amazon, Freshworks, Google, Microsoft, Flipkart, Goldman Sachs, Deloitte, IBM, Oracle, Walmart Global Tech). Each one shows its rounds, how much each skill counts, and the question types. |
| **Resume gap analysis** | Upload a PDF or paste your resume. You get a match score, a radar chart of you vs. the company, the skills you're missing and the evidence for what you already have. |
| **Deadline-aware plan** | Tell it the drive is 5 to 30 days away. The plan uses exactly those days, weights them toward the gaps worth the most marks, ends with full mocks, and lists the gaps it deliberately skipped. Progress is saved per day. |
| **Mock questions** | 400 curated questions (20 per company) across that company's real rounds, each with a hint and a model answer. Sets never repeat until you've seen the whole bank. "Fresh AI questions" generates new ones. |
| **AI video interview** | The interviewer speaks each question. You answer out loud, and it notices when you've finished. It transcribes your answer, reacts to it in a sentence the way a person would, asks a follow-up when your answer was partial, and ends with a scored report. It also looks at a snapshot of your camera and optional shared screen (for example your code editor). Typing your answers works too. |

No login wall: everything works without an account, and progress is saved in the browser. Signing in (optional) syncs plans across devices.

**Demo login:** email `judge@hirepattern.com`. The password is the `DEMO_PASSWORD` value from your local `.env` (shared privately, not published here).

## How it works

```
resume (PDF/text) ──► unpdf ──► keyword engine ──► skill scores ──► match %, gaps
                                     ▲                                  │
              company pattern (20 companies, weighted skills)           ▼
                                                     triage(days) ──► day-by-day plan
                                                                        │
                                         Groq (optional) rewrites tasks/reasons
                                         in plain language; never changes scores
```

- **The numbers come from a deterministic engine** ([lib/engine.ts](lib/engine.ts)), not the AI. Scores are reproducible, the gap list always matches the chart, and the app works fully offline.
- **Groq** (`openai/gpt-oss-120b`) only adds specific wording to the gap reasons and daily tasks. Every AI output is validated and sanitised, and it falls back to the engine on timeouts or malformed JSON.
- **Interview:** browser speech for the voice, Groq Whisper for transcription, and a Groq vision model to score the answer against the question bank's model answer. Questions are looked up by id on the server, so answers can't inject a different question.
- **Supabase** (optional) handles auth and per-user plan sync, protected by row-level security.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind · Recharts · Groq · Supabase · Python data pipeline · Vitest and Playwright.

### About the data (honestly)
The company patterns and question banks are **curated** from commonly reported interview rounds and question types. They are not mined from a large sample, and the skill weights are estimates. The pipeline in [pipeline/](pipeline/) turns raw interview-experience write-ups into measured weights (`--llm` uses Groq to extract skills and question types) when real data is collected.

## Run it locally

```bash
npm install
cp .env.example .env      # every key is optional
npm run dev               # http://localhost:3000
```

| Variable | What it adds |
|---|---|
| `GROQ_API_KEY` | AI wording, fresh questions, voice transcription and interview scoring (free key at console.groq.com). Without it, the local engine and keyword scoring are used. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Accounts and cloud sync. Without them, progress stays in the browser. |
| `SUPABASE_SECRET_KEY`, `DEMO_PASSWORD` | Used only by `npm run seed`. Never give them a `NEXT_PUBLIC_` prefix. |
| `GROQ_MODEL`, `GROQ_TIMEOUT_MS`, `RATE_LIMIT_PER_MIN` | Tuning. A retired Groq model is replaced automatically. |

**Supabase setup:** run [supabase/schema.sql](supabase/schema.sql) in the SQL editor, then run `npm run seed` while the app is running. That uploads the 20 company patterns and creates the demo account `judge@hirepattern.com`. Its password comes from `DEMO_PASSWORD` and is shared privately.

## Quality

```bash
npm run typecheck
npm test                       # unit + API tests
npm run build && npm run e2e   # browser tests in Chrome
npm run test:pipeline          # data pipeline tests
```

The tests cover:
- Plan length and triage for every deadline from 5 to 30 days.
- Keyword false positives ("Grade: C" doesn't count as knowing C).
- Malformed, hung and retired-model AI responses.
- Rate limiting and header spoofing.
- PDF parsing.
- Questions not repeating across sets.
- The full interview flow.
- Mobile layout at 375px.
- Live Supabase sign-in, sync and row-level-security checks.
