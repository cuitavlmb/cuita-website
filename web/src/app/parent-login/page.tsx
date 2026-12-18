"use client";
import { useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { Users, Lock, User, ArrowLeft, Eye, EyeOff, AlertCircle } from "lucide-react";
import { LoginBrand } from "@/components/shared/LoginBrand";

export default function ParentLogin() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!username || !password) { setError("Please enter both username and password"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/parent/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) { setError(data.error || "Invalid username or password"); setLoading(false); return; }

      const childrenRes = await fetch(`/api/parent/students?phone=${encodeURIComponent(data.username)}`);
      const childrenData = await childrenRes.json();
      const children = childrenData.students || [];
      if (children.length === 0) {
        setError("No student records found for this account.");
        setLoading(false);
        return;
      }

      if (typeof window !== "undefined") {
        if (children.length === 1) {
          const c = children[0];
          localStorage.setItem("parentUser", JSON.stringify({
            name: data.name, phone: data.username,
            childId: c.id, childName: c.name, childClass: c.class, childSection: c.section,
            siblingCount: children.length,
          }));
          startTransition(() => router.push("/parent"));
        } else {
          localStorage.setItem("parentLoginPending", JSON.stringify({ name: data.name, phone: data.username }));
          startTransition(() => router.push("/parent-student-select"));
        }
      }
    } catch {
      setError("Could not reach the server. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0a1628] via-[#0f2044] to-[#0d1f3c] flex items-center justify-center p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-10 right-10 w-80 h-80 bg-teal-500/5 rounded-full blur-3xl" />
        <div className="absolute bottom-20 left-10 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <LoginBrand />

        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-teal-600 to-emerald-700 px-6 py-5 flex items-center gap-4">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-white font-black">Parent Portal Login</p>
              <p className="text-teal-100 text-xs">Access your child&apos;s information</p>
            </div>
          </div>

          <div className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Phone Number</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="text" value={username} onChange={e => { setUsername(e.target.value.replace(/[^0-9]/g, "").slice(0, 10)); setError(""); }} inputMode="numeric" maxLength={10}
                    placeholder="Enter your registered phone number"
                    className="w-full pl-10 pr-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400"
                    required autoFocus />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wide">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type={showPwd ? "text" : "password"} value={password} onChange={e => { setPassword(e.target.value); setError(""); }}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-3 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-teal-400"
                    required />
                  <button type="button" onClick={() => setShowPwd(!showPwd)} aria-label={showPwd ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {error && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 text-red-700 text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
                </div>
              )}
              <button type="submit" disabled={loading}
                className="w-full bg-gradient-to-r from-teal-600 to-emerald-600 text-white py-3 rounded-xl font-bold text-sm shadow-lg hover:shadow-xl hover:opacity-95 transition-all flex items-center justify-center gap-2 disabled:opacity-70">
                {loading
                  ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  : <><Users className="w-4 h-4" /> Sign In</>
                }
              </button>
            </form>
          </div>

          <div className="px-6 pb-5">
            <button onClick={() => startTransition(() => router.push("/"))}
              className="w-full flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 transition-colors text-sm py-2">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
