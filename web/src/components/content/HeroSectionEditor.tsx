"use client";

import { useState, useRef, useEffect } from "react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { Save, Plus, Trash2, Award, Upload, X, Edit } from "lucide-react";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

async function uploadFile(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/content/upload", { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
  return data.url as string;
}

export function HeroSectionEditor() {
  const { content, updateHero, addHeroStat, updateHeroStat, deleteHeroStat, updateLogo, updatePhoto, deletePhoto, updateHeroCaption } = useWebsiteContent();

  const [saveMessage, setSaveMessage] = useState("");
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [newStat, setNewStat] = useState({ label: "", value: "" });

  const [captionDrafts, setCaptionDrafts] = useState<string[]>(content.heroCaptions);
  useEffect(() => {
    setCaptionDrafts(content.heroCaptions);
  }, [content.heroCaptions]);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(content.hero.title);

  const [editingStatIndex, setEditingStatIndex] = useState<number | null>(null);
  const [statDraft, setStatDraft] = useState({ label: "", value: "" });

  const logoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const pendingLogoFile = useRef<File | null>(null);
  const pendingPhotoFile = useRef<{ index: number; file: File } | null>(null);

  const flash = (msg: string) => {
    setSaveMessage(msg);
    setTimeout(() => setSaveMessage(""), 3000);
  };

  const askConfirm = (pending: PendingConfirm) => setConfirm(pending);
  const runConfirm = async () => {
    if (!confirm) return;
    await confirm.action();
    setConfirm(null);
  };

  // ── Title ──────────────────────────────────────────────────────────────
  const startEditTitle = () => { setTitleDraft(content.hero.title); setIsEditingTitle(true); };
  const cancelEditTitle = () => setIsEditingTitle(false);
  const saveTitle = () => askConfirm({
    title: "Save main title?",
    message: "This updates the hero title shown to Content Manager tools.",
    action: async () => {
      await updateHero({ title: titleDraft });
      setIsEditingTitle(false);
      flash("Main title saved successfully!");
    },
  });

  // ── Logo ───────────────────────────────────────────────────────────────
  const handleLogoFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    pendingLogoFile.current = file;
    askConfirm({
      title: content.assets.logo ? "Replace logo?" : "Upload logo?",
      message: `${content.assets.logo ? "Replace the current logo with" : "Upload"} "${file.name}"?`,
      action: async () => {
        const f = pendingLogoFile.current;
        if (!f) return;
        try {
          const url = await uploadFile(f);
          await updateLogo(url);
          flash("Logo uploaded successfully!");
        } catch {
          flash("Logo upload failed — please try again.");
        } finally {
          pendingLogoFile.current = null;
        }
      },
    });
  };

  const handleDeleteLogo = () => askConfirm({
    title: "Delete logo?",
    message: "The school logo will be removed from the website.",
    danger: true,
    confirmLabel: "Delete",
    action: async () => {
      await updateLogo(null);
      flash("Logo deleted successfully!");
    },
  });

  // ── Photos ─────────────────────────────────────────────────────────────
  const handlePhotoFilePicked = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    pendingPhotoFile.current = { index, file };
    askConfirm({
      title: content.assets.photos[index] ? "Replace photo?" : "Upload photo?",
      message: `${content.assets.photos[index] ? "Replace" : "Upload"} Photo ${index + 1} with "${file.name}"?`,
      action: async () => {
        const pending = pendingPhotoFile.current;
        if (!pending) return;
        try {
          const url = await uploadFile(pending.file);
          await updatePhoto(pending.index, url);
          flash(`Photo ${pending.index + 1} uploaded successfully!`);
        } catch {
          flash(`Photo ${pending.index + 1} upload failed — please try again.`);
        } finally {
          pendingPhotoFile.current = null;
        }
      },
    });
  };

  const handleDeletePhoto = (index: number) => askConfirm({
    title: "Delete photo?",
    message: `Photo ${index + 1} will be removed from the website.`,
    danger: true,
    confirmLabel: "Delete",
    action: async () => {
      await deletePhoto(index);
      flash(`Photo ${index + 1} deleted successfully!`);
    },
  });

  const handleCaptionChange = (index: number, value: string) => {
    setCaptionDrafts(prev => prev.map((c, i) => (i === index ? value : c)));
  };

  const handleSaveCaption = (index: number) => askConfirm({
    title: "Save caption?",
    message: `Update the caption shown on Photo ${index + 1}'s slide.`,
    action: async () => {
      await updateHeroCaption(index, captionDrafts[index]);
      flash(`Photo ${index + 1} caption saved!`);
    },
  });

  // ── Stats ──────────────────────────────────────────────────────────────
  const handleAddStat = async () => {
    if (newStat.label.trim() && newStat.value.trim()) {
      await addHeroStat(newStat);
      setNewStat({ label: "", value: "" });
    }
  };

  const startEditStat = (index: number) => {
    setStatDraft(content.hero.stats[index]);
    setEditingStatIndex(index);
  };
  const cancelEditStat = () => setEditingStatIndex(null);
  const handleDeleteStat = (index: number) => askConfirm({
    title: "Delete this number?",
    message: `"${content.hero.stats[index]?.value} ${content.hero.stats[index]?.label}" will no longer be shown on the home page.`,
    action: async () => { await deleteHeroStat(index); },
  });
  const saveStat = (index: number) => askConfirm({
    title: "Save stat?",
    message: "This updates the achievement stat shown on the home page.",
    action: async () => {
      await updateHeroStat(index, statDraft);
      setEditingStatIndex(null);
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">Home Page Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit the main home page content, logo, and photos</p>
      </div>

      {/* Save Message */}
      {saveMessage && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-green-800 text-sm">
          {saveMessage}
        </div>
      )}

      {/* Logo Upload */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="font-bold text-gray-800 mb-4">School Logo</h2>
        <div className="space-y-3">
          {content.assets.logo ? (
            <div className="relative border-2 border-gray-200 rounded-lg p-4 bg-gray-50">
              <img src={content.assets.logo} alt="Logo" className="w-24 h-24 object-contain mx-auto" />
              <button
                onClick={handleDeleteLogo}
                className="absolute top-2 right-2 p-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors shadow-lg"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 bg-gray-50 text-center">
              <p className="text-gray-500 text-sm mb-3">No logo uploaded</p>
            </div>
          )}
          <input
            ref={logoInputRef}
            type="file"
            accept="image/*"
            onChange={handleLogoFilePicked}
            className="hidden"
          />
          <button
            onClick={() => logoInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold"
          >
            <Upload className="w-4 h-4" />
            {content.assets.logo ? "Replace Logo" : "Upload Logo"}
          </button>
          <p className="text-xs text-gray-500">Recommended: Square image, PNG format, 200x200px or larger</p>
        </div>
      </div>

      {/* Website Photos (5 slots) */}
      <div className="bg-white rounded-xl shadow p-6">
        <h2 className="font-bold text-gray-800 mb-4">Website Photos (5 Photos)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {content.assets.photos.map((photo, index) => (
            <div key={index} className="border-2 border-gray-200 rounded-lg overflow-hidden">
              {photo ? (
                <div className="relative">
                  <img src={photo} alt={`Photo ${index + 1}`} className="w-full h-40 object-cover" />
                  <button
                    onClick={() => handleDeletePhoto(index)}
                    className="absolute top-2 right-2 p-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors shadow-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-black/60 text-white text-xs rounded">
                    Photo {index + 1}
                  </div>
                </div>
              ) : (
                <div className="h-40 bg-gray-100 flex items-center justify-center">
                  <p className="text-gray-400 text-sm">Photo {index + 1} - Empty</p>
                </div>
              )}
              <input
                ref={el => { photoInputRefs.current[index] = el; }}
                type="file"
                accept="image/*"
                onChange={e => handlePhotoFilePicked(index, e)}
                className="hidden"
              />
              <button
                onClick={() => photoInputRefs.current[index]?.click()}
                className="w-full px-3 py-2 bg-violet-100 hover:bg-violet-200 text-violet-700 text-sm font-semibold transition-colors"
              >
                {photo ? "Replace" : "Upload"}
              </button>
              <div className="px-3 py-2 border-t border-gray-200">
                <label className="block text-xs text-gray-500 mb-1">Caption</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={captionDrafts[index] ?? ""}
                    onChange={e => handleCaptionChange(index, e.target.value)}
                    placeholder="Slide caption..."
                    className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
                  />
                  {captionDrafts[index] !== content.heroCaptions[index] && (
                    <button
                      onClick={() => handleSaveCaption(index)}
                      className="p-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors flex-shrink-0"
                      title="Save caption"
                    >
                      <Save className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500 mt-4">These 5 photos will be displayed on the website home page</p>
      </div>

      {/* Main Title */}
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">Main Title</h2>
          {!isEditingTitle && (
            <button
              onClick={startEditTitle}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm"
            >
              <Edit className="w-3.5 h-3.5" />
              Edit
            </button>
          )}
        </div>
        {isEditingTitle ? (
          <>
            <input
              type="text"
              value={titleDraft}
              onChange={e => setTitleDraft(e.target.value)}
              placeholder="Enter hero title"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 text-lg font-bold"
              autoFocus
            />
            <p className="text-xs text-gray-500 mt-2 mb-4">Example: &quot;One Group, Many Milestones&quot;</p>
            <div className="flex items-center gap-2">
              <button onClick={saveTitle} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold text-sm">
                <Save className="w-4 h-4" /> Save
              </button>
              <button onClick={cancelEditTitle} className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors font-semibold text-sm">
                Cancel
              </button>
            </div>
          </>
        ) : (
          <p className="text-lg font-bold text-gray-800">{content.hero.title}</p>
        )}
      </div>

      {/* Stats */}
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">Achievement Stats</h2>
        </div>

        {/* Existing Stats */}
        <div className="space-y-3 mb-6">
          {content.hero.stats.map((stat, index) =>
            editingStatIndex === index ? (
              <div key={index} className="p-4 bg-violet-50 rounded-lg border-2 border-violet-400 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Label</label>
                    <input
                      type="text"
                      value={statDraft.label}
                      onChange={e => setStatDraft({ ...statDraft, label: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Value</label>
                    <input
                      type="text"
                      value={statDraft.value}
                      onChange={e => setStatDraft({ ...statDraft, value: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => saveStat(index)}
                    disabled={!statDraft.label.trim() || !statDraft.value.trim()}
                    className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Save className="w-4 h-4" /> Save
                  </button>
                  <button onClick={cancelEditStat} className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors font-semibold text-sm">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div key={index} className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 bg-violet-50 rounded-lg border border-violet-200">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                <Award className="w-5 h-5 text-violet-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0 grid grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500 mb-1">Label</p>
                    <p className="font-semibold text-gray-800 break-words">{stat.label}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-gray-500 mb-1">Value</p>
                    <p className="font-semibold text-gray-800 break-words">{stat.value}</p>
                  </div>
                </div>
                </div>
                <div className="flex gap-2 flex-shrink-0 self-end sm:self-auto">
                <button
                  onClick={() => startEditStat(index)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm"
                >
                  <Edit className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  onClick={() => handleDeleteStat(index)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg transition-colors font-semibold text-sm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
                </div>
              </div>
            )
          )}
        </div>

        {/* Add New Stat */}
        <div className="border-t border-gray-200 pt-6">
          <h3 className="font-semibold text-gray-700 mb-3">Add New Stat</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Label</label>
              <input
                type="text"
                value={newStat.label}
                onChange={e => setNewStat({ ...newStat, label: e.target.value })}
                placeholder="e.g., Students Passed"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Value</label>
              <input
                type="text"
                value={newStat.value}
                onChange={e => setNewStat({ ...newStat, value: e.target.value })}
                placeholder="e.g., 2,500+"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
          <button
            onClick={handleAddStat}
            disabled={!newStat.label.trim() || !newStat.value.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" />
            Add Stat
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        message={confirm?.message ?? ""}
        danger={confirm?.danger}
        confirmLabel={confirm?.confirmLabel}
        onConfirm={runConfirm}
        onCancel={() => { pendingLogoFile.current = null; pendingPhotoFile.current = null; setConfirm(null); }}
      />
    </div>
  );
}
