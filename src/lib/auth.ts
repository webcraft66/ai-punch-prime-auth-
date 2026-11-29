import crypto from "crypto";
import { promisify } from "util";
import { headers } from "next/headers";
import { pool } from "@/db";

const scrypt = promisify(crypto.scrypt) as (p: string, s: string, k: number) => Promise<Buffer>;

export const COOKIE = "pp_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 din

export type Role = "admin" | "user";
export interface SessionUser { id: number; name: string; email: string; role: Role }
export type Guard = { ok: true; user: SessionUser } | { ok: false; res: Response };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is not set (use at least 16 characters)");
  return s;
}

let ready: Promise<void> | null = null;
export function ensureAuthTables() {
  if (!ready) {
    ready = pool
      .query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user',
          disabled BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS password_resets (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          token_hash TEXT NOT NULL,
          expires_at TIMESTAMP NOT NULL,
          used BOOLEAN NOT NULL DEFAULT false
        );
      `)
      .then(() => undefined)
      .catch((e) => { ready = null; throw e; });
  }
  return ready;
}

export async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const h = await scrypt(pw, salt, 64);
  return `${salt}:${h.toString("hex")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const h = await scrypt(pw, salt, 64);
  const a = Buffer.from(hex, "hex");
  return a.length === h.length && crypto.timingSafeEqual(a, h);
}

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (p: string) => crypto.createHmac("sha256", secret()).update(p).digest("base64url");

export function sessionCookie(uid: number) {
  const payload = b64(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

export async function getSession(): Promise<SessionUser | null> {
  const raw = (await headers()).get("cookie") || "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  if (!m) return null;
  const [payload, sig] = m.slice(COOKIE.length + 1).split(".");
  if (!payload || !sig) return null;
  const good = sign(payload);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let data: { uid: number; exp: number };
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString()); } catch { return null; }
  if (!data.uid || data.exp < Date.now() / 1000) return null;
  await ensureAuthTables();
  const r = await pool.query("SELECT id,name,email,role,disabled FROM users WHERE id=$1", [data.uid]);
  const u = r.rows[0];
  if (!u || u.disabled) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role as Role };
}

const deny = (status: number, error: string) => Response.json({ error }, { status });

export async function requireUser(): Promise<Guard> {
  try {
    const user = await getSession();
    return user ? { ok: true, user } : { ok: false, res: deny(401, "Please log in") };
  } catch (e) {
    return { ok: false, res: deny(500, e instanceof Error ? e.message : "Auth error") };
  }
}
export async function requireAdmin(): Promise<Guard> {
  const g = await requireUser();
  if (!g.ok) return g;
  return g.user.role === "admin" ? g : { ok: false, res: deny(403, "Admins only") };
}

export async function createResetToken(userId: number) {
  const token = crypto.randomBytes(32).toString("hex");
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  await pool.query("DELETE FROM password_resets WHERE user_id=$1", [userId]);
  await pool.query(
    "INSERT INTO password_resets (user_id,token_hash,expires_at) VALUES ($1,$2,NOW() + INTERVAL '1 hour')",
    [userId, hash]
  );
  return token;
}
export const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export async function sendResetMail(to: string, link: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    console.log(`[password reset] email service is not configured. Reset link for ${to}: ${link}`);
    return;
  }
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from, to,
      subject: "AI Punch Prime - password reset",
      html: `<p>Open this link to reset your password (expires in 1 hour):</p><p><a href="${link}">${link}</a></p><p>If you did not request this, you can ignore this email.</p>`,
    }),
  });
}
