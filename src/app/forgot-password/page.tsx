"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get("error") === "expired");
  }, []);

  const handleSend = async () => {
    const clean = email.trim();
    if (!clean) return;
    setSending(true);
    setError("");
    const { error: err } = await supabase.auth.resetPasswordForEmail(clean);
    setSending(false);
    if (err) {
      setError("Couldn't send the email just now. Please wait a minute and try again.");
      return;
    }
    setSent(true);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5" style={{ background: "var(--bg)" }}>
      <div className="w-full max-w-sm">
        <h1 className="text-3xl font-bold mb-1" style={{ color: "var(--text-primary)" }}>Forgot your password?</h1>

        {sent ? (
          <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 px-4 py-4 text-sm text-green-800">
            <p className="font-semibold mb-1">Check your email</p>
            <p>If an account exists for <strong>{email.trim()}</strong>, we&apos;ve sent a link to choose a new password. It can take a minute or two. Check your spam folder too.</p>
          </div>
        ) : (
          <>
            <p className="mb-6" style={{ color: "var(--text-muted)" }}>
              Enter the email you signed up with and we&apos;ll send you a link to choose a new password.
            </p>
            {expired && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                That reset link has expired or was already used. Request a new one below.
              </div>
            )}
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleSend()}
              placeholder="you@example.com"
              className="w-full h-12 rounded-xl border border-slate-200 px-4 text-base bg-white focus:outline-none focus:ring-2 focus:ring-green-400 mb-4"
            />
            {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
            <button
              onClick={handleSend}
              disabled={!email.trim() || sending}
              className="w-full h-12 bg-slate-900 hover:bg-slate-700 text-white rounded-xl text-base font-semibold disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send reset link"}
            </button>
          </>
        )}

        <p className="text-center mt-6">
          <Link href="/login" className="text-sm underline" style={{ color: "var(--text-muted)" }}>Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
