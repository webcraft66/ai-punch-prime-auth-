import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["600", "700"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "AI Punch Prime — Accounting · Inventory · GST",
  description:
    "Sovereign Fiscal Terminal & AI-Automated Enterprise Accounting, Inventory & GST Compliance ERP (GSTR-1, GSTR-2B Reconciliation, GSTR-3B, e-Invoice IRN).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#F8F9FA] text-[#0F172A] antialiased selection:bg-[#1E3A8A] selection:text-white">
        {children}
      </body>
    </html>
  );
}
