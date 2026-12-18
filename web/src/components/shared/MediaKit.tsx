"use client";
import { useEffect, useRef, useState } from "react";
import { Video, Mic, Square, Trash2, Download, Upload, Play, AlertCircle } from "lucide-react";
import { MEDIA_LIMITS } from "@/config/school.config";
import { useConfirm } from "@/context/ConfirmContext";

// Videos and voice notes (homework, events, gallery): pick or record, check, upload with progress, play, download, delete.
// The server checks everything again (type, size, length, who may upload or delete): these checks only save waiting.

export interface MediaInfo {
  id: number; kind: "photo" | "video" | "audio"; mime: string; size: number; seconds: number | null; name: string;
  url: string; downloadUrl: string; uploadedBy?: string; createdAt?: string; removeOn?: string | null;
}
type Owner = "homework" | "event" | "gallery";
type Kind = "photo" | "video" | "audio";

const MB = 1024 * 1024;
export const fmtBytes = (b: number) => (b >= 1024 * MB ? `${(b / 1024 / MB).toFixed(2)} GB` : `${(b / MB).toFixed(1)} MB`);
export const fmtSeconds = (s: number | null | undefined) => (s == null ? "" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);
const limitsOf = (k: Kind) => (k === "video" ? MEDIA_LIMITS.video : k === "audio" ? MEDIA_LIMITS.audio : { maxBytes: MEDIA_LIMITS.photo.maxBytes, maxSeconds: 0 });
const what = (k: Kind) => (k === "video" ? "video" : k === "audio" ? "voice note" : "photo");

/** The length of a video / audio file, read by the browser (null when it cannot tell). */
export function readMediaSeconds(file: Blob, kind: "video" | "audio"): Promise<number | null> {
  return new Promise(resolve => {
    const el = document.createElement(kind);
    const url = URL.createObjectURL(file);
    const done = (v: number | null) => { URL.revokeObjectURL(url); resolve(v); };
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) return done(el.duration);
      // recordings (WebM) often report Infinity until the browser looks at the end of the file
      el.currentTime = 1e7;
      el.ontimeupdate = () => { el.ontimeupdate = null; done(Number.isFinite(el.duration) ? el.duration : null); };
    };
    el.onerror = () => done(null);
    el.src = url;
  });
}

/** Checks the size and length before sending; returns an error text or null. */
export async function checkMedia(file: Blob, kind: Kind): Promise<{ error: string | null; seconds: number | null }> {
  const lim = limitsOf(kind);
  if (file.size > lim.maxBytes) return { error: `A ${what(kind)} can be at most ${fmtBytes(lim.maxBytes)} (this one is ${fmtBytes(file.size)}).`, seconds: null };
  if (kind === "photo") return { error: null, seconds: null };
  const seconds = await readMediaSeconds(file, kind);
  if (seconds != null && seconds > lim.maxSeconds + 0.5) return { error: `A ${what(kind)} can be at most ${lim.maxSeconds / 60} minutes long (this one is ${fmtSeconds(seconds)}).`, seconds };
  return { error: null, seconds };
}

/** Sends the file as the raw body to /api/media/upload, reporting progress (0-100). */
export function uploadMedia(file: Blob, o: { owner: Owner; kind: Kind; albumId?: number; name?: string; seconds?: number | null }, onProgress?: (pct: number) => void): Promise<MediaInfo> {
  const q = new URLSearchParams({ owner: o.owner, kind: o.kind });
  if (o.albumId) q.set("albumId", String(o.albumId));
  if (o.name) q.set("name", o.name);
  if (o.seconds != null && Number.isFinite(o.seconds)) q.set("seconds", String(Math.round(o.seconds * 10) / 10));
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", `/api/media/upload?${q}`);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(Math.round((100 * e.loaded) / e.total)); };
    x.onload = () => {
      let d: any = {};
      try { d = JSON.parse(x.responseText); } catch { /* not JSON */ }
      if (x.status >= 200 && x.status < 300 && d.media) resolve(d.media);
      else reject(new Error(d.error || (x.status === 413 ? "The file is too big." : "Upload failed. Please try again.")));
    };
    x.onerror = () => reject(new Error("Upload failed: no connection to the server."));
    x.send(file);
  });
}

/** Deletes a file on the server (the uploader, the super admin, or the office for the gallery). */
export async function deleteMediaFile(id: number): Promise<void> {
  const r = await fetch(`/api/media/${id}`, { method: "DELETE" });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Could not delete it.");
}

