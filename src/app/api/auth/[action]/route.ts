import { pool } from "@/db";
import {
  ensureAuthTables, hashPassword, verifyPassword, sessionCookie, clearCookie,
  getSession, createResetToken, hashToken, sendResetMail,
} from "@/lib/auth";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ action: string }> };

const bad = (error: string, status = 400) => Response.json({ error }, { status });
const withCookie = (body: unknown, cookie: string) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Set-Cookie": cookie } });
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function GET(_req: Request, { params }: Ctx) {
  const { action } = await params;
  if (action !== "me") return bad("Not found", 404);
  try {
    const user = await getSession();
    return user ? Response.json({ user }) : bad("Please log in", 401);
  } catch (e) {
    return bad(e instanceof Error ? e.message : "Error", 500);
  }
}

export async function POST(req: Request, { params }: Ctx) {
  const { action } = await params;
  try {
    await ensureAuthTables();
    const b = await req.json().catch(() => ({}));
    const email = String(b.email || "").trim().toLowerCase();
    const password = String(b.password || "");

    if (action === "signup") {
      const name = String(b.name || "").trim();
      if (name.length < 2) return bad("Enter your name");
      if (!validEmail(email)) return bad("Enter a valid email");
      if (password.length < 8) return bad("Password must be at least 8 characters");
      const count = Number((await pool.query("SELECT COUNT(*) FROM users")).rows[0].count);
      const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
      const role = count === 0 || (adminEmail && email === adminEmail) ? "admin" : "user";
      try {
        const r = await pool.query(
          "INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id,name,email,role",
          [name, email, await hashPassword(password), role]
        );
        return withCookie({ user: r.rows[0] }, sessionCookie(r.rows[0].id));
      } catch (e) {
        if ((e as { code?: string }).code === "23505") return bad("An account with this email already exists", 409);
        throw e;
      }
    }

    if (action === "login") {
      const r = await pool.query("SELECT * FROM users WHERE email=$1", [email]);
      const u = r.rows[0];
      if (!u || !(await verifyPassword(password, u.password_hash))) return bad("Incorrect email or password", 401);
      if (u.disabled) return bad("This account is disabled. Contact your admin", 403);
      if (b.admin === true && u.role !== "admin") return bad("This is not an admin account", 403);
      if (b.admin !== true && u.role === "admin") return bad("Admins must sign in from the Admin Login page", 403);
      return withCookie({ user: { id: u.id, name: u.name, email: u.email, role: u.role } }, sessionCookie(u.id));
    }

    if (action === "logout") return withCookie({ ok: true }, clearCookie());

    if (action === "forgot") {
      const r = await pool.query("SELECT id,email FROM users WHERE email=$1 AND disabled=false", [email]);
      if (r.rows[0]) {
        const token = await createResetToken(r.rows[0].id);
        const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
        await sendResetMail(r.rows[0].email, `${origin}/reset?token=${token}`);
      }
      // always the same reply, so nobody can check which emails exist
      return Response.json({ ok: true });
    }

    if (action === "reset") {
      if (password.length < 8) return bad("Password must be at least 8 characters");
      const r = await pool.query(
        "SELECT id,user_id FROM password_resets WHERE token_hash=$1 AND used=false AND expires_at > NOW()",
        [hashToken(String(b.token || ""))]
      );
      if (!r.rows[0]) return bad("This link is invalid or expired. Please request a new one", 400);
      await pool.query("UPDATE users SET password_hash=$1 WHERE id=$2", [await hashPassword(password), r.rows[0].user_id]);
      await pool.query("DELETE FROM password_resets WHERE user_id=$1", [r.rows[0].user_id]);
      return Response.json({ ok: true });
    }

    return bad("Not found", 404);
  } catch (e) {
    console.error(e);
    return bad(e instanceof Error ? e.message : "Server error", 500);
  }
}
