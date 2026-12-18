"use client";

import { useState } from "react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { Save, Edit, Building2, MapPin, CalendarDays } from "lucide-react";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

export function BrandingSectionEditor() {
  const { content, updateBranding } = useWebsiteContent();

  const [saveMessage, setSaveMessage] = useState("");
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const [isEditing, setIsEditing] = useState(false);
  const [brandingData, setBrandingData] = useState(content.branding);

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
    setBrandingData(content.branding);
    setIsEditing(true);
  };

  const saveBranding = () => setConfirm({
    title: "Save branding details?",
    message: "This updates the school name, tagline, and address shown in the header and footer site-wide.",
    action: async () => {
      await updateBranding(brandingData);
      setIsEditing(false);
      flash("Branding saved successfully!");
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">Branding Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit the school name, tagline, and address shown in the site header and footer</p>
      </div>

      {/* Save Message */}
      {saveMessage && (
        <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3 text-green-800 text-sm">
          {saveMessage}
        </div>
      )}

      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">School Identity</h2>
          {isEditing ? (
            <button onClick={saveBranding} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold shadow-sm text-sm">
              <Save className="w-4 h-4" /> Save
            </button>
          ) : (
            <button onClick={startEdit} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm">
              <Edit className="w-3.5 h-3.5" /> Edit
            </button>
          )}
        </div>

        {isEditing ? (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-violet-500" /> Full School Name
              </label>
              <input
                type="text"
                value={brandingData.schoolName}
                onChange={e => setBrandingData({ ...brandingData, schoolName: e.target.value })}
                placeholder="e.g., CUITA School"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 font-bold"
              />
              <p className="text-xs text-gray-500 mt-1">Shown in the site header (displayed in capital letters) and page title</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Short School Name</label>
              <input
                type="text"
                value={brandingData.schoolShortName}
                onChange={e => setBrandingData({ ...brandingData, schoolShortName: e.target.value })}
                placeholder="e.g., CUITA School"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
              <p className="text-xs text-gray-500 mt-1">Shorter form shown in the footer</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Tagline</label>
              <input
                type="text"
                value={brandingData.tagline}
                onChange={e => setBrandingData({ ...brandingData, tagline: e.target.value })}
                placeholder="e.g., Education is Key to Progress"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-orange-500" /> Header Address
              </label>
              <input
                type="text"
                value={brandingData.headerAddress}
                onChange={e => setBrandingData({ ...brandingData, headerAddress: e.target.value })}
                placeholder="e.g., Address to be updated"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
              <p className="text-xs text-gray-500 mt-1">Short one-line address shown next to the "Estd." year in the header</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Footer Location</label>
              <input
                type="text"
                value={brandingData.footerLocation}
                onChange={e => setBrandingData({ ...brandingData, footerLocation: e.target.value })}
                placeholder="e.g., Taluk, District"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-blue-500" /> Established Year
              </label>
              <input
                type="text"
                value={brandingData.establishedYear}
                onChange={e => setBrandingData({ ...brandingData, establishedYear: e.target.value })}
                placeholder="e.g., 2024-25"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Full School Name</p>
              <p className="font-bold text-gray-800">{content.branding.schoolName}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Short School Name</p>
              <p className="text-gray-700">{content.branding.schoolShortName}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Tagline</p>
              <p className="text-gray-700">{content.branding.tagline}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Header Address</p>
              <p className="text-gray-700">{content.branding.headerAddress}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Footer Location</p>
              <p className="text-gray-700">{content.branding.footerLocation}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-0.5">Established Year</p>
              <p className="text-gray-700">{content.branding.establishedYear}</p>
            </div>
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
