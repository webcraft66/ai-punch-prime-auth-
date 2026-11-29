"use client";

import React from "react";
import {
  Sparkles,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  QrCode,
  ShieldCheck,
  Package,
  Scale,
  Plus,
} from "lucide-react";
import { ErpData, ModuleKey } from "@/types/erp";
import { formatINR } from "@/lib/gst-engine";

interface CommandCenterModuleProps {
  data: ErpData;
  darkMode: boolean;
  onNavigate: (
    module: ModuleKey,
    options?: {
      voucherType?: string;
      gstTab?: "gstr1" | "gstr2b" | "gstr3b" | "einvoice";
      sampleId?: string;
    }
  ) => void;
}

export default function CommandCenterModule({
  data,
  darkMode,
  onNavigate,
}: CommandCenterModuleProps) {
  const { summary, vouchers, gstr2b, inventory } = data;

  const exactMatchCount = gstr2b.filter((r) => r.matchStatus === "Exact Match").length;
  const mismatchOrMissingCount = gstr2b.filter(
    (r) => r.matchStatus !== "Exact Match"
  ).length;
  const pendingIrnVouchers = vouchers.filter(
    (v) =>
      (v.voucherType === "Sales" || v.voucherType === "Purchase") &&
      v.irnStatus === "Pending"
  );
  const lowStockItems = inventory.filter(
    (i) => i.itemType === "Goods" && i.closingQty <= i.reorderLevel
  );

  const cardBg = darkMode
    ? "bg-[#1E293B] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  const subSurface = darkMode
    ? "bg-[#0B1120] border-[#334155]"
    : "bg-[#F8F9FA] border-[#E2E8F0]";

  return (
    <div className="space-y-4">
      {/* Top Action Banner */}
      <div
        className={`rounded-md border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
          darkMode
            ? "bg-gradient-to-r from-[#1E293B] to-[#0F172A] border-[#334155]"
            : "bg-gradient-to-r from-[#1E3A8A]/[0.06] via-[#0D9488]/[0.06] to-white border-[#CBD5E1]"
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-md bg-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base font-bold tracking-tight">
                Sovereign Fiscal Command Center · {data.company.returnPeriod}
              </h1>
              <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-semibold">
                GSTN API Connected
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {summary.aiMetrics.aiPunchedCount} of {summary.aiMetrics.totalVouchers}{" "}
              vouchers AI-Punched ({summary.aiMetrics.avgConfidence}% OCR accuracy) ·
              Home State:{" "}
              <span className="font-mono-num font-semibold">
                {data.company.stateCode}-{data.company.stateName}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate("ai-punch")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-white transition-colors shadow-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Punch Invoice (Alt+P)</span>
          </button>
          <button
            onClick={() => onNavigate("gst-hub", { gstTab: "gstr2b" })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#1E3A8A] hover:bg-[#1E40AF] text-white transition-colors shadow-xs cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Reconcile GSTR-2B ({mismatchOrMissingCount} Actionable)</span>
          </button>
        </div>
      </div>

      {/* 4-Card Executive Fiscal KPI Strip (Max 3 data points per card) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Output GST Liability */}
        <div className={`rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Output GST Liability (GSTR-1)
            </span>
            <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-sky-300 font-medium">
              Outward B2B
            </span>
          </div>
          <div className="font-mono-num text-2xl font-bold tracking-tight my-1">
            {formatINR(summary.outputGst.total)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            Taxable Sales: {formatINR(summary.revenue.totalSalesTaxable, 0)}
          </div>
        </div>

        {/* Card 2: Eligible Input Tax Credit (ITC) */}
        <div className={`rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2. Eligible Input Tax Credit (ITC)
            </span>
            <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#CCFBF1] text-[#0F766E] font-medium">
              Sec 16(2) Verified
            </span>
          </div>
          <div className="font-mono-num text-2xl font-bold tracking-tight text-[#0D9488] my-1">
            {formatINR(summary.inputItc.total)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            2B Matched Credit: {formatINR(summary.inputItc.verified2bTotal, 0)}
          </div>
        </div>

        {/* Card 3: Net GST Payable (Cash Ledger) */}
        <div className={`rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              3. Net GST Payable (GSTR-3B)
            </span>
            <span
              className={`font-mono-num text-[11px] px-2 py-0.5 rounded font-medium ${
                summary.netTaxHead.totalNetPayable > 0
                  ? "bg-[#FEF3C7] text-[#B45309]"
                  : "bg-[#DCFCE7] text-[#15803D]"
              }`}
            >
              {summary.netTaxHead.totalNetPayable > 0
                ? "Challan PMT-06 Due"
                : "Surplus Credit"}
            </span>
          </div>
          <div
            className={`font-mono-num text-2xl font-bold tracking-tight my-1 ${
              summary.netTaxHead.totalNetPayable > 0
                ? darkMode
                  ? "text-amber-400"
                  : "text-[#1E3A8A]"
                : "text-[#15803D]"
            }`}
          >
            {formatINR(summary.netTaxHead.totalNetPayable)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            After 100% ITC Offset (Sec 49)
          </div>
        </div>

        {/* Card 4: Closing Inventory Valuation */}
        <div className={`rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              4. Closing Stock Valuation
            </span>
            <span
              className={`font-mono-num text-[11px] px-2 py-0.5 rounded font-medium ${
                summary.inventoryMetrics.lowStockCount > 0
                  ? "bg-[#FEE2E2] text-[#B91C1C]"
                  : "bg-[#DCFCE7] text-[#15803D]"
              }`}
            >
              {summary.inventoryMetrics.lowStockCount} Low Stock Alert
            </span>
          </div>
          <div className="font-mono-num text-2xl font-bold tracking-tight my-1">
            {formatINR(summary.inventoryMetrics.stockValuationTotal)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            Active HSN SKUs: {summary.inventoryMetrics.totalSkus} Items
          </div>
        </div>
      </div>

      {/* Middle Row: GST Tax Head Matrix (7 cols) + Statutory Return Readiness (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left 7 Cols: CGST / SGST / IGST Tax Head Matrix */}
        <div className={`lg:col-span-7 rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                GST Tax Head Matrix — Output Liability vs. Eligible ITC
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time statutory computation across IGST (Inter-State) and CGST + SGST
                (Intra-State 27-Maharashtra)
              </p>
            </div>
            <button
              onClick={() => onNavigate("gst-hub", { gstTab: "gstr3b" })}
              className="text-xs font-semibold text-[#0D9488] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Open GSTR-3B Worksheet</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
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
                  <th className="py-2.5 px-3">GST Tax Head</th>
                  <th className="py-2.5 px-3 text-right">Output Liability (A)</th>
                  <th className="py-2.5 px-3 text-right">Input Credit ITC (B)</th>
                  <th className="py-2.5 px-3 text-right">ITC Coverage %</th>
                  <th className="py-2.5 px-3 text-right">Net Tax Position (A - B)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70 font-mono-num">
                {[
                  {
                    head: "IGST (Inter-State 18% / 12%)",
                    tag: "Sec 5 IGST Act",
                    out: summary.outputGst.igst,
                    itc: summary.inputItc.igst,
                    net: summary.netTaxHead.igst,
                  },
                  {
                    head: "CGST (Central Tax 9% / 6%)",
                    tag: "Intra-State MH",
                    out: summary.outputGst.cgst,
                    itc: summary.inputItc.cgst,
                    net: summary.netTaxHead.cgst,
                  },
                  {
                    head: "SGST (Maharashtra State 9% / 6%)",
                    tag: "Intra-State MH",
                    out: summary.outputGst.sgst,
                    itc: summary.inputItc.sgst,
                    net: summary.netTaxHead.sgst,
                  },
                ].map((row) => {
                  const coverage =
                    row.out > 0
                      ? Math.min(100, Math.round((row.itc / row.out) * 100))
                      : 100;
                  return (
                    <tr
                      key={row.head}
                      className={
                        darkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
                      }
                    >
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-semibold">{row.head}</div>
                        <div className="text-[11px] text-slate-400">{row.tag}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium">
                        {formatINR(row.out)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-[#0D9488]">
                        {formatINR(row.itc)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div
                              className="h-full bg-[#0D9488]"
                              style={{ width: `${coverage}%` }}
                            />
                          </div>
                          <span className="text-[11px] w-9">{coverage}%</span>
                        </div>
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          row.net > 0
                            ? darkMode
                              ? "text-amber-400"
                              : "text-[#1E3A8A]"
                            : "text-[#15803D]"
                        }`}
                      >
                        {formatINR(row.net)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr
                  className={`border-t-2 font-mono-num font-bold ${
                    darkMode
                      ? "bg-[#0B1120] border-[#334155]"
                      : "bg-[#F8F9FA] border-[#CBD5E1]"
                  }`}
                >
                  <td className="py-2.5 px-3 font-sans">
                    TOTAL STATUTORY GST POSITION
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(summary.outputGst.total)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#0D9488]">
                    {formatINR(summary.inputItc.total)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {summary.outputGst.total > 0
                      ? `${Math.round(
                          (summary.inputItc.total / summary.outputGst.total) * 100
                        )}% Offset`
                      : "100%"}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#DC2626] dark:text-amber-400">
                    {formatINR(summary.netTaxHead.totalNetPayable)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Right 5 Cols: Statutory GST Compliance Hub Readiness */}
        <div className={`lg:col-span-5 rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                GST Return & e-Invoice Readiness
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any return tile to inspect or reconcile
              </p>
            </div>
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
          </div>

          <div className="space-y-2.5">
            {/* GSTR-1 Tile */}
            <div
              onClick={() => onNavigate("gst-hub", { gstTab: "gstr1" })}
              className={`p-3 rounded-md border flex items-center justify-between cursor-pointer transition-colors ${subSurface} hover:border-[#0D9488]`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#1E3A8A] dark:text-[#38BDF8]">
                    GSTR-1
                  </span>
                  <span className="text-xs font-semibold">
                    Outward Supplies (B2B + HSN)
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                  {vouchers.filter((v) => v.voucherType === "Sales").length} B2B Invoices
                  · Taxable: {formatINR(summary.revenue.totalSalesTaxable, 0)}
                </div>
              </div>
              <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-semibold">
                Ready for JSON
              </span>
            </div>

            {/* GSTR-2B Tile */}
            <div
              onClick={() => onNavigate("gst-hub", { gstTab: "gstr2b" })}
              className={`p-3 rounded-md border flex items-center justify-between cursor-pointer transition-colors ${subSurface} hover:border-[#0D9488]`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#0D9488]">
                    GSTR-2B
                  </span>
                  <span className="text-xs font-semibold">
                    Auto-Drafted ITC vs Purchase Register
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                  {exactMatchCount} Exact Match · {mismatchOrMissingCount} Discrepancies
                </div>
              </div>
              <span
                className={`font-mono-num text-[11px] px-2 py-0.5 rounded font-semibold ${
                  mismatchOrMissingCount > 0
                    ? "bg-[#FEF3C7] text-[#B45309]"
                    : "bg-[#DCFCE7] text-[#15803D]"
                }`}
              >
                {mismatchOrMissingCount > 0
                  ? `${mismatchOrMissingCount} Action Needed`
                  : "100% Matched"}
              </span>
            </div>

            {/* GSTR-3B Tile */}
            <div
              onClick={() => onNavigate("gst-hub", { gstTab: "gstr3b" })}
              className={`p-3 rounded-md border flex items-center justify-between cursor-pointer transition-colors ${subSurface} hover:border-[#0D9488]`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#1E3A8A] dark:text-[#38BDF8]">
                    GSTR-3B
                  </span>
                  <span className="text-xs font-semibold">
                    Consolidated Monthly Summary Return
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                  Net Cash Tax Payable: {formatINR(summary.netTaxHead.totalNetPayable, 0)}
                </div>
              </div>
              <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#CCFBF1] text-[#0F766E] font-semibold">
                Auto-Drafted
              </span>
            </div>

            {/* e-Invoice IRN Tile */}
            <div
              onClick={() => onNavigate("gst-hub", { gstTab: "einvoice" })}
              className={`p-3 rounded-md border flex items-center justify-between cursor-pointer transition-colors ${subSurface} hover:border-[#0D9488]`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <QrCode className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span className="text-xs font-semibold">
                    NIC e-Invoice IRN & e-Way Bill Console
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 font-mono-num">
                  {
                    vouchers.filter((v) => v.irnStatus === "Generated").length
                  }{" "}
                  IRNs Active · {pendingIrnVouchers.length} Pending Generation
                </div>
              </div>
              <span
                className={`font-mono-num text-[11px] px-2 py-0.5 rounded font-semibold ${
                  pendingIrnVouchers.length > 0
                    ? "bg-[#FEF3C7] text-[#B45309]"
                    : "bg-[#DCFCE7] text-[#15803D]"
                }`}
              >
                {pendingIrnVouchers.length > 0
                  ? `${pendingIrnVouchers.length} Pending IRN`
                  : "All Signed"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Vouchers Register (8 cols) + Inventory Reorder Watchlist (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Vouchers */}
        <div className={`lg:col-span-8 rounded-md border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                Recent Accounting & GST Vouchers (Day Book Stream)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time ledger postings with Place-of-Supply tax split & AI Punch
                verification
              </p>
            </div>
            <button
              onClick={() => onNavigate("ai-punch")}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-[#0D9488]/10 text-[#0D9488] hover:bg-[#0D9488]/20 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Voucher</span>
            </button>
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
                  <th className="py-2 px-2.5">Date / Voucher No</th>
                  <th className="py-2 px-2.5">Type</th>
                  <th className="py-2 px-2.5">Party & GSTIN</th>
                  <th className="py-2 px-2.5">Place of Supply</th>
                  <th className="py-2 px-2.5 text-right">Taxable (₹)</th>
                  <th className="py-2 px-2.5 text-right">GST Split (₹)</th>
                  <th className="py-2 px-2.5 text-right">Invoice Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70">
                {vouchers.slice(0, 6).map((v) => {
                  const totalTax = v.cgstAmount + v.sgstAmount + v.igstAmount;
                  return (
                    <tr
                      key={v.id}
                      className={
                        darkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
                      }
                    >
                      <td className="py-2 px-2.5 font-mono-num">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>{v.voucherNo}</span>
                          {v.aiPunched && (
                            <span
                              title={`AI Punched (${v.aiConfidence}% confidence)`}
                              className="px-1.5 py-0.2 rounded text-[10px] bg-[#CCFBF1] text-[#0F766E] font-semibold"
                            >
                              AI {v.aiConfidence}%
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{v.voucherDate}</div>
                      </td>
                      <td className="py-2 px-2.5">
                        <span
                          className={`font-mono-num text-[11px] px-2 py-0.5 rounded font-semibold ${
                            v.voucherType === "Sales"
                              ? "bg-blue-500/10 text-blue-700 dark:text-sky-300"
                              : v.voucherType === "Purchase"
                                ? "bg-teal-500/10 text-teal-700 dark:text-teal-300"
                                : "bg-slate-500/10 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {v.voucherType}
                        </span>
                      </td>
                      <td className="py-2 px-2.5">
                        <div className="font-medium truncate max-w-[180px]">
                          {v.partyName}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {v.partyGstin}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 font-mono-num text-[11px]">
                        <div>
                          {v.placeOfSupplyCode}-{v.placeOfSupplyState}
                        </div>
                        <div
                          className={
                            v.supplyType === "Intra-State"
                              ? "text-[#15803D]"
                              : "text-[#0D9488]"
                          }
                        >
                          {v.supplyType}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-num">
                        {formatINR(v.taxableValue, 0)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-num">
                        {totalTax > 0 ? (
                          <div>
                            <div className="font-medium">{formatINR(totalTax, 0)}</div>
                            <div className="text-[10px] text-slate-400">
                              {v.igstAmount > 0
                                ? `IGST`
                                : `C+S`}
                            </div>
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono-num font-bold">
                        {formatINR(v.totalAmount, 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 4 Cols: Low Stock Watchlist & Trial Balance Integrity */}
        <div className="lg:col-span-4 space-y-4">
          <div className={`rounded-md border p-4 ${cardBg}`}>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-[#D97706]" />
                <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                  HSN Stock Reorder Watchlist
                </h2>
              </div>
              <button
                onClick={() => onNavigate("inventory")}
                className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer"
              >
                Manage Stock
              </button>
            </div>

            {lowStockItems.length === 0 ? (
              <div className="p-4 text-xs text-[#15803D] bg-[#DCFCE7]/50 rounded flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>All HSN inventory items are above reorder thresholds.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {lowStockItems.map((item) => (
                  <div
                    key={item.id}
                    className={`p-2.5 rounded border flex items-center justify-between ${subSurface}`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-semibold truncate">{item.name}</div>
                      <div className="font-mono-num text-[11px] text-slate-400">
                        SKU: {item.sku} · HSN: {item.hsnSac} ({item.gstRate}% GST)
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-xs font-bold text-[#DC2626] flex items-center justify-end gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>
                          {item.closingQty} {item.uom}
                        </span>
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-400">
                        Min Reorder: {item.reorderLevel} {item.uom}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Double-Entry Audit Verification Box */}
          <div className={`rounded-md border p-4 ${cardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#15803D]" />
                <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                  Double-Entry Ledger Proof
                </h2>
              </div>
              <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-semibold">
                Dr === Cr Balanced
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Every AI-punched invoice automatically posts balanced Debit & Credit
              entries across Party, Stock, and GST Tax Ledgers.
            </p>
            <button
              onClick={() => onNavigate("ledger")}
              className="w-full py-2 px-3 rounded border border-[#CBD5E1] dark:border-[#334155] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Inspect Trial Balance & Chart of Accounts</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
