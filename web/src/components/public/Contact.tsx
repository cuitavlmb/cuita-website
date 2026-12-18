"use client";

import { useState } from "react";
import { MapPin, Phone, Mail, Clock } from "lucide-react";
import { useWebsiteContent } from "@/context/WebsiteContentContext";

export function Contact() {
  const { content } = useWebsiteContent();
  const { contact } = content;

  const [form, setForm] = useState({ studentName: "", parentName: "", phone: "", classApplyingFor: "" });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<"success" | "error" | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch("/api/public/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error("Submission failed");
      setForm({ studentName: "", parentName: "", phone: "", classApplyingFor: "" });
      setResult("success");
    } catch {
      setResult("error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="py-16 md:py-20 bg-gray-50">
      <div className="w-full px-4 sm:px-6 md:px-10 lg:px-14">
        <div className="text-center mb-12">
          <p className="text-teal-700 text-sm font-semibold uppercase tracking-widest mb-2">Get In Touch</p>
          <h2 className="text-3xl md:text-4xl font-black text-[#0f2044] mb-4">{content.contactTitle}</h2>
          <div className="w-20 h-1 bg-teal-500 mx-auto mb-4 rounded-full" />
          <p className="text-gray-500">{content.contactSubtitle}</p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {/* Contact Info Panel */}
          <div className="bg-[#0f2044] text-white p-8 rounded-2xl shadow-xl">
            <h3 className="text-xl font-bold mb-6 text-teal-400">Contact Information</h3>
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="bg-teal-500/20 p-3 rounded-lg flex-shrink-0">
                  <MapPin className="w-5 h-5 text-teal-400" />
                </div>
                <div>
                  <p className="font-semibold mb-1">Address</p>
                  <p className="text-blue-200 text-sm whitespace-pre-line">
                    {contact.address}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="bg-teal-500/20 p-3 rounded-lg flex-shrink-0">
                  <Phone className="w-5 h-5 text-teal-400" />
                </div>
                <div>
                  <p className="font-semibold mb-1">Phone</p>
                  <a href={`tel:${contact.phone.replace(/\s+/g, "")}`} className="text-blue-200 hover:text-teal-400 transition-colors text-sm">
                    {contact.phone}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="bg-teal-500/20 p-3 rounded-lg flex-shrink-0">
                  <Mail className="w-5 h-5 text-teal-400" />
                </div>
                <div>
                  <p className="font-semibold mb-1">Email</p>
                  {contact.emails.map((email) => (
                    <a key={email} href={`mailto:${email}`} className="text-blue-200 hover:text-teal-400 transition-colors text-sm block">
                      {email}
                    </a>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="bg-teal-500/20 p-3 rounded-lg flex-shrink-0">
                  <Clock className="w-5 h-5 text-teal-400" />
                </div>
                <div>
                  <p className="font-semibold mb-1">School Hours</p>
                  <p className="text-blue-200 text-sm whitespace-pre-line">{contact.hours}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Enquiry Form */}
          <div className="bg-white p-8 rounded-2xl shadow-xl border border-gray-100">
            <h3 className="text-xl font-bold text-[#0f2044] mb-6">Admission Enquiry</h3>
            {result === "success" && (
              <div className="mb-4 bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-green-800 text-sm">
                Thank you — we&apos;ll contact you soon.
              </div>
            )}
            {result === "error" && (
              <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-red-800 text-sm">
                Something went wrong. Please try again.
              </div>
            )}
            <form className="space-y-4" onSubmit={handleSubmit}>
              <div>
                <label className="block text-gray-700 mb-1.5 text-sm font-semibold">Student Name</label>
                <input
                  type="text"
                  required
                  value={form.studentName}
                  onChange={(e) => setForm({ ...form, studentName: e.target.value })}
                  placeholder="Enter student name"
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-gray-700 mb-1.5 text-sm font-semibold">Parent Name</label>
                <input
                  type="text"
                  required
                  value={form.parentName}
                  onChange={(e) => setForm({ ...form, parentName: e.target.value })}
                  placeholder="Enter parent name"
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-gray-700 mb-1.5 text-sm font-semibold">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 10) })}
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Enter phone number"
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-gray-700 mb-1.5 text-sm font-semibold">Class Applying For</label>
                <select
                  aria-label="Class applying for"
                  value={form.classApplyingFor}
                  onChange={(e) => setForm({ ...form, classApplyingFor: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400 text-sm text-gray-600"
                >
                  <option value="">Select Class</option>
                  <option>Pre-Nursery / LKG / UKG</option>
                  <option>Class 1–5 (Primary)</option>
                  <option>Navodaya</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#0f2044] hover:bg-teal-600 text-white py-3.5 rounded-lg transition-colors font-bold text-sm mt-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? "Submitting…" : "Submit Enquiry"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
