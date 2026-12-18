"use client";
import { useState, useEffect, useCallback } from "react";
import { MessageSquare, Send, Clock, CheckCircle2, Plus } from "lucide-react";

interface TeacherMessage {
  id: number; subject: string; message: string; status: "pending" | "responded";
  teacher_reply: string | null; replied_by: string | null; created_at: string;
  student_name: string; class: string; section: string;
  sender?: "parent" | "teacher"; parent_response?: string | null; parent_responded_at?: string | null;
}
interface HomeroomStudent { id: number; name: string; class: string; section: string; roll_no: string | null }

export function TeacherMessages({ teacherId, teacherName }: { teacherId: number; teacherName: string }) {
  const [messages, setMessages] = useState<TeacherMessage[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [sendingId,  setSendingId]  = useState<number | null>(null);
  const [students, setStudents] = useState<HomeroomStudent[]>([]);
  const [composeOpen, setComposeOpen] = useState(false);
  const [cStudent, setCStudent] = useState("");
  const [cGroup, setCGroup] = useState("");      // "" = all my classes, else "class|section"
  const [cSearch, setCSearch] = useState("");
  const [cSubject, setCSubject] = useState("");
  const [cMessage, setCMessage] = useState("");
  const [cSending, setCSending] = useState(false);
  const [cError, setCError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/messages?teacherId=${teacherId}`);
      const data = await res.json();
      setMessages(data.messages || []);
      setStudents(data.students || []);
    } finally {
      setLoading(false);
    }
  }, [teacherId]);

  useEffect(() => { load(); }, [load]);

  const handleReply = async (id: number) => {
    const reply = (replyText[id] || "").trim();
    if (!reply) return;
    setSendingId(id);
    try {
      const res = await fetch(`/api/teacher/messages/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply, repliedBy: teacherName }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to reply");
      setReplyText(prev => ({ ...prev, [id]: "" }));
      await load();
    } finally {
      setSendingId(null);
    }
  };

  // A remark / complaint the teacher wrote (sender "teacher") waits for the PARENT, so it is listed apart from the parents' messages
  const sentByMe  = messages.filter(m => m.sender === "teacher");
  const fromParents = messages.filter(m => m.sender !== "teacher");
  const pending   = fromParents.filter(m => m.status === "pending");
  const responded = fromParents.filter(m => m.status === "responded");

  // A teacher can be class teacher of several sections and a class has many students: pick the class first, then search by name or roll number
  const groups = Array.from(new Set(students.map(st => `${st.class}|${st.section}`)));
  const inGroup = students.filter(st => !cGroup || `${st.class}|${st.section}` === cGroup);
  const q = cSearch.trim().toLowerCase();
  const matching = inGroup.filter(st => !q || st.name.toLowerCase().includes(q) || String(st.roll_no ?? "").toLowerCase() === q);

  const handleCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cStudent || !cSubject.trim() || !cMessage.trim()) return;
    setCSending(true); setCError("");
    try {
      const res = await fetch("/api/teacher/messages", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: Number(cStudent), subject: cSubject.trim(), message: cMessage.trim() }),
      });
      if (!res.ok) { setCError((await res.json().catch(() => ({}))).error || "Could not send"); return; }
      setCStudent(""); setCSubject(""); setCMessage(""); setComposeOpen(false);
      await load();
    } finally {
      setCSending(false);
    }
  };

  const renderSentCard = (m: TeacherMessage) => (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="font-bold text-gray-800">{m.subject}</p>
        <span className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${m.status === "responded" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
          {m.status === "responded" ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
          {m.status === "responded" ? "Parent responded" : "Awaiting parent"}
        </span>
      </div>
      <p className="text-xs text-gray-400 mb-2">{m.student_name} · Class {m.class} - {m.section}</p>
      <div className="bg-blue-50 text-blue-900 rounded-lg p-3 text-sm mb-2">
        <p className="text-xs font-semibold text-blue-500 mb-1">You wrote:</p>
        {m.message}
      </div>
      {m.parent_response && (
        <div className="bg-teal-50 text-teal-900 rounded-lg p-3 text-sm">
          <p className="text-xs font-semibold text-teal-600 mb-1">Parent responded:{m.parent_responded_at ? ` (${new Date(m.parent_responded_at).toLocaleDateString("en-IN")})` : ""}</p>
          {m.parent_response}
        </div>
      )}
      <p className="text-xs text-gray-400 mt-2">{new Date(m.created_at).toLocaleString()}</p>
    </div>
  );

  // a plain render function, not a component: a component declared inside another one is rebuilt on every key press and steals the cursor
  const renderCard = (m: TeacherMessage) => (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="font-bold text-gray-800">{m.subject}</p>
        <span className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${m.status === "responded" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
          {m.status === "responded" ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
          {m.status === "responded" ? "Responded" : "Pending"}
        </span>
      </div>
      <p className="text-xs text-gray-400 mb-2">{m.student_name} · Class {m.class} - {m.section}</p>
      <div className="bg-teal-50 text-teal-900 rounded-lg p-3 text-sm mb-2">{m.message}</div>
      {m.teacher_reply ? (
        <div className="bg-blue-50 text-blue-900 rounded-lg p-3 text-sm">
          <p className="text-xs font-semibold text-blue-500 mb-1">Your reply:</p>
          {m.teacher_reply}
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-2">
          <input type="text" value={replyText[m.id] || ""} onChange={e => setReplyText(prev => ({ ...prev, [m.id]: e.target.value }))}
            placeholder="Type a reply…"
            className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
          <button onClick={() => handleReply(m.id)} disabled={sendingId === m.id}
            className="flex items-center gap-1.5 px-3 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold hover:bg-teal-700 disabled:opacity-60 flex-shrink-0">
            <Send className="w-3.5 h-3.5" /> Reply
          </button>
        </div>
      )}
      <p className="text-xs text-gray-400 mt-2">{new Date(m.created_at).toLocaleString()}</p>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-black text-gray-800 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-rose-500" /> Messages
        </h2>
        <p className="text-xs text-gray-400 mt-0.5">From parents of your homeroom class</p>
      </div>

      {students.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <button type="button" onClick={() => setComposeOpen(o => !o)} className="flex items-center gap-2 text-sm font-bold text-teal-700">
            <Plus className="w-4 h-4" /> {composeOpen ? "Cancel" : "New Remark / Complaint"}
          </button>
          {composeOpen && (
            <form onSubmit={handleCompose} className="mt-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select value={cGroup} onChange={e => { setCGroup(e.target.value); setCStudent(""); }} aria-label="Class"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-400">
                  <option value="">All my classes</option>
                  {groups.map(g => { const [c, sec] = g.split("|"); return <option key={g} value={g}>Class {c} - {sec}</option>; })}
                </select>
                <input type="search" value={cSearch} onChange={e => { setCSearch(e.target.value); setCStudent(""); }} placeholder="Search student by name or roll no…" aria-label="Search student"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
              </div>
              <select value={cStudent} onChange={e => setCStudent(e.target.value)} required aria-label="Student"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-400">
                <option value="">{matching.length === 0 ? "No student matches" : `— Select student (${matching.length}) —`}</option>
                {matching.map(st => <option key={st.id} value={st.id}>{st.roll_no ? `${st.roll_no}. ` : ""}{st.name} · Class {st.class} - {st.section}</option>)}
              </select>
              <input type="text" value={cSubject} onChange={e => setCSubject(e.target.value)} placeholder="Subject" maxLength={200} required
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
              <textarea value={cMessage} onChange={e => setCMessage(e.target.value)} placeholder="Write the remark or complaint for the parents…" rows={4} maxLength={5000} required
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 resize-none" />
              {cError && <p className="text-xs text-red-600">{cError}</p>}
              <button type="submit" disabled={cSending}
                className="flex items-center gap-1.5 px-4 py-2 bg-teal-600 text-white rounded-lg text-sm font-semibold hover:bg-teal-700 disabled:opacity-60">
                <Send className="w-3.5 h-3.5" /> {cSending ? "Sending…" : "Send to Parent"}
              </button>
            </form>
          )}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-400 py-6 text-center">Loading messages…</p>
      ) : messages.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center text-sm text-gray-400">
          No messages yet.
        </div>
      ) : (
        <>
          {pending.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide">Pending ({pending.length})</h3>
              {pending.map(m => <div key={m.id}>{renderCard(m)}</div>)}
            </div>
          )}
          {responded.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide">Responded ({responded.length})</h3>
              {responded.map(m => <div key={m.id}>{renderCard(m)}</div>)}
            </div>
          )}
          {sentByMe.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-black text-gray-700 uppercase tracking-wide">Sent by me ({sentByMe.length})</h3>
              {sentByMe.map(m => <div key={m.id}>{renderSentCard(m)}</div>)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
