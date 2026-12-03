"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const supabase = createClient();
  const [ready, setReady] = useState<"checking" | "yes" | "no">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setReady(user ? "yes" : "no"));
  }, []);

  const handleSave = async () => {
    setError("");
    if (password.length < 8) { setError("Use at least 8 characters."); return; }
    if (password !== confirm) { setError("The two passwords don't match."); return; }
    setSaving(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (err) { setError(err.message || "Couldn't update your password. Please try again."); return; }
    setDone(true);
    setTimeout(() => router.push("/"), 1500);
  };

  if (ready === "checking") return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
      <div className="w-8 h-8 border-2 border-green-400 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (ready === "no") return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5 text-center" style={{ background: "var(--bg)" }}>
      <h1 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>This reset link isn&apos;t valid</h1>
      <p className="mb-6" style={{ color: "var(--text-muted)" }}>It may have expired or already been used.</p>
      <Link href="/forgot-password" className="px-6 h-12 inline-flex items-center rounded-xl bg-slate-900 text-white font-semibold">Request a new link</Link>
    </div>
  );

  if (done) return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5 text-center" style={{ background: "var(--bg)" }}>
      <h1 className="text-2xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>Password updated</h1>
      <p style={{ color: "var(--text-muted)" }}>Taking you to Derby Day…</p>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5" style={{ background: "var(--bg)" }}>
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-bold mb-1" style={{ color: "var(--text-primary)" }}>Choose a new password</h1>
        <p className="mb-6" style={{ color: "var(--text-muted)" }}>At least 8 characters.</p>
        <label className="block text-sm font-medium text-slate-700 mb-1">New password</label>
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          className="w-full h-12 rounded-xl border border-slate-200 px-4 text-base bg-white focus:outline-none focus:ring-2 focus:ring-green-400 mb-4"
        />
        <label className="block text-sm font-medium text-slate-700 mb-1">Confirm new password</label>
        <input
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSave()}
          className="w-full h-12 rounded-xl border border-slate-200 px-4 text-base bg-white focus:outline-none focus:ring-2 focus:ring-green-400 mb-4"
        />
        {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
        <button
          onClick={handleSave}
          disabled={!password || !confirm || saving}
          className="w-full h-12 bg-slate-900 hover:bg-slate-700 text-white rounded-xl text-base font-semibold disabled:opacity-50"
        >
          {saving ? "Saving..." : "Update password"}
        </button>
      </div>
    </div>
  );
}
