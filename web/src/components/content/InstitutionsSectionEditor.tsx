"use client";

import { useState } from "react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { Save, Edit, Check, X } from "lucide-react";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

export function InstitutionsSectionEditor() {
  const { content, updateInstitutionsSection, updateInstitution } = useWebsiteContent();
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [sectionTitle, setSectionTitle] = useState(content.institutionsTitle);
  const [sectionSubtitle, setSectionSubtitle] = useState(content.institutionsSubtitle);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const flash = (msg: string) => {
    setSaveMessage(msg);
    setTimeout(() => setSaveMessage(""), 3000);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    await confirm.action();
    setConfirm(null);
  };

  const startEditHeader = () => {
    setSectionTitle(content.institutionsTitle);
    setSectionSubtitle(content.institutionsSubtitle);
    setIsEditingHeader(true);
  };

  const handleSaveSection = () => setConfirm({
    title: "Save section header?",
    message: "This updates the Institutions section title and subtitle on the home page.",
    action: async () => {
      await updateInstitutionsSection(sectionTitle, sectionSubtitle);
      setIsEditingHeader(false);
      flash("Section titles saved successfully!");
    },
  });

  const handleEditInstitution = (id: string) => {
    setEditingId(id);
  };

  const handleSaveInstitution = (id: string, data: { ageRange: string; title: string; description: string }) => setConfirm({
    title: "Save institution changes?",
    message: `This updates the "${data.title}" card on the home page.`,
    action: async () => {
      await updateInstitution(id, data);
      setEditingId(null);
      flash("Institution updated successfully!");
    },
  });

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">Institutions Section Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit the institutions/stages information</p>
      </div>

      {/* Save Message */}
      {saveMessage && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-green-800 text-sm">
          {saveMessage}
        </div>
      )}

      {/* Section Header */}
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">Section Header</h2>
          {isEditingHeader ? (
            <button
              onClick={handleSaveSection}
              className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold shadow-sm"
            >
              <Save className="w-4 h-4" />
              Save Header
            </button>
          ) : (
            <button
              onClick={startEditHeader}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm"
            >
              <Edit className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
        </div>

        {isEditingHeader ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Title</label>
              <input
                type="text"
                value={sectionTitle}
                onChange={e => setSectionTitle(e.target.value)}
                placeholder="e.g., Our Group of Institutions"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 text-lg font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Subtitle</label>
              <textarea
                value={sectionSubtitle}
                onChange={e => setSectionSubtitle(e.target.value)}
                placeholder="e.g., From a child's first step into school to university entrance..."
                rows={3}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-lg font-bold text-gray-800">{content.institutionsTitle}</p>
            <p className="text-sm text-gray-500">{content.institutionsSubtitle}</p>
          </div>
        )}
      </div>

      {/* Institutions List */}
      <div className="space-y-4">
        <h2 className="font-bold text-gray-800">Institutions</h2>

        {content.institutions.map((institution) => (
          <InstitutionCard
            key={institution.id}
            institution={institution}
            isEditing={editingId === institution.id}
            onEdit={() => handleEditInstitution(institution.id)}
            onSave={handleSaveInstitution}
            onCancel={handleCancelEdit}
          />
        ))}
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

// ── Institution Card Component ──────────────────────────────────────────────

function InstitutionCard({
  institution,
  isEditing,
  onEdit,
  onSave,
  onCancel,
}: {
  institution: { id: string; ageRange: string; title: string; description: string };
  isEditing: boolean;
  onEdit: () => void;
  onSave: (id: string, data: { ageRange: string; title: string; description: string }) => void;
  onCancel: () => void;
}) {
  const [formData, setFormData] = useState(institution);

  const handleSave = () => {
    onSave(institution.id, formData);
  };

  if (isEditing) {
    return (
      <div className="bg-white rounded-xl shadow p-6 border-2 border-violet-400">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Age Range / Class</label>
            <input
              type="text"
              value={formData.ageRange}
              onChange={e => setFormData({ ...formData, ageRange: e.target.value })}
              placeholder="e.g., Ages 2–3 or Class 1–5"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g., Pre-Nursery"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 font-bold"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Description</label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              placeholder="Description of this institution stage..."
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-semibold"
            >
              <Check className="w-4 h-4" />
              Save
            </button>
            <button
              onClick={onCancel}
              className="flex items-center gap-2 px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors font-semibold"
            >
              <X className="w-4 h-4" />
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow p-6 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0 break-words">
          <p className="text-xs font-semibold text-violet-600 mb-1">{institution.ageRange}</p>
          <h3 className="text-lg font-bold text-gray-800 mb-2">{institution.title}</h3>
          <p className="text-sm text-gray-600">{institution.description}</p>
        </div>
        <button
          onClick={onEdit}
          className="flex items-center gap-2 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm flex-shrink-0"
        >
          <Edit className="w-3.5 h-3.5" />
          Edit
        </button>
      </div>
    </div>
  );
}
