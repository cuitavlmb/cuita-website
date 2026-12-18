"use client";
import { useState, useEffect, useMemo, useCallback } from "react";
import { schoolDate } from "@/config/school.config";
import { NotebookPen, Save, Trash2, Check, AlertCircle, CheckCircle2, X, Upload } from "lucide-react";
import { useSchoolData, ClassItem } from "@/context/SuperAdminDataContext";
import { MediaField, type MediaInfo } from "@/components/shared/MediaKit";
import { MEDIA_LIMITS } from "@/config/school.config";

const MAX_CONTENT = 10000;

export function TeacherHomework({ actingAsTeacherId }: { actingAsTeacherId?: number }) {
  const { classList, assignedClasses, subjectsByClass } = useSchoolData();

  const restrictedClassList = assignedClasses && assignedClasses.length > 0
    ? classList.filter((c: ClassItem) => assignedClasses.includes(c.id))
    : classList;

  const today = schoolDate();

  const [selectedClass, setSelectedClass] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [selectedDate, setSelectedDate] = useState(today);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [content, setContent] = useState("");
  const [image, setImage] = useState<string>("");          // picture of the homework (optional)
  const [uploading, setUploading] = useState(false);
  const [video, setVideo] = useState<MediaInfo | null>(null);   // one video (optional)
  const [audio, setAudio] = useState<MediaInfo | null>(null);   // one voice note (optional)
  // recording / uploading the video or voice note: Save waits for it, or the homework would be saved without it
  const [mediaBusy, setMediaBusy] = useState<{ video: boolean; audio: boolean }>({ video: false, audio: false });
  const busyVideo = useCallback((b: boolean) => setMediaBusy(p => (p.video === b ? p : { ...p, video: b })), []);
  const busyAudio = useCallback((b: boolean) => setMediaBusy(p => (p.audio === b ? p : { ...p, audio: b })), []);
  const mediaWorking = mediaBusy.video || mediaBusy.audio;
  const [assignedMedia, setAssignedMedia] = useState<Record<string, { video: MediaInfo | null; audio: MediaInfo | null }>>({});

  // subject -> saved content for the current class+section+date
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [assignedImg, setAssignedImg] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const classConfig = classList.find((c: ClassItem) => c.id === selectedClass);
  const sections = classConfig?.sections ?? [];
  const subjects = useMemo(() => subjectsByClass[selectedClass] ?? [], [subjectsByClass, selectedClass]);

  const ready = Boolean(selectedClass && selectedSection && selectedDate);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3000);
  };

  const loadAssigned = useCallback(async () => {
    if (!actingAsTeacherId || !selectedClass || !selectedSection || !selectedDate) {
      setAssigned({});
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/teacher/homework?teacherId=${actingAsTeacherId}&class=${encodeURIComponent(selectedClass)}&section=${encodeURIComponent(selectedSection)}&date=${selectedDate}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load homework");
      const map: Record<string, string> = {};
      const imgs: Record<string, string> = {};
      const media: Record<string, { video: MediaInfo | null; audio: MediaInfo | null }> = {};
      for (const h of data.homework || []) { map[h.subject] = h.content; if (h.image) imgs[h.subject] = h.image; media[h.subject] = { video: h.video ?? null, audio: h.audio ?? null }; }
      setAssigned(map);
      setAssignedImg(imgs);
      setAssignedMedia(media);
    } catch (e: any) {
      showToast("error", e.message || "Failed to load homework");
      setAssigned({});
    } finally {
      setLoading(false);
    }
  }, [actingAsTeacherId, selectedClass, selectedSection, selectedDate]);

  useEffect(() => { loadAssigned(); }, [loadAssigned]);

  // When picking a subject, prefill the textarea with its already-assigned content.
  const pickSubject = (subject: string) => {
    setSelectedSubject(subject);
    setContent(assigned[subject] ?? "");
    setImage(assignedImg[subject] ?? "");
    setVideo(assignedMedia[subject]?.video ?? null);
    setAudio(assignedMedia[subject]?.audio ?? null);
  };

  // Reset the subject editor whenever the class/section/date changes.
  useEffect(() => { setSelectedSubject(""); setContent(""); setImage(""); setVideo(null); setAudio(null); }, [selectedClass, selectedSection, selectedDate]);
  // only the teacher who uploaded a video / voice note may delete it (the server checks this too)
  const mine = (m: MediaInfo | null) => !m || m.uploadedBy === `teacher:${actingAsTeacherId}`;

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) { showToast("error", "Only JPEG and PNG pictures are allowed."); return; }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/teacher/homework/photo", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
      setImage(data.url);
    } catch (e: any) {
      showToast("error", e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!actingAsTeacherId || !selectedSubject) return;
    if (mediaWorking) { showToast("error", "Wait for the voice note / video to finish uploading."); return; }
    const trimmed = content.trim();
    if (!trimmed) { showToast("error", "Enter the homework content."); return; }
    setSaving(true);
    try {
      const res = await fetch(`/api/teacher/homework`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherId: actingAsTeacherId, date: selectedDate, classId: selectedClass,
          section: selectedSection, subject: selectedSubject, content: trimmed, image: image || undefined,
          videoId: video?.id ?? null, audioId: audio?.id ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save homework");
      setAssigned(prev => ({ ...prev, [selectedSubject]: trimmed }));
      setAssignedImg(prev => { const n = { ...prev }; if (image) n[selectedSubject] = image; else delete n[selectedSubject]; return n; });
      setAssignedMedia(prev => ({ ...prev, [selectedSubject]: { video, audio } }));
      showToast("success", `Homework saved for ${selectedSubject}.`);
    } catch (e: any) {
      showToast("error", e.message || "Failed to save homework");
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!actingAsTeacherId || !selectedSubject) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/teacher/homework?teacherId=${actingAsTeacherId}&class=${encodeURIComponent(selectedClass)}&section=${encodeURIComponent(selectedSection)}&date=${selectedDate}&subject=${encodeURIComponent(selectedSubject)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to clear homework");
      setAssigned(prev => { const n = { ...prev }; delete n[selectedSubject]; return n; });
      setAssignedImg(prev => { const n = { ...prev }; delete n[selectedSubject]; return n; });
      setContent(""); setImage(""); setVideo(null); setAudio(null);
      setAssignedMedia(prev => { const n = { ...prev }; delete n[selectedSubject]; return n; });
      showToast("success", `Homework cleared for ${selectedSubject}.`);
    } catch (e: any) {
      showToast("error", e.message || "Failed to clear homework");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center"><NotebookPen className="w-5 h-5 text-emerald-600" /></div>
        <div>
          <h2 className="text-lg font-black text-gray-800">Home Work</h2>
          <p className="text-xs text-gray-400">Assign daily homework per class, section and subject.</p>
        </div>
      </div>

      {/* Selectors */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Class</label>
            <select value={selectedClass} onChange={e => { setSelectedClass(e.target.value); setSelectedSection(""); }}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400">
              <option value="">Select class</option>
              {restrictedClassList.map((c: ClassItem) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Section</label>
            <select value={selectedSection} onChange={e => setSelectedSection(e.target.value)} disabled={!selectedClass}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:bg-gray-50">
              <option value="">Select section</option>
              {sections.map((sec: string) => <option key={sec} value={sec}>{sec}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Date</label>
            <input type="date" value={selectedDate} min={today} onChange={e => { if (e.target.value && e.target.value < today) { showToast("error", "Homework can only be given for today or a later day."); setSelectedDate(""); return; } setSelectedDate(e.target.value); }}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400" />
          </div>
        </div>
      </div>

      {!ready ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center text-gray-400">
          <NotebookPen className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Select a class, section and date to assign homework.</p>
        </div>
      ) : subjects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center text-gray-400">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No subjects configured for this class.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-[260px_1fr] gap-4">
          {/* Subject list */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide px-1 mb-2">Subjects {loading && "…"}</p>
            <div className="space-y-1">
              {subjects.map(subject => {
                const isAssigned = !!assigned[subject];
                const isSel = selectedSubject === subject;
                return (
                  <button key={subject} onClick={() => pickSubject(subject)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${isSel ? "bg-emerald-600 text-white" : "hover:bg-emerald-50 text-gray-700"}`}>
                    <span className="truncate">{subject}</span>
                    {isAssigned && <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-0.5 ${isSel ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-700"}`}><Check className="w-2.5 h-2.5" /> Assigned</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editor */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            {!selectedSubject ? (
              <div className="h-full min-h-[200px] flex items-center justify-center text-center text-gray-400">
                <p className="text-sm">Select a subject to add or edit its homework.</p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-black text-gray-800">{selectedSubject}</h3>
                  <span className="text-xs text-gray-400">{content.length}/{MAX_CONTENT}</span>
                </div>
                <textarea value={content} onChange={e => setContent(e.target.value.slice(0, MAX_CONTENT))}
                  maxLength={MAX_CONTENT} rows={10} placeholder={`Write the ${selectedSubject} homework for this day…`}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-y" />
                <div className="mt-3 flex items-center gap-3 flex-wrap">
                  <label className={`flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg text-sm font-semibold text-gray-700 cursor-pointer hover:bg-gray-50 ${uploading ? "opacity-60 pointer-events-none" : ""}`}>
                    <Upload className="w-4 h-4" /> {uploading ? "Uploading…" : image ? "Replace photo" : "Upload photo"}
                    <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={e => { void handlePhoto(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  {image && (
                    <span className="relative inline-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image} alt="Homework" className="h-16 w-16 object-cover rounded-lg border border-gray-200" />
                      <button type="button" aria-label="Delete photo" title="Delete photo" onClick={() => setImage("")} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1"><X className="w-3 h-3" /></button>
                    </span>
                  )}
                </div>
                <div className="mt-4 grid md:grid-cols-2 gap-4">
                  {/* keyed by class, section, date and subject: each subject starts with its own empty recorder and upload */}
                  <MediaField key={`${selectedClass}|${selectedSection}|${selectedDate}|${selectedSubject}|video`} kind="video" owner="homework" value={video} onChange={setVideo} canDelete={mine(video)} onBusy={busyVideo} />
                  <MediaField key={`${selectedClass}|${selectedSection}|${selectedDate}|${selectedSubject}|audio`} kind="audio" owner="homework" value={audio} onChange={setAudio} canDelete={mine(audio)} onBusy={busyAudio} />
                </div>
                <p className="mt-2 text-xs text-gray-400">The photo, video and voice note are kept for {MEDIA_LIMITS.homeworkKeepDays} days, then removed automatically (the homework text stays). Press Save to keep the changes.</p>
                <div className="flex gap-2 mt-3">
                  <button onClick={handleSave} disabled={saving || !content.trim() || mediaWorking} title={mediaWorking ? "Wait for the voice note / video to finish uploading." : undefined}
                    className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50">
                    <Save className="w-4 h-4" /> {saving ? "Saving…" : "Save Homework"}
                  </button>
                  {assigned[selectedSubject] && (
                    <button onClick={handleClear} disabled={saving}
                      className="flex items-center gap-2 border border-rose-200 text-rose-600 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-rose-50 disabled:opacity-50">
                      <Trash2 className="w-4 h-4" /> Clear
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-semibold ${toast.type === "success" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"}`}>
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <X className="w-4 h-4" />}
          {toast.text}
        </div>
      )}
    </div>
  );
}
