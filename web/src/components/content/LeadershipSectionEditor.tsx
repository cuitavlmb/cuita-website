"use client";

import PersonAvatar from "@/components/shared/PersonAvatar";
import { useRef, useState } from "react";
import { useWebsiteContent, type LeadershipMember } from "@/context/WebsiteContentContext";
import { Save, Edit, Check, X, Upload, User, Phone, Trash2, Plus } from "lucide-react";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/content/upload", { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
  return data.url as string;
}

export function LeadershipSectionEditor() {
  const { content, updateLeadershipSection, updateLeadershipMember, addLeadershipMember, removeLeadershipMember } = useWebsiteContent();
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [sectionTitle, setSectionTitle] = useState(content.leadershipTitle);
  const [sectionSubtitle, setSectionSubtitle] = useState(content.leadershipSubtitle);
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
    setSectionTitle(content.leadershipTitle);
    setSectionSubtitle(content.leadershipSubtitle);
    setIsEditingHeader(true);
  };

  const handleSaveSection = () => setConfirm({
    title: "Save section header?",
    message: "This updates the Leadership section title and subtitle on the home page.",
    action: async () => {
      await updateLeadershipSection(sectionTitle, sectionSubtitle);
      setIsEditingHeader(false);
      flash("Section titles saved successfully!");
    },
  });

  const handleSaveMember = (id: string, data: { name: string; title: string; bio: string; phone: string }) => setConfirm({
    title: "Save changes?",
    message: `This updates the "${data.name}" card on the home page.`,
    action: async () => {
      await updateLeadershipMember(id, data);
      setEditingId(null);
      flash("Leadership member updated successfully!");
    },
  });

  const handleDeleteMember = (member: LeadershipMember) => setConfirm({
    title: "Delete this leadership card?",
    message: `"${member.name}" will be removed from the home page.`,
    danger: true,
    confirmLabel: "Delete",
    action: async () => {
      await removeLeadershipMember(member.id);
      flash("Leadership member removed.");
    },
  });

  const handleAddMember = (data: { name: string; title: string; bio: string; phone: string; photo: string | null }) => {
    addLeadershipMember(data);
    flash("Leadership member added successfully!");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">Leadership Section Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit the leadership profiles shown on the home page</p>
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
                placeholder="e.g., Our Leadership"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 text-lg font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Subtitle</label>
              <textarea
                value={sectionSubtitle}
                onChange={e => setSectionSubtitle(e.target.value)}
                placeholder="e.g., Guided by dedicated leaders committed to..."
                rows={3}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-lg font-bold text-gray-800">{content.leadershipTitle}</p>
            <p className="text-sm text-gray-500">{content.leadershipSubtitle}</p>
          </div>
        )}
      </div>

      {/* Leadership List */}
      <div className="space-y-4">
        <h2 className="font-bold text-gray-800">Leadership Profiles</h2>

        {content.leadership.map((member) => (
          <MemberCard
            key={member.id}
            member={member}
            isEditing={editingId === member.id}
            onEdit={() => setEditingId(member.id)}
            onSave={handleSaveMember}
            onCancel={() => setEditingId(null)}
            onDelete={() => handleDeleteMember(member)}
            onPhotoChange={(url) => updateLeadershipMember(member.id, { photo: url })}
            flash={flash}
          />
        ))}

        <AddMemberForm onAdd={handleAddMember} flash={flash} />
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

// ── Member Card Component ─────────────────────────────────────────────────────

