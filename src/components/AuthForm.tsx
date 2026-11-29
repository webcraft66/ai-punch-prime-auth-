"use client";

import React, { useState } from "react";

type Mode = "login" | "signup" | "forgot" | "reset" | "admin";

const COPY: Record<Mode, { title: string; sub: string; btn: string }> = {
  login: { title: "Welcome back", sub: "Log in to your account", btn: "Log in" },
  signup: { title: "Create your free account", sub: "Get started in 2 minutes. The first account becomes the admin.", btn: "Create account" },
  forgot: { title: "Forgot your password?", sub: "Enter your email and we will send a reset link", btn: "Send reset link" },
  reset: { title: "Set a new password", sub: "At least 8 characters", btn: "Save password" },
  admin: { title: "Admin login", sub: "For administrators only", btn: "Log in as admin" },
};

export default function AuthForm({ mode }: { mode: Mode }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const c = COPY[mode];
  const isLogin = mode === "login" || mode === "admin";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(""); setInfo("");
    try {
      const token = new URLSearchParams(window.location.search).get("token") || "";
      const res = await fetch(`/api/auth/${mode === "admin" ? "login" : mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, token, admin: mode === "admin" }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error || "Something went wrong"); return; }
      if (isLogin || mode === "signup") window.location.href = "/";
      else if (mode === "forgot") setInfo("If this email is registered, a reset link has been sent. Check your inbox and spam folder.");
      else setInfo("Your password has been changed. You can log in now.");
    } catch {
      setError("Network error, please try again");
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D9488]";
  const link = "text-[#0D9488] font-semibold hover:underline";

  return (
    <div className="min-h-screen bg-[#0B1120] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#F8F9FA] rounded-2xl shadow-2xl p-6 sm:p-8">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-9 h-9 rounded-lg bg-[#0D9488] text-white grid place-items-center text-xs font-bold">AP</div>
          <span className="font-bold text-slate-900">AI Punch Prime</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{c.title}</h1>
        <p className="text-sm text-slate-500 mb-5">{c.sub}</p>

        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && (
            <input className={input} placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          )}
          {mode !== "reset" && (
            <input className={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          )}
          {mode !== "forgot" && (
            <div className="relative">
              <input
                className={input} type={show ? "text" : "password"}
                placeholder={mode === "reset" ? "New password" : "Password"}
                value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isLogin ? 1 : 8}
                autoComplete={isLogin ? "current-password" : "new-password"}
              />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-3 text-xs text-slate-500">
                {show ? "Hide" : "Show"}
              </button>
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          {info && <p className="text-sm text-emerald-700">{info}</p>}
          <button disabled={busy} className="w-full h-11 rounded-lg bg-[#0D9488] hover:bg-[#0f766e] text-white font-semibold disabled:opacity-60">
            {busy ? "Please wait..." : c.btn}
          </button>
        </form>

        <div className="mt-5 text-sm text-slate-600 space-y-1.5 text-center">
          {mode === "login" && (<>
            <p><a className={link} href="/forgot">Forgot password?</a></p>
            <p>No account yet? <a className={link} href="/signup">Sign up</a></p>
            <p><a className={link} href="/admin/login">Admin login</a></p>
          </>)}
          {mode === "admin" && (<>
            <p><a className={link} href="/forgot">Forgot password?</a></p>
            <p><a className={link} href="/login">User login</a></p>
          </>)}
          {mode === "signup" && <p>Already have an account? <a className={link} href="/login">Log in</a></p>}
          {(mode === "forgot" || mode === "reset") && <p><a className={link} href="/login">Back to login</a></p>}
        </div>
      </div>
    </div>
  );
}
