"use client";

import { useState } from "react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";
import { Save, Edit, MapPin, Phone, Mail, Clock } from "lucide-react";
import { ConfirmDialog, type PendingConfirm } from "./ConfirmDialog";

export function ContactSectionEditor() {
  const { content, updateContactSection, updateContactInfo } = useWebsiteContent();

  const [saveMessage, setSaveMessage] = useState("");
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [sectionTitle, setSectionTitle] = useState(content.contactTitle);
  const [sectionSubtitle, setSectionSubtitle] = useState(content.contactSubtitle);

  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [contactData, setContactData] = useState(content.contact);
  const [email1, setEmail1] = useState(content.contact.emails[0] || "");
  const [email2, setEmail2] = useState(content.contact.emails[1] || "");

  const [isEditingFooter, setIsEditingFooter] = useState(false);
  const [footerData, setFooterData] = useState({
    footerTagline: content.contact.footerTagline,
    copyright: content.contact.copyright,
  });

  const flash = (msg: string) => {
    setSaveMessage(msg);
    setTimeout(() => setSaveMessage(""), 3000);
  };

  const runConfirm = async () => {
    if (!confirm) return;
    await confirm.action();
    setConfirm(null);
  };

  // ── Section Header ─────────────────────────────────────────────────────
  const startEditHeader = () => {
    setSectionTitle(content.contactTitle);
    setSectionSubtitle(content.contactSubtitle);
    setIsEditingHeader(true);
  };
  const saveHeader = () => setConfirm({
    title: "Save section header?",
    message: "This updates the Contact section title and subtitle on the home page.",
    action: async () => {
      await updateContactSection(sectionTitle, sectionSubtitle);
      setIsEditingHeader(false);
      flash("Section titles saved successfully!");
    },
  });

  // ── Contact Details ────────────────────────────────────────────────────
  const startEditDetails = () => {
    setContactData(content.contact);
    setEmail1(content.contact.emails[0] || "");
    setEmail2(content.contact.emails[1] || "");
    setIsEditingDetails(true);
  };
  const saveDetails = () => setConfirm({
    title: "Save contact details?",
    message: "This updates the address, phone, email and hours shown on the home page.",
    action: async () => {
      const emails = [email1, email2].filter(e => e.trim());
      await updateContactInfo({ ...contactData, emails });
      setIsEditingDetails(false);
      flash("Contact information saved successfully!");
    },
  });

  // ── Footer Information ─────────────────────────────────────────────────
  const startEditFooter = () => {
    setFooterData({ footerTagline: content.contact.footerTagline, copyright: content.contact.copyright });
    setIsEditingFooter(true);
  };
  const saveFooter = () => setConfirm({
    title: "Save footer information?",
    message: "This updates the footer tagline and copyright text site-wide.",
    action: async () => {
      await updateContactInfo(footerData);
      setIsEditingFooter(false);
      flash("Footer information saved successfully!");
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-black text-gray-800">Contact Information Editor</h1>
        <p className="text-sm text-gray-500 mt-1">Edit contact details, address, and footer information</p>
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
            <button onClick={saveHeader} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold shadow-sm text-sm">
              <Save className="w-4 h-4" /> Save Header
            </button>
          ) : (
            <button onClick={startEditHeader} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm">
              <Edit className="w-3.5 h-3.5" /> Edit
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
                placeholder="e.g., Contact Us"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400 text-lg font-bold"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Subtitle</label>
              <textarea
                value={sectionSubtitle}
                onChange={e => setSectionSubtitle(e.target.value)}
                placeholder="e.g., We'd love to hear from you..."
                rows={2}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className="text-lg font-bold text-gray-800">{content.contactTitle}</p>
            <p className="text-sm text-gray-500">{content.contactSubtitle}</p>
          </div>
        )}
      </div>

      {/* Contact Details */}
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">Contact Details</h2>
          {isEditingDetails ? (
            <button onClick={saveDetails} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold shadow-sm text-sm">
              <Save className="w-4 h-4" /> Save Contact Info
            </button>
          ) : (
            <button onClick={startEditDetails} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm">
              <Edit className="w-3.5 h-3.5" /> Edit
            </button>
          )}
        </div>

        {isEditingDetails ? (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-orange-500" /> Address
              </label>
              <textarea
                value={contactData.address}
                onChange={e => setContactData({ ...contactData, address: e.target.value })}
                placeholder="Enter full address (use line breaks for multiple lines)"
                rows={4}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
              <p className="text-xs text-gray-500 mt-1">Tip: Press Enter to create line breaks</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <Phone className="w-4 h-4 text-green-500" /> Phone Number
              </label>
              <input
                type="text"
                value={contactData.phone}
                onChange={e => setContactData({ ...contactData, phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 15) })}
                inputMode="numeric"
                maxLength={15}
                placeholder="e.g., 9876543210"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-500" /> Email Addresses
              </label>
              <div className="space-y-3">
                <input
                  type="email"
                  value={email1}
                  onChange={e => setEmail1(e.target.value)}
                  placeholder="Primary email (e.g., cuita.vlmb@gmail.com)"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
                <input
                  type="email"
                  value={email2}
                  onChange={e => setEmail2(e.target.value)}
                  placeholder="Secondary email (e.g., admissions@cuitaschool.com)"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2 flex items-center gap-2">
                <Clock className="w-4 h-4 text-purple-500" /> School Hours
              </label>
              <textarea
                value={contactData.hours}
                onChange={e => setContactData({ ...contactData, hours: e.target.value })}
                placeholder="e.g., Monday – Saturday&#10;8:00 AM – 6:00 PM"
                rows={3}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
              <p className="text-gray-600 whitespace-pre-line">{content.contact.address}</p>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-green-500 mt-0.5 flex-shrink-0" />
              <p className="text-gray-600">{content.contact.phone}</p>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
              <div className="text-gray-600">
                {content.contact.emails.map(email => <p key={email}>{email}</p>)}
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-purple-500 mt-0.5 flex-shrink-0" />
              <p className="text-gray-600 whitespace-pre-line">{content.contact.hours}</p>
            </div>
          </div>
        )}
      </div>

      {/* Footer Information */}
      <div className="bg-white rounded-xl shadow p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-gray-800">Footer Information</h2>
          {isEditingFooter ? (
            <button onClick={saveFooter} className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-colors font-semibold shadow-sm text-sm">
              <Save className="w-4 h-4" /> Save
            </button>
          ) : (
            <button onClick={startEditFooter} className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-100 hover:bg-violet-200 text-violet-700 rounded-lg transition-colors font-semibold text-sm">
              <Edit className="w-3.5 h-3.5" /> Edit
            </button>
          )}
        </div>

        {isEditingFooter ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Footer Tagline</label>
              <textarea
                value={footerData.footerTagline}
                onChange={e => setFooterData({ ...footerData, footerTagline: e.target.value })}
                placeholder="Brief description for footer..."
                rows={3}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-2">Copyright Text</label>
              <input
                type="text"
                value={footerData.copyright}
                onChange={e => setFooterData({ ...footerData, copyright: e.target.value })}
                placeholder="e.g., © 2026 CUITA School..."
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2 text-sm text-gray-600">
            <p>{content.contact.footerTagline}</p>
            <p>{content.contact.copyright}</p>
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