/** A video or voice note with a Download link and, when allowed, Delete. */
export function MediaPlayer({ media, onDelete, compact }: { media: MediaInfo; onDelete?: () => void; compact?: boolean }) {
  return (
    <div className={`rounded-xl border border-gray-200 bg-gray-50 ${compact ? "p-2" : "p-3"} space-y-2`} data-testid={`media-${media.kind}`}>
      {media.kind === "video" ? <video src={media.url} controls preload="metadata" className="w-full max-h-80 rounded-lg bg-black" />
        : media.kind === "audio" ? <audio src={media.url} controls preload="metadata" className="w-full" />
        // eslint-disable-next-line @next/next/no-img-element -- a private file served by /api/media
        : <img src={media.url} alt={media.name} className="w-full max-h-80 object-contain rounded-lg bg-white" />}
      <div className="flex items-center gap-2 flex-wrap text-xs text-gray-500">
        <span className="flex-1 min-w-0 truncate">{media.kind === "audio" ? "Voice note" : media.kind === "video" ? "Video" : "Photo"}{media.seconds ? ` · ${fmtSeconds(media.seconds)}` : ""} · {fmtBytes(media.size)}</span>
        <a href={media.downloadUrl} download className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-700 font-semibold hover:bg-gray-100"><Download className="w-3.5 h-3.5" /> Download</a>
        {onDelete && <button type="button" onClick={onDelete} className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-600 font-semibold hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /> Delete</button>}
      </div>
    </div>
  );
}

/** A small "▶ Video 0:19" button with a Download icon: opens the video in a pop-up player (no big black box on a list). */
export function VideoButton({ media, label = "Video" }: { media: MediaInfo; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-flex items-center gap-1" data-testid="video-button">
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50 text-violet-700 text-xs font-semibold hover:bg-violet-100">
        <Play className="w-3.5 h-3.5" /> {label}{media.seconds ? ` ${fmtSeconds(media.seconds)}` : ""}
      </button>
      <a href={media.downloadUrl} download title="Download video" aria-label="Download video" className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"><Download className="w-3.5 h-3.5" /></a>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="w-full max-w-3xl" onClick={e => e.stopPropagation()}>
            <video src={media.url} controls autoPlay className="w-full max-h-[80vh] rounded-xl bg-black" />
            <div className="flex justify-end gap-2 mt-2">
              <a href={media.downloadUrl} download className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-sm font-semibold text-gray-700"><Download className="w-4 h-4" /> Download</a>
              <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 rounded-lg bg-white/20 text-sm font-semibold text-white">Close</button>
            </div>
          </div>
        </div>
      )}
    </span>
  );
}

/**
 * One video or voice note for a homework or an event: pick it (or record a voice note), see it uploading, then play it
 * with Delete. `value` is what is attached now; onChange gets the new one (or null after Delete).
 */
