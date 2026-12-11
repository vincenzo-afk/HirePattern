"use client";
// Browser media helpers for the AI interview. All optional capabilities degrade gracefully.

/** Speak with the browser's built-in voice. Resolves when finished (or immediately if unsupported). */
export function speak(text: string, opts: { muted?: boolean } = {}): { done: Promise<void>; cancel: () => void } {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth || opts.muted) return { done: Promise.resolve(), cancel: () => {} };
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  u.voice =
    voices.find((v) => /en-IN/i.test(v.lang) && /google|natural|neural/i.test(v.name)) ??
    voices.find((v) => /en-(US|GB)/i.test(v.lang) && /google|natural|neural|samantha|aria|jenny/i.test(v.name)) ??
    voices.find((v) => /^en/i.test(v.lang)) ?? null;
  u.rate = 1; u.pitch = 1;
  let settle: () => void = () => {};
  const done = new Promise<void>((resolve) => {
    settle = resolve;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    // Safety net: some browsers never fire onend. ~55ms/char is a slow speaking pace.
    setTimeout(resolve, 4000 + text.length * 70);
    // No voice installed / speech blocked: it never starts, so don't keep the user waiting.
    let started = false;
    u.onstart = () => { started = true; };
    setTimeout(() => { if (!started) { synth.cancel(); resolve(); } }, 2000);
  });
  synth.speak(u);
  return { done, cancel: () => { synth.cancel(); settle(); } };
}

/** A JPEG snapshot of a playing <video>, scaled to maxW. Null if nothing is playing. */
export function captureFrame(video: HTMLVideoElement | null, maxW = 640, quality = 0.7): string | null {
  if (!video || !video.videoWidth || video.readyState < 2) return null;
  const scale = Math.min(1, maxW / video.videoWidth);
  const c = document.createElement("canvas");
  c.width = Math.round(video.videoWidth * scale);
  c.height = Math.round(video.videoHeight * scale);
  c.getContext("2d")!.drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}

/**
 * Mic level meter. Writes --level (0..1) straight onto the given elements at ~30fps:
 * no React state, so the call UI never re-renders per audio frame.
 */
export function startMicMeter(stream: MediaStream, targets: () => (HTMLElement | null)[], onLevel?: (level: number) => void): () => void {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx || !stream.getAudioTracks().length) return () => {};
  const ctx = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 512;
  src.connect(an);
  const buf = new Uint8Array(an.fftSize);
  let raf = 0, last = 0, smooth = 0;
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick);
    if (t - last < 33) return;
    last = t;
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
    const level = Math.min(1, Math.sqrt(sum / buf.length) * 4.5);
    smooth = smooth * 0.6 + level * 0.4;
    for (const el of targets()) el?.style.setProperty("--level", smooth.toFixed(3));
    onLevel?.(smooth);
  };
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); src.disconnect(); ctx.close().catch(() => {}); };
}

/** Records the microphone only (audio/webm opus where supported). */
export function recordAudio(stream: MediaStream): { stop: () => Promise<Blob> } {
  const audio = new MediaStream(stream.getAudioTracks());
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t));
  const rec = new MediaRecorder(audio, type ? { mimeType: type, audioBitsPerSecond: 48000 } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start(1000);
  return {
    stop: () => new Promise<Blob>((resolve) => {
      if (rec.state === "inactive") return resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
      rec.stop();
    }),
  };
}

type Recognition = {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

/** Live captions via the Web Speech API (Chrome/Edge). Returns null when unsupported. */
export function liveCaptions(onText: (finalText: string, interim: string) => void): { stop: () => string } | null {
  const W = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  if (!Ctor) return null;
  const r = new Ctor();
  r.continuous = true; r.interimResults = true; r.lang = "en-IN";
  let finalText = "", stopped = false;
  r.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) finalText += res[0].transcript + " ";
      else interim += res[0].transcript;
    }
    onText(finalText.trim(), interim);
  };
  r.onerror = () => {};
  r.onend = () => { if (!stopped) { try { r.start(); } catch { /* already running */ } } }; // Chrome stops after silences
  try { r.start(); } catch { return null; }
  return { stop: () => { stopped = true; try { r.stop(); } catch { /* noop */ } return finalText.trim(); } };
}
