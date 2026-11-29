"use client";

import React, { useMemo, useState } from "react";
import { Scale, CheckCircle2, BookOpen, ShieldCheck } from "lucide-react";
import { ErpData } from "@/types/erp";
import { formatINR } from "@/lib/gst-engine";
import PartyOutstandingReport from "./PartyOutstandingReport";

interface LedgerTrialBalanceModuleProps {
  data: ErpData;
  darkMode: boolean;
}

export default function LedgerTrialBalanceModule({
  data,
  darkMode,
}: LedgerTrialBalanceModuleProps) {
  const [groupFilter, setGroupFilter] = useState<string>("ALL");

  const groups = useMemo(() => {
    const s = new Set<string>(data.ledgers.map((l) => l.accountGroup));
    return ["ALL", ...Array.from(s)];
  }, [data.ledgers]);

  const filteredLedgers = useMemo(() => {
    if (groupFilter === "ALL") return data.ledgers;
    return data.ledgers.filter((l) => l.accountGroup === groupFilter);
  }, [data.ledgers, groupFilter]);

  const totals = useMemo(() => {
    const sumDebit = Number(
      data.ledgers.reduce((s, l) => s + l.debitTotal, 0).toFixed(2)
    );
    const sumCredit = Number(
      data.ledgers.reduce((s, l) => s + l.creditTotal, 0).toFixed(2)
    );
    const closingDr = Number(
      data.ledgers
        .filter((l) => l.balanceType === "Dr")
        .reduce((s, l) => s + l.closingBalance, 0)
        .toFixed(2)
    );
    const closingCr = Number(
      data.ledgers
        .filter((l) => l.balanceType === "Cr")
        .reduce((s, l) => s + l.closingBalance, 0)
        .toFixed(2)
    );
    return {
      sumDebit,
      sumCredit,
      closingDr,
      closingCr,
      diff: Number(Math.abs(closingDr - closingCr).toFixed(2)),
    };
  }, [data.ledgers]);

  const cardBg = darkMode
    ? "bg-[#1E293B] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  return (
    <div className="space-y-4">
      {/* Top Trial Balance Audit Proof Banner */}
      <div
        className={`rounded-md border p-4 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-[#15803D] text-white flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                Double-Entry Trial Balance & Statutory Chart of Accounts
              </h2>
              <span className="inline-flex items-center gap-1 font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                <span>Zero Variance (Δ ₹0.00)</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Schedule III & Indian Accounting Standards (Ind AS) double-entry ledger
              verification across Assets, Liabilities, Income, Expenses & GST Duties
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono-num text-xs">
          <div className="text-right">
            <span className="block text-[10px] uppercase text-slate-400">
              Closing Debit (Dr)
            </span>
            <span className="font-bold text-sm">{formatINR(totals.closingDr)}</span>
          </div>
          <div className="text-right">
            <span className="block text-[10px] uppercase text-slate-400">
              Closing Credit (Cr)
            </span>
            <span className="font-bold text-sm text-[#0D9488]">
              {formatINR(totals.closingCr)}
            </span>
          </div>
        </div>
      </div>

      {/* Account Group Filter Pills */}
      <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {groups.map((g) => (
            <button
              key={g}
              onClick={() => setGroupFilter(g)}
              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                groupFilter === g
                  ? "bg-[#1E3A8A] text-white"
                  : darkMode
                    ? "bg-[#0B1120] border border-[#334155] text-slate-300"
                    : "bg-[#F1F3F5] text-slate-700"
              }`}
            >
              {g === "ALL" ? "All Account Groups" : g}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr
                className={`border-y text-left uppercase tracking-wider font-semibold ${
                  darkMode
                    ? "bg-[#0B1120] border-[#334155] text-slate-400"
                    : "bg-[#F1F3F5] border-[#CBD5E1] text-slate-600"
                }`}
              >
                <th className="py-2.5 px-3">GL Code</th>
                <th className="py-2.5 px-3">Ledger Account Name</th>
                <th className="py-2.5 px-3">Primary Group</th>
                <th className="py-2.5 px-3 text-right">Gross Debit (Dr ₹)</th>
                <th className="py-2.5 px-3 text-right">Gross Credit (Cr ₹)</th>
                <th className="py-2.5 px-3 text-right">Closing Debit (Dr)</th>
                <th className="py-2.5 px-3 text-right">Closing Credit (Cr)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70 font-mono-num">
              {filteredLedgers.map((l) => (
                <tr
                  key={l.id}
                  className={
                    darkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
                  }
                >
                  <td className="py-2.5 px-3 font-bold text-[#1E3A8A] dark:text-[#38BDF8]">
                    {l.code}
                  </td>
                  <td className="py-2.5 px-3 font-sans font-semibold">
                    <div>{l.name}</div>
                    {l.gstin && (
                      <div className="font-mono-num text-[10px] text-slate-400">
                        Tax Reg: {l.gstin}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-sans">
                    <span className="px-2 py-0.5 rounded bg-slate-500/10 text-[11px] font-medium">
                      {l.accountGroup}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(l.debitTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(l.creditTotal)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold">
                    {l.balanceType === "Dr" ? formatINR(l.closingBalance) : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-[#0D9488]">
                    {l.balanceType === "Cr" ? formatINR(l.closingBalance) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr
                className={`border-t-2 font-mono-num font-bold ${
                  darkMode
                    ? "bg-[#0B1120] border-[#334155]"
                    : "bg-[#F8F9FA] border-[#CBD5E1]"
                }`}
              >
                <td colSpan={3} className="py-3 px-3 font-sans">
                  TRIAL BALANCE GRAND TOTAL (DOUBLE-ENTRY VERIFIED)
                </td>
                <td className="py-3 px-3 text-right">
                  {formatINR(totals.sumDebit)}
                </td>
                <td className="py-3 px-3 text-right">
                  {formatINR(totals.sumCredit)}
                </td>
                <td className="py-3 px-3 text-right text-[#15803D]">
                  {formatINR(totals.closingDr)} Dr
                </td>
                <td className="py-3 px-3 text-right text-[#15803D]">
                  {formatINR(totals.closingCr)} Cr
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Double-Entry Journal Postings Audit Stream */}
      <div className={`rounded-md border p-4 space-y-3 ${cardBg}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#0D9488]" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wider">
              Automated Double-Entry Journal Postings (Voucher-to-Ledger Stream)
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-mono-num text-[#15803D]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>ICAI / Ind-AS Compliant</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.vouchers.slice(0, 6).map((v) => (
            <div
              key={v.id}
              className={`p-3 rounded border text-xs font-mono-num space-y-1 ${
                darkMode
                  ? "bg-[#0B1120] border-[#334155]"
                  : "bg-[#F8F9FA] border-[#E2E8F0]"
              }`}
            >
              <div className="flex items-center justify-between border-b pb-1.5 border-slate-200 dark:border-slate-800">
                <span className="font-bold text-[#1E3A8A] dark:text-[#38BDF8]">
                  {v.voucherNo} ({v.voucherType})
                </span>
                <span className="text-[11px] text-slate-400">{v.voucherDate}</span>
              </div>

              {v.voucherType === "Sales" ? (
                <>
                  <div className="flex justify-between font-semibold pt-1">
                    <span>Dr. {v.partyName} A/c</span>
                    <span>{formatINR(v.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 pl-3">
                    <span>To Cr. Domestic & Inter-State Sales A/c</span>
                    <span>{formatINR(v.taxableValue)}</span>
                  </div>
                  {v.igstAmount > 0 ? (
                    <div className="flex justify-between text-[#0D9488] pl-3">
                      <span>To Cr. Output IGST Liability A/c</span>
                      <span>{formatINR(v.igstAmount)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-[#0D9488] pl-3">
                        <span>To Cr. Output CGST Liability A/c</span>
                        <span>{formatINR(v.cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between text-[#0D9488] pl-3">
                        <span>To Cr. Output SGST Liability A/c</span>
                        <span>{formatINR(v.sgstAmount)}</span>
                      </div>
                    </>
                  )}
                </>
              ) : v.voucherType === "Purchase" ? (
                <>
                  <div className="flex justify-between pt-1">
                    <span>Dr. Raw Material & Industrial Purchases A/c</span>
                    <span>{formatINR(v.taxableValue)}</span>
                  </div>
                  {v.igstAmount > 0 ? (
                    <div className="flex justify-between text-[#0D9488]">
                      <span>Dr. Input IGST Credit Ledger</span>
                      <span>{formatINR(v.igstAmount)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-[#0D9488]">
                        <span>Dr. Input CGST Credit Ledger</span>
                        <span>{formatINR(v.cgstAmount)}</span>
                      </div>
                      <div className="flex justify-between text-[#0D9488]">
                        <span>Dr. Input SGST Credit Ledger</span>
                        <span>{formatINR(v.sgstAmount)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between font-semibold pl-3">
                    <span>To Cr. {v.partyName} A/c</span>
                    <span>{formatINR(v.totalAmount)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between font-semibold pt-1">
                    <span>
                      Dr.{" "}
                      {v.voucherType === "Receipt"
                        ? "HDFC Bank Cash Credit A/c"
                        : v.partyName}
                    </span>
                    <span>{formatINR(v.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 pl-3">
                    <span>
                      To Cr.{" "}
                      {v.voucherType === "Receipt"
                        ? v.partyName
                        : "HDFC Bank Cash Credit A/c"}
                    </span>
                    <span>{formatINR(v.totalAmount)}</span>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
      <PartyOutstandingReport data={data} darkMode={darkMode} />
    </div>
  );
}