export function MediaField({ kind, owner, value, onChange, canDelete = true, label, onBusy }: {
  kind: "video" | "audio"; owner: Owner; value: MediaInfo | null; onChange: (m: MediaInfo | null) => void; canDelete?: boolean; label?: string;
  /** true while recording or uploading, so the form can keep Save off until the file is attached */
  onBusy?: (busy: boolean) => void;
}) {
  const confirm = useConfirm();
  const [progress, setProgress] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const lim = limitsOf(kind);
  // a field that was replaced (another subject picked) must not attach a late upload to the new subject
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const busy = progress != null || recording;
  const busyRef = useRef(onBusy);
  busyRef.current = onBusy;
  useEffect(() => { busyRef.current?.(busy); }, [busy]);
  useEffect(() => () => { busyRef.current?.(false); }, []);

  const send = async (file: Blob, name: string) => {
    setError("");
    const c = await checkMedia(file, kind);
    if (c.error) { setError(c.error); return; }
    if (kind === "audio" && c.seconds == null && !/mp4|m4a|aac/.test(file.type)) { setError("Could not read the length of this voice note."); return; }
    setProgress(0);
    try {
      const m = await uploadMedia(file, { owner, kind, name, seconds: c.seconds }, p => { if (alive.current) setProgress(p); });
      if (!alive.current) return;   // the teacher moved to another subject meanwhile: do not attach it there
      if (value && canDelete) { try { await deleteMediaFile(value.id); } catch { /* the old one stays if it is not ours */ } }
      onChange(m);
    } catch (e: any) { if (alive.current) setError(e.message || "Upload failed."); }
    finally { if (alive.current) setProgress(null); }
  };
  const remove = async () => {
    if (!value) return;
    if (!(await confirm(`Delete this ${what(kind)}? It cannot be brought back.`))) return;
    try { await deleteMediaFile(value.id); onChange(null); } catch (e: any) { setError(e.message); }
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-gray-500">{label ?? (kind === "video" ? "Video" : "Voice note")} <span className="font-normal text-gray-400">(optional · max {lim.maxSeconds / 60} min, {fmtBytes(lim.maxBytes)})</span></p>
      {value ? <MediaPlayer media={value} onDelete={canDelete ? remove : undefined} compact /> : progress != null ? (
        <div className="rounded-xl border border-gray-200 p-3"><p className="text-xs text-gray-500 mb-1">Uploading… {progress}%</p><div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-blue-500 transition-all" style={{ width: `${progress}%` }} /></div></div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 cursor-pointer hover:bg-gray-50">
            {kind === "video" ? <Video className="w-4 h-4" /> : <Upload className="w-4 h-4" />} {kind === "video" ? "Choose video" : "Choose audio file"}
            <input type="file" data-testid={`pick-${kind}`} accept={kind === "video" ? "video/mp4,video/quicktime,.mp4,.mov" : "audio/*,.m4a,.mp3,.webm,.ogg"} className="hidden"
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void send(f, f.name); }} />
          </label>
          {kind === "audio" && <VoiceRecorder maxSeconds={lim.maxSeconds} onRecording={setRecording} onDone={(blob, name) => void send(blob, name)} />}
        </div>
      )}
      {error && <p className="flex items-center gap-1.5 text-xs text-red-600"><AlertCircle className="w-3.5 h-3.5" />{error}</p>}
    </div>
  );
}

/** Record a voice note in the browser: Record -> Stop, and it is attached straight away (listen to it in the player above
 * and Delete to record again). Stops by itself at the limit. Leaving the field (another subject) drops a recording. */
export function VoiceRecorder({ maxSeconds, onDone, onRecording }: { maxSeconds: number; onDone: (blob: Blob, name: string) => void; onRecording?: (on: boolean) => void }) {
  const [state, setState] = useState<"idle" | "recording">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearInterval(timer.current);
      const r = rec.current;
      if (r) { r.onstop = null; if (r.state === "recording") r.stop(); r.stream.getTracks().forEach(t => t.stop()); }
    };
  }, []);
  useEffect(() => { onRecording?.(state === "recording"); }, [state, onRecording]);
  useEffect(() => () => onRecording?.(false), [onRecording]);

  const ext = (t: string) => (t.includes("mp4") ? "m4a" : t.includes("ogg") ? "ogg" : "webm");
  const start = async () => {
    setErr("");
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { setErr("This browser cannot record. Choose an audio file instead."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) { stream.getTracks().forEach(t => t.stop()); return; }
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find(t => MediaRecorder.isTypeSupported?.(t)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 64000 } : undefined);
      const parts: Blob[] = [];
      r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (!alive.current) return;
        setState("idle");
        const b = new Blob(parts, { type: r.mimeType || type || "audio/webm" });
        if (b.size > 0) onDone(b, `voice-note.${ext(b.type)}`);   // attached at once: no separate "Use this" step to forget
      };
      rec.current = r;
      r.start(1000);
      setElapsed(0); setState("recording");
      const t0 = Date.now();
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - t0) / 1000);
        setElapsed(s);
        if (s >= maxSeconds) stop();
      }, 250);
    } catch { setErr("Microphone not allowed. Allow it in the browser, or choose an audio file."); }
  };
  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; if (rec.current?.state === "recording") rec.current.stop(); };

  return (
    <span className="inline-flex items-center gap-2 flex-wrap">
      {state === "idle" && <button type="button" onClick={start} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700 hover:bg-rose-100"><Mic className="w-4 h-4" /> Record voice note</button>}
      {state === "recording" && <button type="button" onClick={stop} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-600 text-sm font-semibold text-white animate-pulse"><Square className="w-4 h-4" /> Stop · {fmtSeconds(elapsed)} / {fmtSeconds(maxSeconds)}</button>}
      {err && <span className="text-xs text-red-600">{err}</span>}
    </span>
  );
}
