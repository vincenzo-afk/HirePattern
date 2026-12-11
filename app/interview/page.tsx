"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Orb, { type OrbState } from "@/components/interview/Orb";
import QuestionText from "@/components/QuestionText";
import { companies, getCompany } from "@/lib/companies";
import { callApi, postJSON } from "@/lib/client";
import { captureFrame, liveCaptions, recordAudio, speak, startMicMeter } from "@/lib/media";
import { wantsRepeat, type Evaluation } from "@/lib/interview";
import type { MockQuestion } from "@/lib/types";

type Mode = "mixed" | "technical" | "hr";
type Step = "asking" | "answering" | "processing" | "review" | "thinking";
interface Turn { transcript: string; evaluation?: Evaluation }
interface Item { q: MockQuestion; main?: Turn; followUp?: { question: string; turn?: Turn } }
interface Report { id: string; company: string; mode: Mode; at: string; items: Item[] }

const MAX_ANSWER_S = 180;
const seenKey = (slug: string) => `hp:seen:${slug}`;
const loadSeen = (slug: string): string[] => { try { return JSON.parse(localStorage.getItem(seenKey(slug)) || "[]"); } catch { return []; } };
const loadHistory = (): Report[] => { try { const h = JSON.parse(localStorage.getItem("hp:interviews") || "[]"); return Array.isArray(h) ? h : []; } catch { return []; } };
const scoresOf = (it: Item) => [it.main?.evaluation?.score, it.followUp?.turn?.evaluation?.score].filter((x): x is number => typeof x === "number");
const overall = (items: Item[]) => { const s = items.flatMap(scoresOf); return s.length ? Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 10) / 10 : 0; };
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function InterviewPage() {
  const [phase, setPhase] = useState<"setup" | "room" | "report">("setup");
  const [company, setCompany] = useState(companies[0].slug);
  const [mode, setMode] = useState<Mode>("mixed");
  const [count, setCount] = useState(5);
  const [consent, setConsent] = useState(false);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  const [deviceError, setDeviceError] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<Report[]>([]);

  const [items, setItems] = useState<Item[]>([]);
  const [idx, setIdx] = useState(0);
  const [step, setStep] = useState<Step>("asking");
  const [following, setFollowing] = useState(false);
  const [caption, setCaption] = useState("");
  const [live, setLive] = useState("");
  const [draft, setDraft] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [report, setReport] = useState<Report | null>(null);
  const [log, setLog] = useState<{ who: "ai" | "you"; text: string }[]>([]);
  const say = (who: "ai" | "you", text: string) => text && setLog((l) => [...l, { who, text }].slice(-40));
  // Voice activity: once you've spoken, ~2.5s of quiet ends your answer automatically.
  const vad = useRef({ heard: false, quietSince: 0, level: 0 });
  const stepRef = useRef<Step>("asking");
  stepRef.current = step;
  const logEnd = useRef<HTMLDivElement>(null);
  // Async callbacks (timer, voice detector, speech end) always call the latest render's functions.
  const live$ = useRef<{ stop: () => Promise<void>; start: () => void; submit: (a?: string) => Promise<void> }>(null!);
  useEffect(() => { logEnd.current?.scrollIntoView({ block: "nearest" }); }, [log]);

  const camVideo = useRef<HTMLVideoElement>(null);
  const screenVideo = useRef<HTMLVideoElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const meterRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<ReturnType<typeof recordAudio> | null>(null);
  const capRef = useRef<ReturnType<typeof liveCaptions>>(null);
  const speechRef = useRef<ReturnType<typeof speak> | null>(null);
  const framesRef = useRef<{ camera: string | null; screen: string | null }>({ camera: null, screen: null });
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const busy = useRef(false);
  // Bumped when an interview starts or ends: any await that resumes in an old session just stops.
  const sess = useRef(0);
  const micOnRef = useRef(true);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;
  const streamsRef = useRef<{ cam: MediaStream | null; screen: MediaStream | null }>({ cam: null, screen: null });
  streamsRef.current = { cam, screen };

  useEffect(() => {
    setHistory(loadHistory());
    const c = new URLSearchParams(window.location.search).get("company");
    if (c && getCompany(c)) setCompany(c);
    window.speechSynthesis?.getVoices(); // warm up the voice list
  }, []);

  // Attach streams to <video> elements whenever either changes.
  useEffect(() => { if (camVideo.current) camVideo.current.srcObject = cam; }, [cam, phase]);
  useEffect(() => { if (screenVideo.current) screenVideo.current.srcObject = screen; }, [screen, phase]);

  // Mic meter → orb + setup meter, written directly to the DOM (no per-frame React renders).
  useEffect(() => {
    if (!cam || !cam.getAudioTracks().length) return;
    return startMicMeter(cam, () => [orbRef.current, meterRef.current], (lv) => {
      const v = vad.current;
      v.level = lv;
      if (stepRef.current !== "answering" || !micOnRef.current) return; // muted isn't "finished"
      const now = performance.now();
      if (lv > 0.12) { v.heard = true; v.quietSince = now; }
      else if (v.heard && now - v.quietSince > 2500) { v.heard = false; void live$.current.stop(); }
    });
  }, [cam]);

  // Full cleanup on leave: stop speech, recording, captions, timers and every media track.
  useEffect(() => () => {
    sess.current++;
    speechRef.current?.cancel();
    capRef.current?.stop();
    recRef.current?.stop().catch(() => {});
    if (timerRef.current) clearInterval(timerRef.current);
    streamsRef.current.cam?.getTracks().forEach((t) => t.stop());
    streamsRef.current.screen?.getTracks().forEach((t) => t.stop());
  }, []);

  async function enableDevices() {
    setDeviceError("");
    try {
      setCam(await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360, facingMode: "user" }, audio: { echoCancellation: true, noiseSuppression: true } }));
    } catch {
      try {
        setCam(await navigator.mediaDevices.getUserMedia({ audio: true }));
        setDeviceError("Camera unavailable: continuing with microphone only.");
      } catch {
        setDeviceError("Couldn't access your camera or microphone. Allow access in the browser bar, or continue and type your answers.");
      }
    }
  }

  async function toggleScreen() {
    if (screen) { screen.getTracks().forEach((t) => t.stop()); setScreen(null); return; }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false });
      s.getVideoTracks()[0]?.addEventListener("ended", () => setScreen(null));
      setScreen(s);
    } catch { /* user cancelled the picker */ }
  }

  const toggleTrack = (kind: "audio" | "video") => {
    cam?.getTracks().filter((t) => t.kind === kind).forEach((t) => { t.enabled = !t.enabled; });
    if (kind === "audio") { micOnRef.current = !micOnRef.current; setMicOn(micOnRef.current); } else setCamOn((v) => !v);
  };

  const hasMic = !!cam?.getAudioTracks().length;

  // ---------- interview flow ----------
  const ask = useCallback(async (text: string, isFollow: boolean) => {
    const my = sess.current;
    setFollowing(isFollow);
    setCaption(text);
    say("ai", text);
    setLive(""); setDraft("");
    setStep("asking");
    speechRef.current = speak(text, { muted: !voiceOn });
    await speechRef.current.done;
    if (my !== sess.current) return;
    if (hasMic) live$.current.start(); else setStep("review");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOn, hasMic]);

  function startAnswer() {
    if (!cam) return setStep("review");
    framesRef.current = { camera: null, screen: null };
    recRef.current = recordAudio(cam);
    capRef.current = liveCaptions((fin, interim) => setLive(`${fin} ${interim}`.trim()));
    setElapsed(0);
    vad.current = { heard: false, quietSince: performance.now(), level: 0 };
    stepRef.current = "answering";
    setStep("answering");
    timerRef.current = setInterval(() => setElapsed((e) => {
      if (e + 1 >= MAX_ANSWER_S) { void live$.current.stop(); }
      return e + 1;
    }), 1000);
  }

  async function stopAnswer() {
    const my = sess.current;
    if (busy.current || stepRef.current !== "answering") return;
    busy.current = true;
    stepRef.current = "processing";
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    framesRef.current = { camera: camOn ? captureFrame(camVideo.current) : null, screen: captureFrame(screenVideo.current, 1024) };
    setStep("processing");
    const captions = capRef.current?.stop() ?? "";
    capRef.current = null;
    const blob = await recRef.current?.stop();
    if (my !== sess.current) { busy.current = false; return; }
    recRef.current = null;
    let text = captions;
    if (blob && blob.size > 2000) {
      const fd = new FormData();
      fd.append("audio", blob, "answer.webm");
      const { data } = await callApi<{ text: string }>("/api/interview/transcribe", { method: "POST", body: fd });
      if (my !== sess.current) { busy.current = false; return; }
      if (data?.text) text = data.text;
    }
    busy.current = false;
    text = text.trim();
    if (!text) { setDraft(""); setStep("review"); return; } // nothing heard: let them type or re-record
    if (wantsRepeat(text)) {
      say("you", text);
      const it = itemsRef.current[idx];
      return ask(`Sure. ${following ? it.followUp?.question : it.q.question}`, following);
    }
    setDraft(text);
    void live$.current.submit(text); // conversational: answer goes straight to the interviewer
  }

  async function redo() {
    setDraft(""); setLive("");
    startAnswer();
  }

  async function submit(answer = draft) {
    const my = sess.current;
    if (busy.current) return;
    busy.current = true;
    setStep("thinking");
    setError("");
    say("you", answer);
    const it = itemsRef.current[idx];
    const frames = framesRef.current.camera || framesRef.current.screen
      ? framesRef.current
      : { camera: camOn ? captureFrame(camVideo.current) : null, screen: captureFrame(screenVideo.current, 1024) };
    const res = await postJSON<Evaluation>("/api/interview/evaluate", {
      company, questionId: it.q.id, transcript: answer,
      followUp: following ? it.followUp?.question : undefined,
      camera: frames.camera ?? undefined, screen: frames.screen ?? undefined,
    });
    busy.current = false;
    if (my !== sess.current) return; // interview ended while scoring
    const { data, error } = res;
    if (error || !data) { setError(error ?? "Couldn't score that answer."); setStep("review"); return; }

    const next = itemsRef.current.map((x, i) => {
      if (i !== idx) return x;
      return following
        ? { ...x, followUp: { question: x.followUp!.question, turn: { transcript: answer, evaluation: data } } }
        : { ...x, main: { transcript: answer, evaluation: data }, followUp: data.follow_up ? { question: data.follow_up } : undefined };
    });
    setItems(next);

    const reply = data.reply?.trim() ?? "";
    if (!following && data.follow_up) return ask(`${reply} ${data.follow_up}`.trim(), true);
    if (idx + 1 < next.length) {
      setIdx(idx + 1);
      return ask(`${reply} ${idx + 2 === next.length ? "Last question." : "Next question."} ${next[idx + 1].q.question}`.trim(), false);
    }
    finish(next, reply);
  }

  live$.current = { stop: stopAnswer, start: startAnswer, submit };

  function repeatQuestion() {
    if (busy.current || !current) return;
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    capRef.current?.stop(); capRef.current = null;
    recRef.current?.stop().catch(() => {}); recRef.current = null; // discard: the replay must not be recorded
    speechRef.current?.cancel();
    stepRef.current = "asking";
    void ask((following ? current.followUp?.question : current.q.question) ?? "", following);
  }

  function finish(final: Item[], lastReply = "") {
    sess.current++;
    busy.current = false;
    stepRef.current = "review";
    speechRef.current?.cancel();
    capRef.current?.stop(); capRef.current = null;
    recRef.current?.stop().catch(() => {}); recRef.current = null;
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    const answered = final.filter((x) => x.main);
    const r: Report = { id: Date.now().toString(36), company, mode, at: new Date().toISOString(), items: answered };
    if (answered.length) {
      const h = [r, ...loadHistory()].slice(0, 10);
      localStorage.setItem("hp:interviews", JSON.stringify(h));
      setHistory(h);
    }
    setReport(r);
    setPhase("report");
    // Camera, mic and screen go off as soon as the interview ends.
    cam?.getTracks().forEach((t) => t.stop()); setCam(null);
    screen?.getTracks().forEach((t) => t.stop()); setScreen(null);
    speechRef.current = speak(answered.length ? `${lastReply} That's the end of the interview. Your overall score is ${overall(answered)} out of 10.` : "Interview ended.", { muted: !voiceOn });
  }

  async function start() {
    sess.current++;
    setLoading(true); setError("");
    const exclude = loadSeen(company);
    const plan: [("technical" | "hr"), number][] =
      mode === "technical" ? [["technical", count]] : mode === "hr" ? [["hr", count]] : [["technical", Math.ceil(count * 0.6)], ["hr", Math.floor(count * 0.4)]];
    const qs: MockQuestion[] = [];
    for (const [kind, n] of plan) {
      if (!n) continue;
      const { data, error } = await postJSON<{ questions: MockQuestion[] }>("/api/mock", { company, kind, count: n, exclude });
      if (error || !data) { setLoading(false); return setError(error ?? "Couldn't load questions."); }
      qs.push(...data.questions);
    }
    localStorage.setItem(seenKey(company), JSON.stringify(Array.from(new Set([...exclude, ...qs.map((q) => q.id)])).slice(-400)));
    setLoading(false);
    if (!qs.length) return setError("No questions available for this company yet.");
    const fresh = qs.map((q) => ({ q }));
    setItems(fresh); setIdx(0); setReport(null); setLog([]);
    setPhase("room");
    const c = getCompany(company)!;
    ask(`Hi, I'm your HirePattern interviewer for ${c.name}. We'll go through ${fresh.length} questions. Take a moment before answering, and say it the way you would in the real interview. First question. ${fresh[0].q.question}`, false);
  }

  const c = getCompany(company)!;
  const orbState: OrbState = step === "asking" ? "speaking" : step === "answering" ? "listening" : step === "thinking" || step === "processing" ? "thinking" : "idle";
  const current = items[idx];

  // ---------------- SETUP ----------------
  if (phase === "setup") return (
    <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr]">
      <div className="space-y-6">
        <header className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight">AI video interview</h1>
          <p className="max-w-xl text-paper-dim">A spoken mock interview with an AI interviewer that listens to your answers, reacts to them out loud, asks follow-ups, and scores you at the end. It also looks at a snapshot of your camera and shared screen for each answer.</p>
        </header>

        <div className="card space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm"><span className="label block">Company</span>
              <select aria-label="Interview company" className="input" value={company} onChange={(e) => setCompany(e.target.value)}>
                {companies.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm"><span className="label block">Questions</span>
              <select aria-label="Number of questions" className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[3, 5, 8].map((n) => <option key={n} value={n}>{n} questions</option>)}
              </select>
            </label>
          </div>
          <div className="space-y-2">
            <span className="label block">Interview type</span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Interview type">
              {(["mixed", "technical", "hr"] as Mode[]).map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)}
                  className={`rounded-xl border px-3 py-2.5 text-sm transition ${mode === m ? "border-signal bg-signal/10 text-iris" : "border-line-strong text-paper-dim hover:border-paper-faint"}`}>
                  {m === "mixed" ? "Mixed" : m === "technical" ? "Technical" : "HR & behavioral"}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-line bg-ink p-3.5 text-sm text-paper-dim">
            <input type="checkbox" aria-label="I agree to share audio and snapshots" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#5E6AD2]" />
            <span>During the interview, your voice recording and one snapshot of your camera and shared screen per answer are sent to the server and processed by Groq&apos;s AI to transcribe and score your answers. HirePattern doesn&apos;t store them; your report stays in this browser.</span>
          </label>

          {error && <p role="alert" data-testid="error" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p>}
          <button className="btn w-full py-3" disabled={!consent || loading} onClick={start}>
            {loading ? "Preparing questions…" : hasMic ? "Start interview" : "Start interview (typed answers)"}
          </button>
        </div>

        {history.length > 0 && (
          <div className="card space-y-3">
            <h2 className="font-semibold">Recent interviews</h2>
            <ul className="divide-y divide-line text-sm">
              {history.slice(0, 4).map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-paper-dim">{getCompany(h.company)?.name ?? h.company} · {h.items.length} questions · {new Date(h.at).toLocaleDateString()}</span>
                  <button className="font-mono text-iris hover:underline" onClick={() => { setReport(h); setPhase("report"); }}>{overall(h.items)}/10</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <aside className="order-first space-y-4 lg:order-none">
        <div className="card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Device check</h2>
            {cam && <span className="flex items-center gap-1.5 text-xs text-iris"><span className="h-1.5 w-1.5 rounded-full bg-signal" />Ready</span>}
          </div>
          <div className="relative aspect-video overflow-hidden rounded-xl border border-line bg-ink">
            {cam?.getVideoTracks().length ? (
              <video ref={camVideo} autoPlay muted playsInline className="h-full w-full -scale-x-100 object-cover" aria-label="Your camera preview" />
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-center text-sm text-paper-faint">{cam ? "Microphone only" : "Camera and microphone are off"}</div>
            )}
          </div>
          {cam && hasMic && (
            <div className="space-y-1.5">
              <span className="label block">Microphone level</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-3">
                <div ref={meterRef} className="h-full origin-left rounded-full bg-signal" style={{ transform: "scaleX(var(--level, 0))" }} />
              </div>
            </div>
          )}
          {deviceError && <p className="text-sm text-gap">{deviceError}</p>}
          <div className="flex flex-wrap gap-2">
            {!cam && <button className="btn" onClick={enableDevices}>Turn on camera & mic</button>}
            <button className="btn-ghost" onClick={toggleScreen}>{screen ? "Stop sharing" : "Share screen (optional)"}</button>
          </div>
          {screen && <video ref={screenVideo} autoPlay muted playsInline className="aspect-video w-full rounded-xl border border-line bg-ink object-contain" aria-label="Your shared screen" />}
          <p className="text-xs leading-relaxed text-paper-faint">Share your code editor or a notes window for coding questions; the AI looks at it when scoring. Works best in Chrome or Edge.</p>
        </div>
      </aside>
    </div>
  );

  // ---------------- REPORT ----------------
  if (phase === "report" && report) {
    const score = overall(report.items);
    const rc = getCompany(report.company)!;
    return (
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-sm text-paper-faint">{rc.name} · {report.mode === "hr" ? "HR & behavioral" : report.mode === "technical" ? "Technical" : "Mixed"} · {new Date(report.at).toLocaleString()}</p>
            <h1 className="text-4xl font-semibold tracking-tight">Interview report</h1>
          </div>
          <div className="text-right">
            <p className={`stat ${score >= 7.5 ? "text-iris" : score >= 5 ? "text-paper" : "text-gap"}`} data-testid="interview-score">{score}<span className="text-2xl text-paper-faint">/10</span></p>
            <p className="text-xs text-paper-faint">{report.items.length} answered</p>
          </div>
        </header>
        {report.items.length === 0 && <p className="card text-paper-dim">No answers were recorded in this interview.</p>}
        <ol className="space-y-4">
          {report.items.map((it, i) => (
            <li key={it.q.id} className="card space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-paper-faint">Q{i + 1}</span>
                <span className="chip py-0.5">{it.q.topic}</span>
                {it.main?.evaluation && <span className={`chip py-0.5 ${it.main.evaluation.score >= 7.5 ? "border-signal/40 text-iris" : it.main.evaluation.score >= 5 ? "" : "border-gap/40 text-gap"}`}>{it.main.evaluation.score}/10 · {it.main.evaluation.verdict}</span>}
              </div>
              <QuestionText text={it.q.question} className="font-medium" />
              <TurnView turn={it.main} />
              {it.followUp?.turn && (
                <div className="space-y-3 border-l-2 border-line-strong pl-4">
                  <p className="text-sm"><span className="text-paper-faint">Follow-up:</span> {it.followUp.question}</p>
                  <TurnView turn={it.followUp.turn} />
                </div>
              )}
              {it.q.answer && (
                <details className="rounded-xl bg-ink-3 px-4 py-3 text-sm">
                  <summary className="cursor-pointer text-paper-dim">Model answer</summary>
                  <p className="mt-2 leading-relaxed text-paper-dim">{it.q.answer}</p>
                </details>
              )}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-3">
          <button className="btn" onClick={() => { speechRef.current?.cancel(); setPhase("setup"); setReport(null); }}>New interview</button>
          <Link className="btn-ghost" href={`/mock?company=${rc.slug}`}>Practice {rc.name} questions</Link>
        </div>
      </div>
    );
  }

  // ---------------- ROOM ----------------
  return (
    <div className="space-y-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-semibold">{c.name} interview</span>
          <span className="chip py-0.5">Question {Math.min(idx + 1, items.length)} of {items.length}{following ? " · follow-up" : ""}</span>
        </div>
        {step === "answering" && (
          <span className="flex items-center gap-2 font-mono text-sm text-danger" aria-live="polite">
            <span className="pulse-dot h-2 w-2 rounded-full bg-danger" />REC {fmt(elapsed)} / {fmt(MAX_ANSWER_S)}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* Stage: the shared screen when present, otherwise the AI interviewer */}
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-ink-2">
          {screen ? (
            <>
              <video ref={screenVideo} autoPlay muted playsInline className="h-full w-full object-contain" aria-label="Your shared screen" />
              <span className="chip absolute left-3 top-3 bg-ink/80">Your screen</span>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-5">
              <Orb ref={orbRef} state={orbState} className="h-32 w-32 sm:h-40 sm:w-40" />
              <span className="text-sm text-paper-dim" aria-live="polite">
                {orbState === "speaking" ? "Interviewer is speaking…" : orbState === "listening" ? "Listening…" : orbState === "thinking" ? "Thinking…" : "Your turn"}
              </span>
            </div>
          )}
          <span className="chip absolute bottom-3 left-3 bg-ink/80">HirePattern AI</span>
        </div>

        <div className="space-y-4">
          <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-ink">
            {cam?.getVideoTracks().length && camOn ? (
              <video ref={camVideo} autoPlay muted playsInline className="h-full w-full -scale-x-100 object-cover" aria-label="Your camera" />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-paper-faint">Camera off</div>
            )}
            <span className="chip absolute bottom-2 left-2 bg-ink/80 py-0.5">You{!micOn ? " · muted" : ""}</span>
          </div>
          {screen && (
            <div className="flex aspect-video items-center justify-center rounded-2xl border border-line bg-ink-2">
              <Orb ref={orbRef} state={orbState} className="h-20 w-20" />
            </div>
          )}
          <div className="card flex max-h-72 flex-col gap-2 overflow-y-auto p-3" aria-label="Conversation" role="log" aria-live="polite">
            {log.map((m, i) => (
              <p key={i} className={`fade-in max-w-[92%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${m.who === "ai" ? "self-start rounded-tl-sm bg-ink-3 text-paper" : "self-end rounded-tr-sm bg-signal/15 text-paper"}`}>
                {m.text}
              </p>
            ))}
            {step === "thinking" && <p className="self-start rounded-2xl bg-ink-3 px-3 py-2 text-sm text-paper-faint"><span className="pulse-dot">…</span></p>}
            <div ref={logEnd} />
          </div>
        </div>
      </div>

      {/* Question + captions / review */}
      <div className="card space-y-4">
        {current && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-paper-faint">
            <span>{following ? "Follow-up" : current.q.round}</span>
            {!following && <><span>·</span><span>{current.q.difficulty}</span></>}
          </p>
        )}
        <div data-testid="interview-question"><QuestionText text={(following ? current?.followUp?.question : current?.q.question) ?? caption} className="text-lg" /></div>

        {step === "answering" && (
          <div className="space-y-3">
            <p className="min-h-[3rem] rounded-xl bg-ink px-4 py-3 text-sm text-paper-dim" aria-live="polite">
              {live || <span className="text-paper-faint">Start speaking. Your words appear here as you talk (in supported browsers).</span>}
            </p>
            <button className="btn w-full py-3" onClick={stopAnswer}>Done answering</button>
            <p className="text-center text-xs text-paper-faint">Or just pause for a couple of seconds when you&apos;re finished.</p>
          </div>
        )}
        {step === "asking" && (
          <button className="btn-ghost" onClick={() => speechRef.current?.cancel()}>Skip to answer</button>
        )}
        {step === "processing" && <p className="text-sm text-paper-dim">Transcribing your answer…</p>}
        {step === "review" && (
          <div className="space-y-3">
            <label htmlFor="answer" className="text-sm text-paper-dim">{hasMic ? "Your answer (check the transcript, fix anything misheard)" : "Type your answer"}</label>
            <textarea id="answer" aria-label="Your answer" className="input h-32 resize-y leading-relaxed" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={8000} />
            {error && <p role="alert" data-testid="error" className="text-sm text-danger">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button className="btn" disabled={!draft.trim()} onClick={() => submit()}>Submit answer</button>
              {hasMic && <button className="btn-ghost" onClick={redo}>Re-record</button>}
            </div>
          </div>
        )}
        {step === "thinking" && <p className="text-sm text-paper-dim">Reviewing your answer…</p>}
      </div>

      {/* Call controls */}
      <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
        <div className="flex max-w-full items-center gap-1 rounded-full border border-line-strong bg-ink-2/95 p-1.5 shadow-2xl sm:gap-2 sm:p-2">
          <CtrlButton label={micOn ? "Mute microphone" : "Unmute microphone"} active={micOn} disabled={!hasMic} onClick={() => toggleTrack("audio")} icon="mic" />
          <CtrlButton label={camOn ? "Turn camera off" : "Turn camera on"} active={camOn} disabled={!cam?.getVideoTracks().length} onClick={() => toggleTrack("video")} icon="cam" />
          <CtrlButton label={screen ? "Stop sharing screen" : "Share screen"} active={!!screen} onClick={toggleScreen} icon="screen" />
          <CtrlButton label={voiceOn ? "Mute interviewer voice" : "Unmute interviewer voice"} active={voiceOn} onClick={() => { setVoiceOn((v) => !v); speechRef.current?.cancel(); }} icon="voice" />
          <CtrlButton label="Repeat question" active onClick={repeatQuestion} icon="repeat" disabled={step !== "answering" && step !== "review"} />
          <button onClick={() => finish(itemsRef.current)} aria-label="End interview" className="ml-1 rounded-full bg-danger px-3 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 active:scale-95 sm:px-4">End<span className="hidden sm:inline"> interview</span></button>
        </div>
      </div>
    </div>
  );
}

function TurnView({ turn }: { turn?: Turn }) {
  if (!turn) return <p className="text-sm text-paper-faint">Not answered.</p>;
  const e = turn.evaluation;
  return (
    <div className="space-y-3 text-sm">
      <p className="rounded-xl bg-ink px-4 py-3 leading-relaxed text-paper-dim"><span className="text-paper-faint">You said: </span>{turn.transcript || "(nothing captured)"}</p>
      {e && (
        <div className="space-y-2">
          <p className="leading-relaxed">{e.feedback}</p>
          {e.improve.length > 0 && <ul className="space-y-1">{e.improve.map((x) => <li key={x} className="border-l-2 border-gap/60 pl-3 text-paper-dim">{x}</li>)}</ul>}
          {e.presence && <p className="text-paper-dim"><span className="text-paper-faint">On camera: </span>{e.presence}</p>}
          {e.screen && <p className="text-paper-dim"><span className="text-paper-faint">Your screen: </span>{e.screen}</p>}
        </div>
      )}
    </div>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  mic: <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm-7 9a7 7 0 0 0 14 0M12 19v3" />,
  cam: <path d="M3 7h12v10H3zM15 10l6-3v10l-6-3" />,
  screen: <path d="M3 4h18v12H3zM8 20h8M12 16v4" />,
  voice: <path d="M4 10v4h4l5 4V6L8 10H4Zm12-1a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12" />,
  repeat: <path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15m0 5v-5h5" />,
};

function CtrlButton({ label, active, onClick, icon, disabled }: { label: string; active: boolean; onClick: () => void; icon: string; disabled?: boolean }) {
  return (
    <button aria-label={label} title={label} aria-pressed={active} disabled={disabled} onClick={onClick}
      className={`grid h-10 w-10 shrink-0 place-items-center sm:h-11 sm:w-11 rounded-full border transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-30
        ${active ? "border-line-strong bg-ink-3 text-paper hover:border-paper-faint" : "border-gap/50 bg-gap/15 text-gap"}`}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[icon]}</svg>
    </button>
  );
}
