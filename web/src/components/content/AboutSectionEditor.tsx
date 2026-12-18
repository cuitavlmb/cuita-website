"use client";

import { useState } from "react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { Save, Edit } from "lucide-react";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

export function AboutSectionEditor() {
  const { content, updateAboutSection } = useWebsiteContent();

  const [saveMessage, setSaveMessage] = useState("");
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(content.aboutTitle);
  const [text, setText] = useState(content.aboutText);

  const flash = (msg: string) => {
    setSaveMessage(msg);
    setTimeout(() => setSaveMessage(""), 3000);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    await confirm.action();
    setConfirm(null);
  };

  const startEdit = () => {
    setTitle(content.aboutTitle);
    setText(content.aboutText);
    setIsEditing(true);
  };

  const save = () => setConfirm({
    title: "Save About section?",
    message: "This updates the \"About Our School\" heading and paragraph on the home page.",
    action: async () => {
      await updateAboutSection(title, text);
      setIsEditing(false);
      flash("About section saved successfully!");
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">About Section Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit the "About Our School" heading and paragraph</p>
      </div>

      {/* Save Message */}
      {saveMessage && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-green-800 text-sm">
          {saveMessage}
        </div>
      )}

      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">About Our School</h2>
          {isEditing ? (
            <button onClick={save} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold shadow-sm text-sm">
              <Save className="w-4 h-4" /> Save
            </button>
          ) : (
            <button onClick={startEdit} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm">
              <Edit className="w-3.5 h-3.5" /> Edit
            </button>
          )}
        </div>

        {isEditing ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Heading</label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g., About Our School"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 text-lg font-bold"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Paragraph</label>
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Describe your school..."
                rows={6}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-lg font-bold text-gray-800">{content.aboutTitle}</p>
            <p className="text-sm text-gray-600 leading-relaxed">{content.aboutText}</p>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        message={confirm?.message ?? ""}
        danger={confirm?.danger}
        confirmLabel={confirm?.confirmLabel}
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
