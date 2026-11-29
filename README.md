# AI Punch Prime

Next.js 16 + Postgres (Drizzle) accounting / GST / inventory app with Gemini-based invoice reading.

## Run
```bash
npm install
cp .env.example .env.local   # DATABASE_URL, GEMINI_API_KEY daalo
npm run dev
```
Free Gemini key: https://aistudio.google.com/apikey

## .env.local
| Key | Kaam |
|---|---|
| DATABASE_URL | Postgres connection |
| GEMINI_API_KEY | Invoice PDF/photo padhne ke liye (free tier chalega) |
| GEMINI_MODEL | default `gemini-2.5-flash` |
| SEED_DEMO_DATA | `false` = khali database, sirf chart of accounts |
| NEXT_PUBLIC_COMPANY_NAME / _GSTIN / _STATE_CODE / _STATE_NAME / _ADDRESS | Apni company ki details |

## Features
- AI Punch (Gemini) se Purchase/Sales bill, Receipt, Payment
- Credit Note (sales return) aur Debit Note (purchase return): ledger, stock aur GST teeno adjust
- Journal aur Contra: Dr/Cr ledger khud chuno
- GST Hub me month-wise return period (GSTR-1, credit notes CDNR, 3B offset)
- Invoice print (voucher kholke Print), Party Outstanding report (Ledger tab)

## Abhi kya simulated hai
- **IRN / e-way bill**: simulated reference hai. Asli IRN ke liye GSP/IRP API chahiye.
- **GSTR-2B**: live sync nahi, GST portal se JSON download karke "Import GSTR-2B JSON" use karo.

## Baaki kaam (SaaS ke liye)
Login/auth, multi-company (company_id har table me), DB migrations, money columns ko numeric banana, bill-wise receipt matching.

## GitHub + Vercel
1. `.gitignore` already hai (`.env.local` aur `node_modules` push nahi hote).
2. `npm run build` laptop par chala ke check karo.
3. GitHub par push, phir Vercel me repo import (Framework: Next.js, Root Directory: repo root).
4. Vercel Settings > Environment Variables: `DATABASE_URL` (Neon pooled, `?sslmode=require`), `GEMINI_API_KEY`, `SEED_DEMO_DATA`, `NEXT_PUBLIC_COMPANY_*`. Deploy ke baad badlo to Redeploy karo.
5. Login abhi nahi hai, isliye public link par sirf demo data rakho.

## Login / Admin
- Pages: `/signup`, `/login` (users), `/admin/login` (admins), `/forgot`, `/reset`, `/admin`. The whole app and every API need a login.
- **The first signup automatically becomes admin** (or the email set in `ADMIN_EMAIL`). Everyone else is a normal user.
- Admins sign in at `/admin/login`; users sign in at `/login`. Each page rejects the other role.
- In `/admin`, an admin can promote/demote users, disable/delete them, and generate a password reset link.
- Env: `AUTH_SECRET` (required). For forgot-password emails set `RESEND_API_KEY` + `EMAIL_FROM`; otherwise the reset link appears in the server logs (Vercel Logs) or via "Reset link" in the admin panel.
- All users currently share one company's data. Separate data per company still needs a `company_id` on each table.
