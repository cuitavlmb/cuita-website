"use client";

import { useState } from "react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { Save, Edit, Check, X } from "lucide-react";
import { WHY_CHOOSE_US_ICONS, WHY_CHOOSE_US_ICON_NAMES } from "@/lib/whyChooseUsIcons";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

export function WhyChooseUsSectionEditor() {
  const { content, updateWhyChooseUsSection, updateWhyChooseUsItem } = useWebsiteContent();
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [sectionTitle, setSectionTitle] = useState(content.whyChooseUsTitle);
  const [sectionSubtitle, setSectionSubtitle] = useState(content.whyChooseUsSubtitle);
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
    setSectionTitle(content.whyChooseUsTitle);
    setSectionSubtitle(content.whyChooseUsSubtitle);
    setIsEditingHeader(true);
  };

  const handleSaveSection = () => setConfirm({
    title: "Save section header?",
    message: "This updates the Why Choose Us section title and subtitle on the home page.",
    action: async () => {
      await updateWhyChooseUsSection(sectionTitle, sectionSubtitle);
      setIsEditingHeader(false);
      flash("Section titles saved successfully!");
    },
  });

  const handleEditItem = (id: string) => {
    setEditingId(id);
  };

  const handleSaveItem = (id: string, data: { title: string; description: string; icon: string }) => setConfirm({
    title: "Save item changes?",
    message: `This updates the "${data.title}" card on the home page.`,
    action: async () => {
      await updateWhyChooseUsItem(id, data);
      setEditingId(null);
      flash("Item updated successfully!");
    },
  });

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">Why Choose Us Section Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit the reasons why parents should choose your institution</p>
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
                placeholder="e.g., Why Choose Us"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 text-lg font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Subtitle</label>
              <textarea
                value={sectionSubtitle}
                onChange={e => setSectionSubtitle(e.target.value)}
                placeholder="e.g., Discover what makes CUITA School the perfect choice..."
                rows={2}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-lg font-bold text-gray-800">{content.whyChooseUsTitle}</p>
            <p className="text-sm text-gray-500">{content.whyChooseUsSubtitle}</p>
          </div>
        )}
      </div>

      {/* Items List */}
      <div className="space-y-4">
        <h2 className="font-bold text-gray-800">Features</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {content.whyChooseUs.map((item) => (
            <WhyChooseUsCard
              key={item.id}
              item={item}
              isEditing={editingId === item.id}
              onEdit={() => handleEditItem(item.id)}
              onSave={handleSaveItem}
              onCancel={handleCancelEdit}
            />
          ))}
        </div>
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

// ── Why Choose Us Card Component ────────────────────────────────────────────

function WhyChooseUsCard({
  item,
  isEditing,
  onEdit,
  onSave,
  onCancel,
}: {
  item: { id: string; title: string; description: string; icon: string };
  isEditing: boolean;
  onEdit: () => void;
  onSave: (id: string, data: { title: string; description: string; icon: string }) => void;
  onCancel: () => void;
}) {
  const [formData, setFormData] = useState(item);
  const Icon = WHY_CHOOSE_US_ICONS[item.icon] ?? WHY_CHOOSE_US_ICONS.BookOpen;

  const handleSave = () => {
    onSave(item.id, formData);
  };

  if (isEditing) {
    const PreviewIcon = WHY_CHOOSE_US_ICONS[formData.icon] ?? WHY_CHOOSE_US_ICONS.BookOpen;
    return (
      <div className="bg-white rounded-xl shadow p-6 border-2 border-violet-400">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Icon</label>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-violet-100 text-violet-600 flex items-center justify-center flex-shrink-0">
                <PreviewIcon className="w-5 h-5" />
              </div>
              <select
                value={formData.icon}
                onChange={e => setFormData({ ...formData, icon: e.target.value })}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              >
                {WHY_CHOOSE_US_ICON_NAMES.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g., Academic Excellence"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 font-bold"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-600 mb-2">Description</label>
            <textarea
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              placeholder="Brief description..."
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSave}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors font-semibold text-sm"
            >
              <Check className="w-4 h-4" />
              Save
            </button>
            <button
              onClick={onCancel}
              className="flex items-center gap-2 px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors font-semibold text-sm"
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
      <div className="flex items-start justify-between mb-3">
        <div className="w-10 h-10 rounded-lg bg-violet-100 text-violet-600 flex items-center justify-center">
          <Icon className="w-5 h-5" />
        </div>
        <button
          onClick={onEdit}
          className="flex items-center gap-1 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm"
        >
          <Edit className="w-3.5 h-3.5" />
          Edit
        </button>
      </div>
      <h3 className="text-lg font-bold text-gray-800 mb-2">{item.title}</h3>
      <p className="text-sm text-gray-600">{item.description}</p>
    </div>
  );
}
