"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  FileCheck2,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  QrCode,
  Truck,
  ShieldCheck,
  Clock,
  Flag,
} from "lucide-react";
import { ErpData, VoucherRecord } from "@/types/erp";
import { formatINR, returnPeriodOf } from "@/lib/gst-engine";

interface GstComplianceHubModuleProps {
  data: ErpData;
  darkMode: boolean;
  initialTab?: "gstr1" | "gstr2b" | "gstr3b" | "einvoice";
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "warning" | "error") => void;
}

export default function GstComplianceHubModule({
  data,
  darkMode,
  initialTab = "gstr2b",
  onRefresh,
  onNotify,
}: GstComplianceHubModuleProps) {
  const [activeTab, setActiveTab] = useState<
    "gstr1" | "gstr2b" | "gstr3b" | "einvoice"
  >(initialTab);
  const [recoFilter, setRecoFilter] = useState<string>("ALL");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [isSyncing2b, setIsSyncing2b] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const [qrInspectVoucher, setQrInspectVoucher] =
    useState<VoucherRecord | null>(null);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const [period, setPeriod] = useState<string>("");
  const monthOptions = useMemo(() => {
    const set = new Set<string>(data.vouchers.map((v) => v.voucherDate.slice(0, 7)));
    return Array.from(set).sort().reverse();
  }, [data.vouchers]);
  const activePeriod = period || monthOptions[0] || "";
  const periodCode = returnPeriodOf(activePeriod ? `${activePeriod}-01` : "");
  const inPeriod = (d: string) => !activePeriod || d.startsWith(activePeriod);

  const salesVouchers = useMemo(
    () => data.vouchers.filter((v) => v.voucherType === "Sales" && inPeriod(v.voucherDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.vouchers, activePeriod]
  );
  const creditNotes = useMemo(
    () => data.vouchers.filter((v) => v.voucherType === "Credit Note" && inPeriod(v.voucherDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.vouchers, activePeriod]
  );

  // Month-wise figures (outward net of credit notes, ITC net of debit notes)
  const periodSummary = useMemo(() => {
    const vs = data.vouchers.filter((v) => inPeriod(v.voucherDate));
    const tot = (type: string, f: "taxableValue" | "igstAmount" | "cgstAmount" | "sgstAmount") =>
      vs.filter((v) => v.voucherType === type).reduce((a, v) => a + v[f], 0);
    const net = (a: string, b: string, f: "taxableValue" | "igstAmount" | "cgstAmount" | "sgstAmount") =>
      Number((tot(a, f) - tot(b, f)).toFixed(2));
    const itc = {
      igst: net("Purchase", "Debit Note", "igstAmount"),
      cgst: net("Purchase", "Debit Note", "cgstAmount"),
      sgst: net("Purchase", "Debit Note", "sgstAmount"),
    };
    return {
      ...data.summary,
      revenue: { ...data.summary.revenue, totalSalesTaxable: net("Sales", "Credit Note", "taxableValue") },
      outputGst: {
        ...data.summary.outputGst,
        igst: net("Sales", "Credit Note", "igstAmount"),
        cgst: net("Sales", "Credit Note", "cgstAmount"),
        sgst: net("Sales", "Credit Note", "sgstAmount"),
      },
      inputItc: { ...data.summary.inputItc, ...itc, total: Number((itc.igst + itc.cgst + itc.sgst).toFixed(2)) },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.vouchers, data.summary, activePeriod]);

  // Table 12 HSN Summary aggregation from Sales Vouchers
  const hsnOutwardSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        hsnSac: string;
        description: string;
        uqc: string;
        totalQty: number;
        gstRate: number;
        taxableValue: number;
        igst: number;
        cgst: number;
        sgst: number;
        totalValue: number;
      }
    >();

    for (const v of salesVouchers) {
      for (const item of v.items) {
        const key = `${item.hsnSac}-${item.gstRate}`;
        const existing = map.get(key) || {
          hsnSac: item.hsnSac,
          description: item.itemName,
          uqc: item.uom,
          totalQty: 0,
          gstRate: item.gstRate,
          taxableValue: 0,
          igst: 0,
          cgst: 0,
          sgst: 0,
          totalValue: 0,
        };
        existing.totalQty = Number((existing.totalQty + item.qty).toFixed(2));
        existing.taxableValue = Number(
          (existing.taxableValue + item.taxableAmount).toFixed(2)
        );
        existing.igst = Number((existing.igst + item.igstAmount).toFixed(2));
        existing.cgst = Number((existing.cgst + item.cgstAmount).toFixed(2));
        existing.sgst = Number((existing.sgst + item.sgstAmount).toFixed(2));
        existing.totalValue = Number(
          (existing.totalValue + item.totalAmount).toFixed(2)
        );
        map.set(key, existing);
      }
    }
    return Array.from(map.values());
  }, [salesVouchers]);

  const filteredGstr2b = useMemo(() => {
    if (recoFilter === "ALL") return data.gstr2b;
    return data.gstr2b.filter((r) => r.matchStatus === recoFilter);
  }, [data.gstr2b, recoFilter]);

  const handleGstr2bAction = async (
    id: number,
    action: string,
    itcAction?: string
  ) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/gstr2b", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, itcAction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await onRefresh();
      onNotify(json.message || "Updated GSTR-2B status", "success");
    } catch (err) {
      onNotify(String(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleImport2b = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsSyncing2b(true);
    try {
      const json = JSON.parse(await file.text());
      const res = await fetch("/api/gstr2b", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import_2b_json", json }),
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      await onRefresh();
      onNotify(out.message, "success");
    } catch (err) {
      onNotify(
        err instanceof SyntaxError ? "This is not a valid JSON file" : String(err),
        "error"
      );
    } finally {
      setIsSyncing2b(false);
    }
  };

  const handleGenerateIrn = async (voucherId: number) => {
    setBusyId(voucherId);
    try {
      const res = await fetch("/api/vouchers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: voucherId, action: "generate_irn" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await onRefresh();
      onNotify(json.message, "success");
    } catch (err) {
      onNotify(String(err), "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadJson = (returnType: "GSTR1" | "GSTR3B") => {
    const payload =
      returnType === "GSTR1"
        ? {
            gstin: data.company.gstin,
            fp: periodCode,
            cdnr: creditNotes
              .filter((v) => v.partyGstin)
              .map((v) => ({
                ctin: v.partyGstin,
                nt: [{ ntty: "C", nt_num: v.voucherNo, nt_dt: v.voucherDate, val: v.totalAmount, txval: v.taxableValue, iamt: v.igstAmount, camt: v.cgstAmount, samt: v.sgstAmount }],
              })),
            cur_gt: periodSummary.revenue.totalSalesTaxable,
            b2b: salesVouchers.map((v) => ({
              ctin: v.partyGstin,
              inv: [
                {
                  inum: v.voucherNo,
                  idt: v.voucherDate,
                  val: v.totalAmount,
                  pos: v.placeOfSupplyCode,
                  rchrg: v.reverseCharge ? "Y" : "N",
                  inv_typ: "R",
                  irn: v.irnHash,
                  txval: v.taxableValue,
                  iamt: v.igstAmount,
                  camt: v.cgstAmount,
                  samt: v.sgstAmount,
                },
              ],
            })),
            hsn: { data: hsnOutwardSummary },
          }
        : {
            gstin: data.company.gstin,
            ret_period: periodCode,
            sup_details: {
              osup_det: {
                txval: periodSummary.revenue.totalSalesTaxable,
                iamt: periodSummary.outputGst.igst,
                camt: periodSummary.outputGst.cgst,
                samt: periodSummary.outputGst.sgst,
              },
            },
            itc_elg: {
              itc_avl: [
                {
                  ty: "OTH",
                  iamt: periodSummary.inputItc.igst,
                  camt: periodSummary.inputItc.cgst,
                  samt: periodSummary.inputItc.sgst,
                },
              ],
            },
            net_tax_payable: { igst: sec49.cashIgst, cgst: sec49.cashCgst, sgst: sec49.cashSgst },
          };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${returnType}_${data.company.gstin}_${periodCode}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(
      `Exported ${returnType}_${data.company.gstin}_${periodCode}.json (GSTN Offline Utility Schema)`,
      "success"
    );
  };

  // GSTR-3B Section 49 Cross-Utilization Math
  const sec49 = useMemo(() => {
    const outIgst = periodSummary.outputGst.igst;
    const outCgst = periodSummary.outputGst.cgst;
    const outSgst = periodSummary.outputGst.sgst;

    let availIgst = periodSummary.inputItc.igst;
    let availCgst = periodSummary.inputItc.cgst;
    let availSgst = periodSummary.inputItc.sgst;

    // 1. IGST ITC sets off IGST output first, then CGST, then SGST
    const igstByIgst = Math.min(outIgst, availIgst);
    availIgst -= igstByIgst;
    const remOutIgst = outIgst - igstByIgst;

    const cgstByIgst = Math.min(outCgst, availIgst);
    availIgst -= cgstByIgst;
    const remOutCgstAfterIgst = outCgst - cgstByIgst;

    const sgstByIgst = Math.min(outSgst, availIgst);
    availIgst -= sgstByIgst;
    const remOutSgstAfterIgst = outSgst - sgstByIgst;

    // 2. CGST ITC sets off remaining CGST output, then IGST output
    const cgstByCgst = Math.min(remOutCgstAfterIgst, availCgst);
    availCgst -= cgstByCgst;
    const cashCgst = Number((remOutCgstAfterIgst - cgstByCgst).toFixed(2));

    const igstByCgst = Math.min(remOutIgst, availCgst);
    availCgst -= igstByCgst;
    const remOutIgstAfterCgst = remOutIgst - igstByCgst;

    // 3. SGST ITC sets off remaining SGST output, then IGST output
    const sgstBySgst = Math.min(remOutSgstAfterIgst, availSgst);
    availSgst -= sgstBySgst;
    const cashSgst = Number((remOutSgstAfterIgst - sgstBySgst).toFixed(2));

    const igstBySgst = Math.min(remOutIgstAfterCgst, availSgst);
    availSgst -= igstBySgst;
    const cashIgst = Number((remOutIgstAfterCgst - igstBySgst).toFixed(2));

    return {
      igstByIgst,
      cgstByIgst,
      sgstByIgst,
      cgstByCgst,
      sgstBySgst,
      igstByCgst,
      igstBySgst,
      cashIgst,
      cashCgst,
      cashSgst,
      totalCashPayable: Number((cashIgst + cashCgst + cashSgst).toFixed(2)),
    };
  }, [periodSummary]);

  const cardBg = darkMode
    ? "bg-[#1E293B] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  return (
    <div className="space-y-4">
      {/* Top GST Compliance Tab Ribbon */}
      <div
        className={`rounded-md border p-3 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            {
              id: "gstr2b",
              label: "GSTR-2B vs. Purchase ITC Reconciliation",
              badge: `${data.gstr2b.length}`,
            },
            {
              id: "gstr1",
              label: "GSTR-1 Outward Supplies & HSN",
              badge: `${salesVouchers.length} B2B`,
            },
            {
              id: "gstr3b",
              label: "GSTR-3B Monthly Return & Sec 49 Offset",
              badge: "Auto-Draft",
            },
            {
              id: "einvoice",
              label: "e-Invoice (IRN) & e-Way Bill Console",
              badge: "NIC IRP",
            },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() =>
                setActiveTab(t.id as "gstr1" | "gstr2b" | "gstr3b" | "einvoice")
              }
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === t.id
                  ? "bg-[#1E3A8A] text-white shadow-xs"
                  : darkMode
                    ? "hover:bg-slate-800 text-slate-300"
                    : "hover:bg-slate-100 text-slate-700"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`font-mono-num text-[10px] px-1.5 py-0.2 rounded ${
                  activeTab === t.id
                    ? "bg-white/20 text-white"
                    : "bg-[#0D9488]/15 text-[#0D9488]"
                }`}
              >
                {t.badge}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 font-mono-num text-xs">
          <span className="text-slate-500">GSTIN:</span>
          <span className="font-bold text-[#0D9488]">{data.company.gstin}</span>
        </div>
      </div>

      {/* TAB 1: GSTR-2B VS PURCHASE REGISTER ITC RECONCILIATION */}
      {activeTab !== "gstr2b" && (
        <div className={`rounded-md border p-3 flex flex-wrap items-center gap-3 ${cardBg}`}>
          <label className="text-xs font-semibold uppercase tracking-wider">Return Period</label>
          <select
            value={activePeriod}
            onChange={(e) => setPeriod(e.target.value)}
            className="h-8 px-2 rounded border text-xs font-mono-num bg-transparent"
          >
            {monthOptions.length === 0 && <option value="">All</option>}
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-slate-500">
            Sales, credit notes, ITC aur 3B offset sirf is mahine ke vouchers se bante hain.
          </span>
        </div>
      )}

      {activeTab === "gstr2b" && (
        <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                GSTR-2B Auto-Drafted ITC Statement vs. Purchase Register Reconciliation
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Section 16(2)(aa) compliance engine: Reconcile Portal GSTR-2B against
                Books Purchase Vouchers & auto-punch missing invoices
              </p>
            </div>

            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImport2b}
            />
            <button
              onClick={() => importRef.current?.click()}
              disabled={isSyncing2b}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-white cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isSyncing2b ? "animate-spin" : ""}`}
              />
              <span>
                {isSyncing2b ? "Importing GSTR-2B..." : "Import GSTR-2B JSON"}
              </span>
            </button>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "ALL", label: "All Records", count: data.gstr2b.length },
              {
                id: "Exact Match",
                label: "Exact Match",
                count: data.gstr2b.filter((r) => r.matchStatus === "Exact Match")
                  .length,
                color: "text-[#15803D]",
              },
              {
                id: "Value Mismatch",
                label: "Value Mismatch",
                count: data.gstr2b.filter(
                  (r) => r.matchStatus === "Value Mismatch"
                ).length,
                color: "text-[#D97706]",
              },
              {
                id: "Missing in GSTR-2B",
                label: "Missing in GSTR-2B (Hold ITC)",
                count: data.gstr2b.filter(
                  (r) => r.matchStatus === "Missing in GSTR-2B"
                ).length,
                color: "text-[#DC2626]",
              },
              {
                id: "Missing in Books",
                label: "Missing in Books (Ready to AI Punch)",
                count: data.gstr2b.filter(
                  (r) => r.matchStatus === "Missing in Books"
                ).length,
                color: "text-[#0D9488]",
              },
            ].map((pill) => (
              <button
                key={pill.id}
                onClick={() => setRecoFilter(pill.id)}
                className={`px-3 py-1.5 rounded border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  recoFilter === pill.id
                    ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                    : darkMode
                      ? "bg-[#0B1120] border-[#334155] text-slate-300"
                      : "bg-[#F8F9FA] border-[#CBD5E1] text-slate-700"
                }`}
              >
                <span>{pill.label}</span>
                <span className="font-mono-num px-1.5 py-0.2 rounded bg-black/10 dark:bg-white/10 text-[11px]">
                  {pill.count}
                </span>
              </button>
            ))}
          </div>

          {/* GSTR-2B Reconciliation Table */}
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
                  <th className="py-2.5 px-3">Supplier & GSTIN</th>
                  <th className="py-2.5 px-3">Portal 2B Inv vs Books Inv</th>
                  <th className="py-2.5 px-3 text-right">2B Taxable (₹)</th>
                  <th className="py-2.5 px-3 text-right">Books Taxable (₹)</th>
                  <th className="py-2.5 px-3 text-right">2B Tax (₹)</th>
                  <th className="py-2.5 px-3 text-right">Books Tax (₹)</th>
                  <th className="py-2.5 px-3 text-right">Variance (Δ ₹)</th>
                  <th className="py-2.5 px-3">Match Status</th>
                  <th className="py-2.5 px-3">ITC Action / Resolution</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70">
                {filteredGstr2b.map((r) => (
                  <tr
                    key={r.id}
                    className={
                      darkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
                    }
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{r.supplierName}</div>
                      <div className="font-mono-num text-[11px] text-slate-400">
                        {r.supplierGstin} ({r.stateCode})
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[11px]">
                      <div>
                        <span className="text-slate-400">2B: </span>
                        <span className="font-semibold">{r.portalInvoiceNo}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Books: </span>
                        <span>{r.booksInvoiceNo || "— Not Entered"}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {formatINR(r.portalTaxableValue, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {formatINR(r.booksTaxableValue, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-medium">
                      {formatINR(r.portalTotalTax, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-medium">
                      {formatINR(r.booksTotalTax, 0)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-bold ${
                        r.taxDifference === 0
                          ? "text-[#15803D]"
                          : r.taxDifference > 0
                            ? "text-[#D97706]"
                            : "text-[#DC2626]"
                      }`}
                    >
                      {r.taxDifference === 0
                        ? "₹0"
                        : formatINR(r.taxDifference, 0)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-1 font-mono-num text-[11px] px-2 py-0.5 rounded font-semibold ${
                          r.matchStatus === "Exact Match"
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : r.matchStatus === "Value Mismatch"
                              ? "bg-[#FEF3C7] text-[#B45309]"
                              : r.matchStatus === "Missing in Books"
                                ? "bg-[#CCFBF1] text-[#0F766E]"
                                : "bg-[#FEE2E2] text-[#B91C1C]"
                        }`}
                      >
                        {r.matchStatus}
                      </span>
                      <div className="text-[10px] text-slate-400 mt-0.5 max-w-[190px] truncate">
                        {r.remarks}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.matchStatus === "Missing in Books" && (
                          <button
                            disabled={busyId === r.id}
                            onClick={() =>
                              handleGstr2bAction(r.id, "auto_punch_to_books")
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold bg-[#0D9488] hover:bg-[#0F766E] text-white cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>AI Auto-Punch to Books</span>
                          </button>
                        )}
                        {r.matchStatus === "Value Mismatch" && (
                          <button
                            disabled={busyId === r.id}
                            onClick={() =>
                              handleGstr2bAction(r.id, "resolve_mismatch")
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold bg-[#1E3A8A] hover:bg-[#1E40AF] text-white cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Accept 2B & Reconcile</span>
                          </button>
                        )}
                        {r.itcAction !== "Accepted" &&
                          r.matchStatus !== "Missing in Books" && (
                            <button
                              disabled={busyId === r.id}
                              onClick={() =>
                                handleGstr2bAction(
                                  r.id,
                                  "update_action",
                                  "Accepted"
                                )
                              }
                              className="px-2 py-1 rounded text-[11px] font-semibold bg-[#DCFCE7] text-[#15803D] hover:bg-green-200 cursor-pointer"
                            >
                              Accept
                            </button>
                          )}
                        {r.itcAction !== "Flagged" && (
                          <button
                            disabled={busyId === r.id}
                            onClick={() =>
                              handleGstr2bAction(r.id, "update_action", "Flagged")
                            }
                            title="Flag for Vendor Follow-up"
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-[#FEF3C7] text-[#B45309] hover:bg-amber-200 cursor-pointer"
                          >
                            <Flag className="w-3 h-3 inline mr-0.5" />
                            Flag
                          </button>
                        )}
                        {r.itcAction !== "Deferred" && (
                          <button
                            disabled={busyId === r.id}
                            onClick={() =>
                              handleGstr2bAction(r.id, "update_action", "Deferred")
                            }
                            title="Defer ITC to Next Tax Period"
                            className="px-2 py-1 rounded text-[11px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Clock className="w-3 h-3 inline mr-0.5" />
                            Defer
                          </button>
                        )}
                        <span className="font-mono-num text-[10px] uppercase font-bold text-slate-400 ml-1">
                          [{r.itcAction}]
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: GSTR-1 OUTWARD SUPPLIES & HSN SUMMARY */}
      {activeTab === "gstr1" && (
        <div className="space-y-4">
          <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                  Form GSTR-1 — Table 4A B2B Outward Supplies Register
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Invoice-level outward B2B supplies with recipient GSTIN, Place of Supply
                  & e-Invoice IRN linkage
                </p>
              </div>
              <button
                onClick={() => handleDownloadJson("GSTR1")}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#1E3A8A] hover:bg-[#1E40AF] text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export GSTR-1 JSON (Offline Utility)</span>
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
                    <th className="py-2.5 px-3">Recipient GSTIN</th>
                    <th className="py-2.5 px-3">Receiver Trade Name</th>
                    <th className="py-2.5 px-3">Invoice No & Date</th>
                    <th className="py-2.5 px-3">Place of Supply</th>
                    <th className="py-2.5 px-3 text-right">Taxable Value (₹)</th>
                    <th className="py-2.5 px-3 text-right">IGST (₹)</th>
                    <th className="py-2.5 px-3 text-right">CGST (₹)</th>
                    <th className="py-2.5 px-3 text-right">SGST (₹)</th>
                    <th className="py-2.5 px-3 text-right">Invoice Value (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70 font-mono-num">
                  {salesVouchers.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 px-3 font-semibold text-[#1E3A8A] dark:text-[#38BDF8]">
                        {v.partyGstin}
                      </td>
                      <td className="py-2.5 px-3 font-sans font-medium">
                        {v.partyName}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{v.voucherNo}</div>
                        <div className="text-[11px] text-slate-400">
                          {v.voucherDate}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {v.placeOfSupplyCode}-{v.placeOfSupplyState}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {formatINR(v.taxableValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#0D9488]">
                        {formatINR(v.igstAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {formatINR(v.cgstAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {formatINR(v.sgstAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {formatINR(v.totalAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 12 HSN-Wise Outward Summary */}
          <div className={`rounded-md border p-4 space-y-3 ${cardBg}`}>
            <div>
              <h3 className="font-display text-sm font-bold uppercase tracking-wider">
                Form GSTR-1 — Table 12 HSN/SAC-Wise Summary of Outward Supplies
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mandatory 8-digit HSN / 6-digit SAC aggregation for turnover above ₹5 Cr
              </p>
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
                    <th className="py-2 px-3">HSN / SAC Code</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3">UQC</th>
                    <th className="py-2 px-3 text-right">Total Qty</th>
                    <th className="py-2 px-3 text-right">GST Rate</th>
                    <th className="py-2 px-3 text-right">Taxable Value (₹)</th>
                    <th className="py-2 px-3 text-right">IGST (₹)</th>
                    <th className="py-2 px-3 text-right">CGST (₹)</th>
                    <th className="py-2 px-3 text-right">SGST (₹)</th>
                    <th className="py-2 px-3 text-right">Total Value (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70 font-mono-num">
                  {hsnOutwardSummary.map((h) => (
                    <tr key={`${h.hsnSac}-${h.gstRate}`}>
                      <td className="py-2 px-3 font-bold text-[#0D9488]">
                        {h.hsnSac}
                      </td>
                      <td className="py-2 px-3 font-sans">{h.description}</td>
                      <td className="py-2 px-3">{h.uqc}</td>
                      <td className="py-2 px-3 text-right">{h.totalQty}</td>
                      <td className="py-2 px-3 text-right">{h.gstRate}%</td>
                      <td className="py-2 px-3 text-right">
                        {formatINR(h.taxableValue)}
                      </td>
                      <td className="py-2 px-3 text-right">{formatINR(h.igst)}</td>
                      <td className="py-2 px-3 text-right">{formatINR(h.cgst)}</td>
                      <td className="py-2 px-3 text-right">{formatINR(h.sgst)}</td>
                      <td className="py-2 px-3 text-right font-bold">
                        {formatINR(h.totalValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GSTR-3B MONTHLY RETURN AUTO-DRAFT & SECTION 49 ITC OFFSET */}
      {activeTab === "gstr3b" && (
        <div className={`rounded-md border p-4 space-y-5 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                Form GSTR-3B — Consolidated Monthly Return & Section 49 ITC Cross-Utilization
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-computed from GSTR-1 Outward Supplies and Verified GSTR-2B Input Tax
                Credit
              </p>
            </div>
            <button
              onClick={() => handleDownloadJson("GSTR3B")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download GSTR-3B JSON Return</span>
            </button>
          </div>

          {/* Table 3.1 & Table 4 Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Table 3.1 */}
            <div className="border rounded-md border-[#CBD5E1] dark:border-[#334155] overflow-hidden">
              <div className="px-3 py-2 bg-[#1E3A8A] text-white text-xs font-bold uppercase tracking-wider">
                Table 3.1 — Tax on Outward and Reverse Charge Inward Supplies
              </div>
              <table className="w-full text-xs border-collapse font-mono-num">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-[11px] text-slate-500">
                    <th className="py-2 px-2.5 font-sans">Nature of Supplies</th>
                    <th className="py-2 px-2.5 text-right">Taxable</th>
                    <th className="py-2 px-2.5 text-right">IGST</th>
                    <th className="py-2 px-2.5 text-right">CGST</th>
                    <th className="py-2 px-2.5 text-right">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  <tr>
                    <td className="py-2.5 px-2.5 font-sans font-medium">
                      (a) Outward taxable supplies (other than zero rated, nil rated)
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.revenue.totalSalesTaxable, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.outputGst.igst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.outputGst.cgst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.outputGst.sgst, 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-2.5 font-sans font-medium">
                      (d) Inward supplies (liable to reverse charge)
                    </td>
                    <td className="py-2.5 px-2.5 text-right">₹0</td>
                    <td className="py-2.5 px-2.5 text-right">₹0</td>
                    <td className="py-2.5 px-2.5 text-right">₹0</td>
                    <td className="py-2.5 px-2.5 text-right">₹0</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Table 4 Eligible ITC */}
            <div className="border rounded-md border-[#CBD5E1] dark:border-[#334155] overflow-hidden">
              <div className="px-3 py-2 bg-[#0D9488] text-white text-xs font-bold uppercase tracking-wider">
                Table 4 — Eligible Input Tax Credit (ITC) Available
              </div>
              <table className="w-full text-xs border-collapse font-mono-num">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-[11px] text-slate-500">
                    <th className="py-2 px-2.5 font-sans">Details</th>
                    <th className="py-2 px-2.5 text-right">IGST (₹)</th>
                    <th className="py-2 px-2.5 text-right">CGST (₹)</th>
                    <th className="py-2 px-2.5 text-right">SGST (₹)</th>
                    <th className="py-2 px-2.5 text-right">Total ITC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  <tr>
                    <td className="py-2.5 px-2.5 font-sans font-medium">
                      (A)(5) All other ITC (Purchase Register)
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.inputItc.igst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.inputItc.cgst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      {formatINR(periodSummary.inputItc.sgst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-bold text-[#0D9488]">
                      {formatINR(periodSummary.inputItc.total, 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-2.5 font-sans font-medium">
                      (C) Net ITC Available [4(A) - 4(B)]
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-bold">
                      {formatINR(periodSummary.inputItc.igst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-bold">
                      {formatINR(periodSummary.inputItc.cgst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-bold">
                      {formatINR(periodSummary.inputItc.sgst, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-bold text-[#15803D]">
                      {formatINR(periodSummary.inputItc.total, 0)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Table 6.1 Payment of Tax & Section 49 Cross-Utilization Engine */}
          <div className="border rounded-md border-[#CBD5E1] dark:border-[#334155] overflow-hidden">
            <div className="px-3 py-2 bg-slate-800 text-white text-xs font-bold uppercase tracking-wider flex items-center justify-between">
              <span>
                Table 6.1 — Payment of Tax (Section 49 GST Act Cross-Utilization Engine)
              </span>
              <span className="font-mono-num text-[#2DD4BF]">
                Net Cash Challan PMT-06: {formatINR(sec49.totalCashPayable)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse font-mono-num">
                <thead>
                  <tr
                    className={`border-b text-left uppercase tracking-wider text-[11px] font-semibold ${
                      darkMode
                        ? "bg-[#0B1120] border-[#334155] text-slate-400"
                        : "bg-[#F1F3F5] border-[#CBD5E1] text-slate-600"
                    }`}
                  >
                    <th className="py-2.5 px-3 font-sans">Tax Head Description</th>
                    <th className="py-2.5 px-3 text-right">Gross Tax Payable</th>
                    <th className="py-2.5 px-3 text-right">Paid via IGST ITC</th>
                    <th className="py-2.5 px-3 text-right">Paid via CGST ITC</th>
                    <th className="py-2.5 px-3 text-right">Paid via SGST ITC</th>
                    <th className="py-2.5 px-3 text-right">
                      Tax Paid in Cash (PMT-06)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      Integrated Tax (IGST)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatINR(periodSummary.outputGst.igst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.igstByIgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.igstByCgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.igstBySgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold">
                      {formatINR(sec49.cashIgst)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      Central Tax (CGST)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatINR(periodSummary.outputGst.cgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.cgstByIgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.cgstByCgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400">
                      ₹0.00 (Cross-Blocked)
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold">
                      {formatINR(sec49.cashCgst)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-sans font-semibold">
                      State / UT Tax (SGST - Maharashtra)
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {formatINR(periodSummary.outputGst.sgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.sgstByIgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400">
                      ₹0.00 (Cross-Blocked)
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#0D9488]">
                      {formatINR(sec49.sgstBySgst)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold">
                      {formatINR(sec49.cashSgst)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: e-INVOICE (IRN) & e-WAY BILL CONSOLE */}
      {activeTab === "einvoice" && (
        <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                NIC e-Invoice (IRN) & e-Way Bill Statutory Console
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time 64-character SHA-256 Invoice Reference Number (IRN), signed QR
                payloads, and Part-B Vehicle e-Way Bills
              </p>
            </div>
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
                  <th className="py-2.5 px-3">Voucher No & Date</th>
                  <th className="py-2.5 px-3">Party & GSTIN</th>
                  <th className="py-2.5 px-3 text-right">Invoice Value (₹)</th>
                  <th className="py-2.5 px-3">64-Char IRN Hash & Ack No</th>
                  <th className="py-2.5 px-3">e-Way Bill & Vehicle</th>
                  <th className="py-2.5 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70">
                {data.vouchers
                  .filter(
                    (v) => v.voucherType === "Sales" || v.voucherType === "Purchase"
                  )
                  .map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 px-3 font-mono-num">
                        <div className="font-semibold">{v.voucherNo}</div>
                        <div className="text-[11px] text-slate-400">
                          {v.voucherDate} · {v.voucherType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium">{v.partyName}</div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {v.partyGstin}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                        {formatINR(v.totalAmount, 0)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-[11px]">
                        {v.irnHash ? (
                          <div>
                            <div className="text-[#15803D] font-semibold truncate max-w-[220px]">
                              {v.irnHash}
                            </div>
                            <div className="text-slate-400">
                              Ack: {v.ackNo} ({v.ackDate})
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#D97706] font-semibold">
                            Pending IRP Submission
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-[11px]">
                        {v.ewayBillNo ? (
                          <div>
                            <div className="font-semibold flex items-center gap-1">
                              <Truck className="w-3 h-3 text-[#0D9488]" />
                              <span>EWB: {v.ewayBillNo}</span>
                            </div>
                            <div className="text-slate-400">
                              {v.vehicleNo} · {v.transporterName}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Not Generated</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        {v.irnStatus === "Generated" ? (
                          <button
                            onClick={() => setQrInspectVoucher(v)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#DCFCE7] text-[#15803D] hover:bg-green-200 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>View Signed QR</span>
                          </button>
                        ) : (
                          <button
                            disabled={busyId === v.id}
                            onClick={() => handleGenerateIrn(v.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold bg-[#1E3A8A] text-white hover:bg-[#1E40AF] cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Generate IRN + EWB</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          {qrInspectVoucher && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
              onClick={() => setQrInspectVoucher(null)}
            >
              <div
                className={`w-full max-w-lg rounded-md border p-5 space-y-4 shadow-xl ${cardBg}`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b pb-3 border-slate-200 dark:border-slate-700">
                  <div>
                    <div className="text-[11px] font-mono-num uppercase text-[#15803D] font-bold">
                      NIC e-Invoice1 Portal — Digital Signature Verified
                    </div>
                    <h3 className="font-display text-base font-bold">
                      e-Invoice Certificate · {qrInspectVoucher.voucherNo}
                    </h3>
                  </div>
                  <QrCode className="w-10 h-10 text-[#1E3A8A] dark:text-sky-400" />
                </div>

                <div className="space-y-2 text-xs font-mono-num">
                  <div>
                    <span className="text-slate-400 block">
                      64-Char SHA-256 IRN:
                    </span>
                    <span className="break-all font-bold text-[#0D9488]">
                      {qrInspectVoucher.irnHash}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <div>
                      <span className="text-slate-400 block">Ack Number:</span>
                      <span className="font-semibold">{qrInspectVoucher.ackNo}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Ack Date:</span>
                      <span className="font-semibold">
                        {qrInspectVoucher.ackDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">e-Way Bill No:</span>
                      <span className="font-semibold">
                        {qrInspectVoucher.ewayBillNo}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Vehicle No:</span>
                      <span className="font-semibold">
                        {qrInspectVoucher.vehicleNo}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => setQrInspectVoucher(null)}
                    className="px-4 py-1.5 rounded bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
