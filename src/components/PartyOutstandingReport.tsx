"use client";

import React, { useMemo, useState } from "react";
import { ErpData } from "@/types/erp";
import { formatINR } from "@/lib/gst-engine";

interface Props {
  data: ErpData;
  darkMode: boolean;
}

interface Row {
  key: string;
  name: string;
  gstin: string;
  side: "Receivable" | "Payable";
  opening: number;
  billed: number;
  settled: number;
  outstanding: number;
  oldestDays: number;
}

const norm = (s: string) => s.trim().toLowerCase();

export default function PartyOutstandingReport({ data, darkMode }: Props) {
  const [side, setSide] = useState<"ALL" | "Receivable" | "Payable">("ALL");

  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    const get = (name: string, gstin: string) => {
      const key = norm(name);
      let r = map.get(key);
      if (!r) {
        r = { key, name, gstin, side: "Receivable", opening: 0, billed: 0, settled: 0, outstanding: 0, oldestDays: 0 };
        map.set(key, r);
      }
      return r;
    };

    // opening balances from Party Master (Dr = customer owes us, Cr = we owe)
    const sideOf = new Map<string, "Receivable" | "Payable">();
    for (const p of data.parties) {
      const r = get(p.name, p.gstin);
      const isDr = p.balanceType === "Dr";
      r.opening = isDr ? p.openingBalance : -p.openingBalance;
      sideOf.set(r.key, p.partyType === "Supplier" || p.partyType === "Vendor" ? "Payable" : "Receivable");
    }

    const today = Date.now();
    const lastBill = new Map<string, number>();
    for (const v of data.vouchers) {
      const r = get(v.partyName, v.partyGstin);
      // receivable view: + sales, - credit note, - receipt.   payable view: + purchase, - debit note, - payment
      if (v.voucherType === "Sales") {
        r.billed += v.totalAmount;
        sideOf.set(r.key, "Receivable");
      } else if (v.voucherType === "Credit Note") r.settled += v.totalAmount;
      else if (v.voucherType === "Receipt") r.settled += v.totalAmount;
      else if (v.voucherType === "Purchase") {
        r.billed += v.totalAmount;
        sideOf.set(r.key, "Payable");
      } else if (v.voucherType === "Debit Note") r.settled += v.totalAmount;
      else if (v.voucherType === "Payment") r.settled += v.totalAmount;
      if (v.voucherType === "Sales" || v.voucherType === "Purchase") {
        const t = new Date(v.voucherDate).getTime();
        if (!Number.isNaN(t)) lastBill.set(r.key, Math.min(lastBill.get(r.key) ?? t, t));
      }
    }

    const out: Row[] = [];
    for (const r of map.values()) {
      r.side = sideOf.get(r.key) ?? "Receivable";
      const openingAbs = r.side === "Receivable" ? r.opening : -r.opening;
      r.outstanding = Number((openingAbs + r.billed - r.settled).toFixed(2));
      const first = lastBill.get(r.key);
      r.oldestDays = first && r.outstanding > 0 ? Math.max(0, Math.floor((today - first) / 86400000)) : 0;
      if (Math.abs(r.outstanding) >= 0.01) out.push(r);
    }
    return out.sort((a, b) => b.outstanding - a.outstanding);
  }, [data.parties, data.vouchers]);

  const shown = rows.filter((r) => side === "ALL" || r.side === side);
  const sum = (s: "Receivable" | "Payable") =>
    rows.filter((r) => r.side === s).reduce((a, r) => a + r.outstanding, 0);

  const cardBg = darkMode
    ? "bg-[#1E293B] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  return (
    <div className={`rounded-md border p-4 space-y-3 ${cardBg}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider">
          Party Outstanding (Receivable / Payable)
        </h2>
        <div className="flex gap-1.5">
          {(["ALL", "Receivable", "Payable"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSide(s)}
              className={`text-xs px-2.5 py-1 rounded border cursor-pointer ${
                side === s ? "bg-[#1E3A8A] text-white border-[#1E3A8A]" : "border-slate-300 dark:border-slate-600"
              }`}
            >
              {s === "ALL" ? "All" : s}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-6 text-sm font-mono-num">
        <span>Lena baaki: <b>{formatINR(sum("Receivable"))}</b></span>
        <span>Dena baaki: <b>{formatINR(sum("Payable"))}</b></span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[640px]">
          <thead>
            <tr className="border-y border-slate-200 dark:border-slate-700 text-left font-semibold">
              <th className="py-1.5 px-2">Party</th>
              <th className="py-1.5 px-2">Type</th>
              <th className="py-1.5 px-2 text-right">Opening</th>
              <th className="py-1.5 px-2 text-right">Billed</th>
              <th className="py-1.5 px-2 text-right">Received / Paid / Notes</th>
              <th className="py-1.5 px-2 text-right">Outstanding</th>
              <th className="py-1.5 px-2 text-right">Oldest bill</th>
            </tr>
          </thead>
          <tbody className="font-mono-num">
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 px-2 text-slate-500">
                  Koi outstanding nahi hai.
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={r.key} className="border-b border-slate-100 dark:border-slate-800">
                <td className="py-1.5 px-2 font-sans">
                  {r.name}
                  {r.gstin && <div className="text-[10px] text-slate-500">{r.gstin}</div>}
                </td>
                <td className="py-1.5 px-2 font-sans">{r.side}</td>
                <td className="py-1.5 px-2 text-right">{formatINR(r.side === "Receivable" ? r.opening : -r.opening)}</td>
                <td className="py-1.5 px-2 text-right">{formatINR(r.billed)}</td>
                <td className="py-1.5 px-2 text-right">{formatINR(r.settled)}</td>
                <td className="py-1.5 px-2 text-right font-bold">{formatINR(r.outstanding)}</td>
                <td
                  className={`py-1.5 px-2 text-right ${
                    r.oldestDays > 60 ? "text-red-600 font-bold" : r.oldestDays > 30 ? "text-amber-600" : ""
                  }`}
                >
                  {r.oldestDays ? `${r.oldestDays} din` : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-500">
        Receipt/Payment party ke naam se match hote hain, isliye voucher mein party ka naam Party Master jaisa hi likho.
        Oldest bill = sabse purane bill ki umar (poora payment hone par bhi dikhta hai, bill-wise matching abhi nahi hai).
      </p>
    </div>
  );
}