function MemberCard({
  member,
  isEditing,
  onEdit,
  onSave,
  onCancel,
  onDelete,
  onPhotoChange,
  flash,
}: {
  member: LeadershipMember;
  isEditing: boolean;
  onEdit: () => void;
  onSave: (id: string, data: { name: string; title: string; bio: string; phone: string }) => void;
  onCancel: () => void;
  onDelete: () => void;
  onPhotoChange: (url: string) => Promise<void>;
  flash: (msg: string) => void;
}) {
  const [formData, setFormData] = useState({ name: member.name, title: member.title, bio: member.bio, phone: member.phone || "" });
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoUploading, setPhotoUploading] = useState(false);

  const handleSave = () => onSave(member.id, formData);

  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoUploading(true);
    try {
      const url = await uploadFile(file);
      await onPhotoChange(url);
      flash("Photo uploaded successfully!");
    } catch {
      flash("Photo upload failed — please try again.");
    } finally {
      setPhotoUploading(false);
    }
  };

  if (isEditing) {
    return (
      <div className="bg-white rounded-xl shadow p-6 border-2 border-violet-400">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-lg bg-blue-100 flex items-center justify-center overflow-hidden flex-shrink-0 ring-2 ring-blue-200">
              <PersonAvatar fill src={member.photo || null} name={member.name} className="text-2xl" />
            </div>
            <button
              type="button"
              disabled={photoUploading}
              onClick={() => photoInputRef.current?.click()}
              className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />{photoUploading ? "Uploading…" : member.photo ? "Replace Photo" : "Upload Photo"}
            </button>
            <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Jane Doe"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 font-bold"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Title / Designation</label>
            <input
              type="text"
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g., President"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Bio</label>
            <textarea
              value={formData.bio}
              onChange={e => setFormData({ ...formData, bio: e.target.value })}
              placeholder="Short introduction..."
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Contact / Phone (optional)</label>
            <input
              type="text"
              value={formData.phone}
              onChange={e => setFormData({ ...formData, phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 15) })}
              inputMode="numeric"
              maxLength={15}
              placeholder="e.g., 9876543210"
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4 flex-1 min-w-0 basis-60">
          <div className="w-14 h-14 rounded-lg bg-blue-100 flex items-center justify-center overflow-hidden flex-shrink-0 ring-2 ring-blue-200">
            <PersonAvatar fill src={member.photo || null} name={member.name} className="text-2xl" />
          </div>
          <div className="min-w-0 break-words">
            <p className="text-xs font-semibold text-violet-600 mb-1">{member.title}</p>
            <h3 className="text-lg font-bold text-gray-800 mb-1">{member.name}</h3>
            <p className="text-sm text-gray-600">{member.bio}</p>
            {member.phone && (
              <p className="flex items-center gap-1.5 text-sm text-gray-500 mt-1">
                <Phone className="w-3.5 h-3.5" />
                {member.phone}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={onEdit}
            className="flex items-center gap-2 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm"
          >
            <Edit className="w-3.5 h-3.5" />
            Edit
          </button>
          <button
            onClick={onDelete}
            className="flex items-center gap-2 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg transition-colors font-semibold text-sm"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Add Member Form ───────────────────────────────────────────────────────────

function AddMemberForm({
  onAdd,
  flash,
}: {
  onAdd: (data: { name: string; title: string; bio: string; phone: string; photo: string | null }) => void;
  flash: (msg: string) => void;
}) {
  const [formData, setFormData] = useState({ name: "", title: "", bio: "", phone: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoUploading, setPhotoUploading] = useState(false);

  const handlePhotoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoUploading(true);
    try {
      const url = await uploadFile(file);
      setPhoto(url);
      flash("Photo uploaded successfully!");
    } catch {
      flash("Photo upload failed — please try again.");
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSubmit = () => {
    if (!formData.name.trim() || !formData.title.trim()) return;
    onAdd({ ...formData, photo });
    setFormData({ name: "", title: "", bio: "", phone: "" });
    setPhoto(null);
  };

  return (
    <div className="bg-white rounded-xl shadow p-6 border-2 border-dashed border-gray-300">
      <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
        <Plus className="w-4 h-4" />
        Add New Member
      </h3>
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-lg bg-blue-100 flex items-center justify-center overflow-hidden flex-shrink-0 ring-2 ring-blue-200">
            {photo ? (
              <img src={photo} alt="New member" className="w-full h-full object-cover" />
            ) : (
              <User className="w-7 h-7 text-blue-400" />
            )}
          </div>
          <button
            type="button"
            disabled={photoUploading}
            onClick={() => photoInputRef.current?.click()}
            className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />{photoUploading ? "Uploading…" : photo ? "Replace Photo" : "Upload Photo"}
          </button>
          <input ref={photoInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handlePhotoPicked} />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-600 mb-2">Name</label>
          <input
            type="text"
            value={formData.name}
            onChange={e => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g., Jane Doe"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 font-bold"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-600 mb-2">Title / Designation</label>
          <input
            type="text"
            value={formData.title}
            onChange={e => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g., President"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-600 mb-2">Bio</label>
          <textarea
            value={formData.bio}
            onChange={e => setFormData({ ...formData, bio: e.target.value })}
            placeholder="Short introduction..."
            rows={4}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-600 mb-2">Contact / Phone (optional)</label>
          <input
            type="text"
            value={formData.phone}
            onChange={e => setFormData({ ...formData, phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 15) })}
              inputMode="numeric"
              maxLength={15}
            placeholder="e.g., 9876543210"
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
          />
        </div>

        <button
          onClick={handleSubmit}
          disabled={!formData.name.trim() || !formData.title.trim()}
          className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" />
          Add Member
        </button>
      </div>
    </div>
  );
}
