"use client";
import { useState, useEffect, useCallback } from "react";
import { Send, Info } from "lucide-react";

type RemarksTab = "view-remarks" | "complaints";

interface ParentMessage {
  id: number; subject: string; message: string; status: "pending" | "responded";
  teacher_reply: string | null; replied_by: string | null; replied_at: string | null; created_at: string;
  sender?: "parent" | "teacher"; teacher_name?: string | null; parent_response?: string | null; parent_responded_at?: string | null;
}

export function ParentMessages({ studentId, parentPhone, parentName, classTeacherName }: { studentId: number; parentPhone: string; parentName: string; classTeacherName?: string | null }) {
  const hasClassTeacher = !!classTeacherName;
  const [messages, setMessages] = useState<ParentMessage[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [remarksTab, setRemarksTab] = useState<RemarksTab>("view-remarks");
  const [subject,  setSubject]  = useState("");
  const [body,     setBody]     = useState("");
  const [sending,  setSending]  = useState(false);
  const [responseText, setResponseText] = useState<Record<number, string>>({});
  const [respondingId, setRespondingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/parent/messages?studentId=${studentId}`);
      const data = await res.json();
      setMessages(data.messages || []);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => { load(); }, [load]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasClassTeacher || !subject.trim() || !body.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/parent/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, parentPhone, subject: subject.trim(), message: body.trim() }),
      });
      if (res.ok) {
        setSubject(""); setBody("");
        await load();
      }
    } finally {
      setSending(false);
    }
  };

  // the parent answers a remark / complaint the class teacher wrote (one response)
  const handleRespond = async (id: number) => {
    const response = (responseText[id] || "").trim();
    if (!response) return;
    setRespondingId(id);
    try {
      const res = await fetch(`/api/parent/messages/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ response }),
      });
      if (res.ok) { setResponseText(prev => ({ ...prev, [id]: "" })); await load(); }
    } finally {
      setRespondingId(null);
    }
  };
  // a plain render function (not a component) so typing in the box keeps its focus
  const renderResponse = (m: ParentMessage) => m.sender !== "teacher" ? null : m.parent_response ? (
    <div className="mt-3 p-3 rounded-lg bg-teal-50 border border-teal-100">
      <p className="text-xs font-semibold mb-1 text-teal-700">Your response:{m.parent_responded_at ? ` (${new Date(m.parent_responded_at).toLocaleDateString("en-IN")})` : ""}</p>
      <p className="text-sm text-gray-700">{m.parent_response}</p>
    </div>
  ) : (
    <div className="mt-3 flex items-center gap-2">
      <input type="text" value={responseText[m.id] || ""} onChange={e => setResponseText(prev => ({ ...prev, [m.id]: e.target.value }))}
        placeholder="Write your response…" maxLength={5000} aria-label="Your response"
        className="flex-1 px-3 py-2 border-2 border-gray-200 rounded-lg text-sm focus:outline-none focus:border-teal-500" />
      <button type="button" onClick={() => handleRespond(m.id)} disabled={respondingId === m.id}
        className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-white rounded-lg text-sm font-semibold disabled:opacity-60 flex-shrink-0">Respond</button>
    </div>
  );

  const sorted = [...messages].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-100 p-2 flex gap-2">
        <button
          onClick={() => setRemarksTab("view-remarks")}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${remarksTab === "view-remarks" ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
        >
          All Messages
        </button>
        <button
          onClick={() => setRemarksTab("complaints")}
          className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${remarksTab === "complaints" ? "bg-teal-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}
        >
          My Messages
        </button>
      </div>

      {remarksTab === "view-remarks" && (
        <div className="space-y-4">
          {loading && <p className="text-sm text-gray-400 text-center py-6">Loading messages…</p>}
          {!loading && sorted.map(m => (
            <div key={m.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-black text-gray-800">{m.subject}</h4>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${m.sender === "teacher" ? "bg-blue-100 text-blue-700" : "bg-teal-100 text-teal-700"}`}>
                      {m.sender === "teacher" ? "Teacher" : "Parent"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">{new Date(m.created_at).toLocaleDateString("en-IN")}</p>
                </div>
                <span className={`text-xs px-3 py-1 rounded-full font-semibold ${m.status === "responded" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                  {m.status === "responded" ? "Responded" : "Pending"}
                </span>
              </div>
              <div className={`p-3 rounded-lg mb-3 border ${m.sender === "teacher" ? "bg-blue-50 border-blue-100" : "bg-teal-50 border-teal-100"}`}>
                <p className={`text-xs font-semibold mb-1 ${m.sender === "teacher" ? "text-blue-700" : "text-teal-700"}`}>{m.sender === "teacher" ? `${m.teacher_name || "Class teacher"} wrote:` : "You wrote:"}</p>
                <p className="text-sm text-gray-700">{m.message}</p>
              </div>
              {renderResponse(m)}
              {m.teacher_reply && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                  <p className="text-xs font-semibold mb-1 text-blue-700">
                    Teacher replied:{m.replied_at ? ` (${new Date(m.replied_at).toLocaleDateString("en-IN")})` : ""}
                  </p>
                  <p className="text-sm text-gray-700">{m.teacher_reply}</p>
                </div>
              )}
            </div>
          ))}
          {!loading && sorted.length === 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
              <p className="text-gray-500">No messages yet</p>
            </div>
          )}
        </div>
      )}

      {remarksTab === "complaints" && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-black text-gray-800 mb-4">Send Message to Teacher</h3>
            {hasClassTeacher ? (
              <form className="space-y-4" onSubmit={handleSend}>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Subject</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Enter subject"
                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-teal-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Message</label>
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value.slice(0, 500))}
                    placeholder="Write your message…"
                    rows={5}
                    maxLength={500}
                    className="w-full px-4 py-2 border-2 border-gray-200 rounded-lg focus:outline-none focus:border-teal-500 resize-none"
                    required
                  />
                  <p className="text-xs text-gray-400 mt-1 text-right">{body.length}/500</p>
                </div>
                <button
                  type="submit"
                  disabled={sending}
                  className="w-full bg-teal-500 hover:bg-teal-400 text-white py-3 rounded-lg font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-70"
                >
                  <Send className="w-5 h-5" />
                  {sending ? "Sending…" : "Send Message"}
                </button>
              </form>
            ) : (
              <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-amber-800 text-sm">
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>Class teacher is not assigned for the class.</span>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-black text-gray-800 mb-4">Your Messages</h3>
            <div className="space-y-3">
              {sorted.map(m => (
                <div key={m.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-gray-800 text-sm">{m.subject}</h4>
                    <span className={`text-xs px-2 py-1 rounded-full font-semibold ${m.status === "responded" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                      {m.status === "responded" ? "Responded" : "Pending"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mb-2">{new Date(m.created_at).toLocaleDateString("en-IN")}</p>
                  <p className="text-sm text-gray-600">{m.sender === "teacher" ? <span className="font-semibold text-blue-700">{m.teacher_name || "Class teacher"}: </span> : null}{m.message}</p>
                  {renderResponse(m)}
                  {m.teacher_reply && (
                    <div className="mt-3 pt-3 border-t border-gray-200">
                      <p className="text-xs text-blue-700 font-semibold mb-1">{m.replied_by ? `${m.replied_by}'s` : "Teacher's"} Reply:</p>
                      <p className="text-sm text-gray-700">{m.teacher_reply}</p>
                    </div>
                  )}
                </div>
              ))}
              {sorted.length === 0 && (
                <p className="text-gray-500 text-sm text-center py-4">No sent messages yet</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
