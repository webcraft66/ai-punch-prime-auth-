"use client";

import React, { useCallback, useEffect, useState } from "react";

interface U { id: number; name: string; email: string; role: "admin" | "user"; disabled: boolean; created_at: string }

export default function AdminPage() {
  const [users, setUsers] = useState<U[]>([]);
  const [meId, setMeId] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const me = await fetch("/api/auth/me");
    if (!me.ok) { window.location.href = "/admin/login"; return; }
    const mj = await me.json();
    if (mj.user.role !== "admin") { window.location.href = "/"; return; }
    setMeId(mj.user.id);
    const r = await fetch("/api/admin/users");
    const j = await r.json();
    if (r.ok) setUsers(j.users); else setErr(j.error || "Could not load users");
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(id: number, action: string, role?: string) {
    setErr(""); setMsg("");
    const r = await fetch("/api/admin/users", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, role }),
    });
    const j = await r.json();
    if (!r.ok) return setErr(j.error || "Failed");
    if (j.link) setMsg(`Reset link (valid for 1 hour, send it to the user): ${j.link}`);
    load();
  }
  async function del(id: number) {
    if (!confirm("Delete this user?")) return;
    const r = await fetch(`/api/admin/users?id=${id}`, { method: "DELETE" });
    const j = await r.json();
    if (!r.ok) return setErr(j.error || "Failed");
    load();
  }

  const btn = "px-2.5 py-1 rounded border border-slate-300 text-xs hover:bg-slate-100";
  return (
    <div className="min-h-screen bg-[#F1F3F5] p-4 sm:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Admin: Users</h1>
          <a href="/" className="text-sm font-semibold text-[#0D9488]">Back to app</a>
        </div>
        {err && <p className="mb-3 text-sm text-red-600">{err}</p>}
        {msg && <p className="mb-3 text-xs text-slate-700 break-all bg-white border rounded p-3">{msg}</p>}
        <div className="bg-white rounded-xl border overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#0B1120] text-white text-left">
              <tr><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t">
                  <td className="p-3 font-medium">{u.name}</td>
                  <td className="p-3">{u.email}</td>
                  <td className="p-3">{u.role}</td>
                  <td className="p-3">{u.disabled ? "Disabled" : "Active"}</td>
                  <td className="p-3 flex flex-wrap gap-1.5">
                    {u.id !== meId && (<>
                      <button className={btn} onClick={() => act(u.id, "role", u.role === "admin" ? "user" : "admin")}>
                        {u.role === "admin" ? "Make user" : "Make admin"}
                      </button>
                      <button className={btn} onClick={() => act(u.id, u.disabled ? "enable" : "disable")}>
                        {u.disabled ? "Enable" : "Disable"}
                      </button>
                      <button className={btn + " text-red-600"} onClick={() => del(u.id)}>Delete</button>
                    </>)}
                    <button className={btn} onClick={() => act(u.id, "reset")}>Reset link</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
