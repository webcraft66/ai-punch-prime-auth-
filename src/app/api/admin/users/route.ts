import { NextRequest } from "next/server";
import { pool } from "@/db";
import { ensureAuthTables, requireAdmin, createResetToken } from "@/lib/auth";

export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET() {
  const g = await requireAdmin();
  if (!g.ok) return g.res;
  await ensureAuthTables();
  const r = await pool.query("SELECT id,name,email,role,disabled,created_at FROM users ORDER BY id");
  return Response.json({ users: r.rows });
}

export async function PATCH(req: NextRequest) {
  const g = await requireAdmin();
  if (!g.ok) return g.res;
  const { id, action, role } = await req.json().catch(() => ({}));
  const uid = Number(id);
  if (!uid) return bad("User id is required");
  if (uid === g.user.id && action !== "reset") return bad("You cannot do this to your own account");
  if (action === "role") {
    if (role !== "admin" && role !== "user") return bad("Invalid role");
    await pool.query("UPDATE users SET role=$1 WHERE id=$2", [role, uid]);
  } else if (action === "disable" || action === "enable") {
    await pool.query("UPDATE users SET disabled=$1 WHERE id=$2", [action === "disable", uid]);
  } else if (action === "reset") {
    const token = await createResetToken(uid);
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    return Response.json({ link: `${origin}/reset?token=${token}` });
  } else return bad("Invalid action");
  return Response.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const g = await requireAdmin();
  if (!g.ok) return g.res;
  const uid = Number(new URL(req.url).searchParams.get("id"));
  if (!uid) return bad("User id is required");
  if (uid === g.user.id) return bad("You cannot delete your own account");
  await pool.query("DELETE FROM users WHERE id=$1", [uid]);
  await pool.query("DELETE FROM password_resets WHERE user_id=$1", [uid]);
  return Response.json({ ok: true });
}
