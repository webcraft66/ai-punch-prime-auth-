"use client";

import React, { useMemo, useState } from "react";
import type { ErpData, LedgerAccount } from "@/types/erp";
import { formatINR } from "@/lib/gst-engine";

type Tab = "daybook" | "pnl" | "bs";

const INCOME = ["Direct Income", "Indirect Income"];
const EXPENSE = ["Direct Expenses", "Indirect Expenses"];
const ASSET = ["Bank Accounts", "Cash-in-Hand", "Sundry Debtors", "Current Assets", "Fixed Assets", "Investments"];
const LIABILITY = ["Sundry Creditors", "Loans", "Current Liabilities", "Capital Account", "Reserves & Surplus"];

// Dr positive, Cr negative
const signed = (l: LedgerAccount) => (l.balanceType === "Dr" ? 1 : -1) * l.closingBalance;

function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const blob = new Blob(["\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ReportsModule({ data, darkMode }: { data: ErpData; darkMode: boolean }) {
  const [tab, setTab] = useState<Tab>("pnl");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const card = darkMode ? "bg-[#0F172A] border-[#334155]" : "bg-white border-[#CBD5E1]";
  const muted = "text-slate-500";

  const pnl = useMemo(() => {
    const inc = data.ledgers.filter((l) => INCOME.includes(l.accountGroup));
    const exp = data.ledgers.filter((l) => EXPENSE.includes(l.accountGroup));
    const income = inc.reduce((s, l) => s - signed(l), 0);
    const expense = exp.reduce((s, l) => s + signed(l), 0);
    return { inc, exp, income, expense, net: income - expense };
  }, [data.ledgers]);

  const bs = useMemo(() => {
    const assets: { name: string; amt: number }[] = [];
    const liabs: { name: string; amt: number }[] = [];
    for (const l of data.ledgers) {
      const v = signed(l);
      if (ASSET.includes(l.accountGroup)) assets.push({ name: l.name, amt: v });
      else if (LIABILITY.includes(l.accountGroup)) liabs.push({ name: l.name, amt: -v });
      else if (l.accountGroup === "Duties & Taxes") (v >= 0 ? assets : liabs).push({ name: l.name, amt: Math.abs(v) });
    }
    liabs.push({ name: "Profit & Loss A/c (net profit)", amt: pnl.net });
    const ta = assets.reduce((s, x) => s + x.amt, 0);
    const tl = liabs.reduce((s, x) => s + x.amt, 0);
    return { assets, liabs, ta, tl, diff: ta - tl };
  }, [data.ledgers, pnl.net]);

  const day = useMemo(
    () =>
      data.vouchers
        .filter((v) => (!from || v.voucherDate >= from) && (!to || v.voucherDate <= to))
        .sort((a, b) => (a.voucherDate < b.voucherDate ? 1 : -1)),
    [data.vouchers, from, to]
  );

  const Row = ({ n, a, bold }: { n: string; a: number; bold?: boolean }) => (
    <div className={`flex justify-between gap-3 py-1.5 text-sm ${bold ? "font-bold border-t mt-1 pt-2" : ""}`}>
      <span className="min-w-0 break-words">{n}</span>
      <span className="font-mono-num whitespace-nowrap">{formatINR(a)}</span>
    </div>
  );
  const tabBtn = (t: Tab, label: string) => (
    <button
      onClick={() => setTab(t)}
      className={`px-3 h-8 rounded text-xs font-semibold border cursor-pointer ${
        tab === t ? "bg-[#0D9488] text-white border-[#0D9488]" : darkMode ? "border-[#334155]" : "border-[#CBD5E1] bg-white"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {tabBtn("pnl", "Profit & Loss")}
          {tabBtn("bs", "Balance Sheet")}
          {tabBtn("daybook", "Day Book")}
        </div>
        <button
          className="px-3 h-8 rounded text-xs font-semibold border border-[#0D9488] text-[#0D9488] cursor-pointer"
          onClick={() => {
            if (tab === "daybook")
              downloadCsv("day-book.csv", [["Date", "Voucher No", "Type", "Party", "Taxable", "GST", "Total", "Narration"],
                ...day.map((v) => [v.voucherDate, v.voucherNo, v.voucherType, v.partyName, v.taxableValue, v.cgstAmount + v.sgstAmount + v.igstAmount, v.totalAmount, v.narration])]);
            else if (tab === "pnl")
              downloadCsv("profit-and-loss.csv", [["Section", "Ledger", "Amount"],
                ...pnl.inc.map((l) => ["Income", l.name, -signed(l)]), ...pnl.exp.map((l) => ["Expense", l.name, signed(l)]), ["Net", "Net profit", pnl.net]]);
            else
              downloadCsv("balance-sheet.csv", [["Side", "Ledger", "Amount"],
                ...bs.assets.map((x) => ["Assets", x.name, x.amt]), ...bs.liabs.map((x) => ["Liabilities", x.name, x.amt])]);
          }}
        >
          Export CSV
        </button>
      </div>

      {tab === "pnl" && (
        <div className={`rounded-lg border p-4 ${card}`}>
          <h2 className="font-display font-bold mb-2">Profit & Loss ({data.company.financialYear})</h2>
          <p className={`text-xs mb-3 ${muted}`}>Built from ledger balances. Closing stock is not valued here, so gross profit is based on purchases.</p>
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-bold uppercase text-emerald-600 mb-1">Income</h3>
              {pnl.inc.map((l) => <Row key={l.id} n={l.name} a={-signed(l)} />)}
              <Row n="Total income" a={pnl.income} bold />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase text-red-600 mb-1">Expenses</h3>
              {pnl.exp.map((l) => <Row key={l.id} n={l.name} a={signed(l)} />)}
              <Row n="Total expenses" a={pnl.expense} bold />
            </div>
          </div>
          <div className={`mt-4 p-3 rounded font-bold flex justify-between ${pnl.net >= 0 ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"}`}>
            <span>{pnl.net >= 0 ? "Net profit" : "Net loss"}</span>
            <span className="font-mono-num">{formatINR(Math.abs(pnl.net))}</span>
          </div>
        </div>
      )}

      {tab === "bs" && (
        <div className={`rounded-lg border p-4 ${card}`}>
          <h2 className="font-display font-bold mb-3">Balance Sheet</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-xs font-bold uppercase mb-1">Assets</h3>
              {bs.assets.map((x, i) => <Row key={i} n={x.name} a={x.amt} />)}
              <Row n="Total assets" a={bs.ta} bold />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase mb-1">Liabilities & Capital</h3>
              {bs.liabs.map((x, i) => <Row key={i} n={x.name} a={x.amt} />)}
              <Row n="Total liabilities & capital" a={bs.tl} bold />
            </div>
          </div>
          {Math.abs(bs.diff) > 0.5 && (
            <p className="mt-4 text-xs p-3 rounded bg-amber-500/10 text-amber-600">
              Assets and liabilities differ by {formatINR(Math.abs(bs.diff))}. This usually means opening balances or some ledgers are missing in the books. Check the Trial Balance.
            </p>
          )}
        </div>
      )}

      {tab === "daybook" && (
        <div className={`rounded-lg border p-4 ${card}`}>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <h2 className="font-display font-bold mr-2">Day Book</h2>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 px-2 rounded border text-xs bg-transparent" />
            <span className={muted}>to</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 px-2 rounded border text-xs bg-transparent" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b">
                  {["Date", "Voucher", "Type", "Party", "Total"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {day.map((v) => (
                  <tr key={v.id} className="border-b border-slate-200/50">
                    <td className="py-1.5 pr-3 font-mono-num whitespace-nowrap">{v.voucherDate}</td>
                    <td className="pr-3 font-mono-num">{v.voucherNo}</td>
                    <td className="pr-3">{v.voucherType}</td>
                    <td className="pr-3">{v.partyName}</td>
                    <td className="font-mono-num whitespace-nowrap">{formatINR(v.totalAmount)}</td>
                  </tr>
                ))}
                {day.length === 0 && <tr><td colSpan={5} className={`py-6 text-center ${muted}`}>No vouchers in this range</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
