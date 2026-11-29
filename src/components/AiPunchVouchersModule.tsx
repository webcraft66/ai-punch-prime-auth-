"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Sparkles,
  Upload,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  FileText,
  QrCode,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  BookOpen,
} from "lucide-react";
import { ErpData, VoucherRecord } from "@/types/erp";
import {
  AI_PUNCH_SAMPLES,
  AIPunchSample,
  calculateVoucherTotals,
  COMPANY_PROFILE,
  financialYearOf,
  formatINR,
  GST_SLABS,
  INDIAN_STATES,
  LineItemInput,
  parseFreeformInvoiceWithAI,
  validateGSTIN,
} from "@/lib/gst-engine";

interface AiPunchVouchersModuleProps {
  data: ErpData;
  darkMode: boolean;
  initialVoucherType?: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "warning" | "error") => void;
}

export default function AiPunchVouchersModule({
  data,
  darkMode,
  initialVoucherType,
  onRefresh,
  onNotify,
}: AiPunchVouchersModuleProps) {
  const [subView, setSubView] = useState<"studio" | "daybook">("studio");
  const [selectedSample, setSelectedSample] = useState<AIPunchSample>(
    AI_PUNCH_SAMPLES[0]
  );
  const [isScanning, setIsScanning] = useState(false);
  const [rawOcrInput, setRawOcrInput] = useState("");
  const [showRawPaste, setShowRawPaste] = useState(false);

  // Voucher Form State
  const [voucherType, setVoucherType] = useState<string>(
    initialVoucherType || "Purchase"
  );
  const [voucherNo, setVoucherNo] = useState(AI_PUNCH_SAMPLES[0].voucherNo);
  const [voucherDate, setVoucherDate] = useState(AI_PUNCH_SAMPLES[0].voucherDate);
  const [partyName, setPartyName] = useState(AI_PUNCH_SAMPLES[0].partyName);
  const [partyGstin, setPartyGstin] = useState(AI_PUNCH_SAMPLES[0].partyGstin);
  const [placeOfSupplyCode, setPlaceOfSupplyCode] = useState(
    AI_PUNCH_SAMPLES[0].placeOfSupplyCode
  );
  const [reverseCharge, setReverseCharge] = useState(
    AI_PUNCH_SAMPLES[0].reverseCharge
  );
  const [narration, setNarration] = useState(AI_PUNCH_SAMPLES[0].narration);
  const [aiPunched, setAiPunched] = useState(true);
  const [aiConfidence, setAiConfidence] = useState(AI_PUNCH_SAMPLES[0].aiConfidence);
  const [generateIrnNow, setGenerateIrnNow] = useState(true);
  const [items, setItems] = useState<LineItemInput[]>(AI_PUNCH_SAMPLES[0].items);
  const [manualAmount, setManualAmount] = useState<number>(150000);
  const [drLedger, setDrLedger] = useState<string>("");
  const [crLedger, setCrLedger] = useState<string>("");
  useEffect(() => {
    if (voucherType === "Contra") {
      setDrLedger("1002"); // cash in hand
      setCrLedger("1001"); // bank
    } else if (voucherType === "Journal") {
      setDrLedger("");
      setCrLedger("");
    }
  }, [voucherType]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Daybook filter
  const [daybookFilter, setDaybookFilter] = useState<string>("ALL");
  const [selectedVoucherModal, setSelectedVoucherModal] =
    useState<VoucherRecord | null>(null);

  const nextVoucherNo = (type: string, justUsed?: string) => {
    const prefix = type.slice(0, 3).toUpperCase();
    const fy = financialYearOf(voucherDate).replace("FY ", "");
    const used = new Set(data.vouchers.map((v) => v.voucherNo));
    if (justUsed) used.add(justUsed);
    let n = data.vouchers.filter((v) => v.voucherType === type).length + 1;
    while (used.has(`APEX/${fy}/${prefix}-${n}`)) n++;
    return `APEX/${fy}/${prefix}-${n}`;
  };

  useEffect(() => {
    if (initialVoucherType) {
      setVoucherType(initialVoucherType);
      if (["Receipt", "Payment", "Contra", "Journal"].includes(initialVoucherType)) {
        setVoucherNo(nextVoucherNo(initialVoucherType));
        setAiPunched(false);
      }
    }
  }, [initialVoucherType]);

  const applySampleToForm = (sample: AIPunchSample) => {
    setIsScanning(true);
    setSelectedSample(sample);
    setTimeout(() => {
      setVoucherType(sample.voucherType);
      setVoucherNo(sample.voucherNo);
      setVoucherDate(sample.voucherDate);
      setPartyName(sample.partyName);
      setPartyGstin(sample.partyGstin);
      setPlaceOfSupplyCode(sample.placeOfSupplyCode);
      setReverseCharge(sample.reverseCharge);
      setNarration(sample.narration);
      setAiPunched(true);
      setAiConfidence(sample.aiConfidence);
      setItems(sample.items.map((i) => ({ ...i })));
      setIsScanning(false);
      onNotify(
        `AI OCR Extracted ${sample.voucherNo} (${sample.aiConfidence}% confidence)`,
        "success"
      );
    }, 320);
  };

  const runAiExtraction = async (payload: {
    text?: string;
    fileBase64?: string;
    mimeType?: string;
    fileName?: string;
  }) => {
    setIsScanning(true);
    try {
      const res = await fetch("/api/ai-punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === "NO_API_KEY" && payload.text) {
          onNotify("Gemini key not found. Used the basic text parser (less accurate)", "warning");
          applySampleToForm(parseFreeformInvoiceWithAI(payload.text, payload.fileName));
          return;
        }
        throw new Error(json.error || "AI extraction fail");
      }
      applySampleToForm(json.sample as AIPunchSample);
      if (json.warnings?.length) {
        onNotify(`Please check: ${json.warnings[0]}`, "warning");
      }
    } catch (err) {
      onNotify(String(err instanceof Error ? err.message : err), "error");
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const isBinary = /^(application\/pdf|image\/)/.test(file.type);
    if (isBinary) {
      if (file.size > 3 * 1024 * 1024) {
        onNotify("File is larger than 3 MB. Upload a smaller or compressed file", "error");
        return;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(",")[1] || "");
        r.onerror = () => reject(new Error("Could not read the file"));
        r.readAsDataURL(file);
      }).catch(() => "");
      if (!base64) {
        onNotify("Could not read the file", "error");
        return;
      }
      await runAiExtraction({ fileBase64: base64, mimeType: file.type, fileName: file.name });
    } else {
      const text = await file.text().catch(() => "");
      await runAiExtraction({ text, fileName: file.name });
    }
  };

  const handleRunCustomOcr = async () => {
    if (!rawOcrInput.trim()) {
      onNotify("Paste invoice text or GSTIN details first", "warning");
      return;
    }
    await runAiExtraction({ text: rawOcrInput, fileName: "Pasted text" });
    setShowRawPaste(false);
  };

  const printVoucher = (v: VoucherRecord) => {
    const esc = (t: unknown) =>
      String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
    const co = data.company;
    const money = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rows = v.items
      .map(
        (i, n) =>
          `<tr><td>${n + 1}</td><td>${esc(i.itemName)}</td><td>${esc(i.hsnSac)}</td><td class="r">${i.qty} ${esc(i.uom)}</td><td class="r">${money(i.rate)}</td><td class="r">${money(i.taxableAmount)}</td><td class="r">${i.gstRate}%</td><td class="r">${money(i.totalAmount)}</td></tr>`
      )
      .join("");
    const taxRows =
      v.igstAmount > 0
        ? `<tr><td>IGST</td><td class="r">${money(v.igstAmount)}</td></tr>`
        : `<tr><td>CGST</td><td class="r">${money(v.cgstAmount)}</td></tr><tr><td>SGST</td><td class="r">${money(v.sgstAmount)}</td></tr>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(v.voucherNo)}</title>
<style>body{font:13px Arial,sans-serif;color:#111;margin:28px}h1{font-size:18px;margin:0}h2{font-size:15px;margin:18px 0 6px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left}.r{text-align:right}
.tot{width:300px;margin-left:auto;margin-top:10px}.tot td{border:0;padding:3px 7px}.sm{color:#555;font-size:12px}</style></head><body>
<h1>${esc(co.name)}</h1><div class="sm">${esc(co.address)}<br>GSTIN: ${esc(co.gstin)}</div>
<h2>${esc(v.voucherType.toUpperCase())} — ${esc(v.voucherNo)}</h2>
<div class="sm">Date: ${esc(v.voucherDate)} · Place of supply: ${esc(v.placeOfSupplyCode)}-${esc(v.placeOfSupplyState)}</div>
<p><b>${esc(v.partyName)}</b><br>${v.partyGstin ? "GSTIN: " + esc(v.partyGstin) : "Unregistered"}</p>
${v.items.length ? `<table><thead><tr><th>#</th><th>Item</th><th>HSN/SAC</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Taxable</th><th class="r">GST</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>` : ""}
<table class="tot"><tr><td>Taxable value</td><td class="r">${money(v.taxableValue)}</td></tr>${taxRows}<tr><td>Round off</td><td class="r">${money(v.roundOff)}</td></tr><tr><td><b>Total</b></td><td class="r"><b>${money(v.totalAmount)}</b></td></tr></table>
${v.irnHash && v.ackNo === "SIMULATED" ? '<p class="sm">e-Invoice reference is simulated (demo), not a real IRN.</p>' : ""}
<p class="sm">Computer generated document.</p></body></html>`;
    const w = window.open("", "_blank");
    if (!w) {
      onNotify("Popup was blocked. Please allow popups", "warning");
      return;
    }
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  };

  const handleSelectExistingParty = (selectedPartyId: string) => {
    const found = data.parties.find((p) => String(p.id) === selectedPartyId);
    if (!found) return;
    setPartyName(found.name);
    setPartyGstin(found.gstin);
    setPlaceOfSupplyCode(found.stateCode);
  };

  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase();
    setPartyGstin(upper);
    if (upper.length >= 2 && INDIAN_STATES[upper.slice(0, 2)]) {
      setPlaceOfSupplyCode(upper.slice(0, 2));
    }
  };

  const gstinCheck = useMemo(() => validateGSTIN(partyGstin), [partyGstin]);

  const isNonItemVoucher = ["Receipt", "Payment", "Contra", "Journal"].includes(
    voucherType
  );

  const computedTotals = useMemo(
    () => calculateVoucherTotals(items, placeOfSupplyCode),
    [items, placeOfSupplyCode]
  );

  const handleUpdateLineItem = (
    idx: number,
    field: keyof LineItemInput,
    value: string | number
  ) => {
    setItems((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  };

  const handlePickInventorySku = (idx: number, skuId: string) => {
    const inv = data.inventory.find((i) => String(i.id) === skuId);
    if (!inv) return;
    setItems((prev) => {
      const copy = [...prev];
      copy[idx] = {
        ...copy[idx],
        inventoryItemId: inv.id,
        itemName: inv.name,
        hsnSac: inv.hsnSac,
        uom: inv.uom,
        rate: inv.unitPrice,
        gstRate: inv.gstRate,
      };
      return copy;
    });
  };

  const handleAddLine = () => {
    setItems((prev) => [
      ...prev,
      {
        itemName: "Industrial Precision Component",
        hsnSac: "84149090",
        qty: 1,
        uom: "NOS",
        rate: 12500,
        discountPercent: 0,
        gstRate: 18,
      },
    ]);
  };

  const handleRemoveLine = (idx: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCommitVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const ledgerEntry = voucherType === "Contra" || voucherType === "Journal";
    if ((!ledgerEntry && !partyName.trim()) || !voucherNo.trim()) {
      onNotify("Party Name and Voucher Number are required", "error");
      return;
    }
    if (ledgerEntry && (!drLedger || !crLedger || drLedger === crLedger)) {
      onNotify("Choose different Debit and Credit ledgers", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucherNo,
          voucherType,
          voucherDate,
          partyName,
          partyGstin,
          placeOfSupplyCode,
          reverseCharge,
          narration,
          aiPunched,
          aiConfidence,
          generateIrnNow,
          items,
          manualAmount,
          drLedger,
          crLedger,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to commit voucher");
      }
      await onRefresh();
      onNotify(
        `Committed ${voucherType} Voucher #${voucherNo} (${formatINR(
          isNonItemVoucher ? manualAmount : computedTotals.totalAmount
        )})`,
        "success"
      );
      // Increment voucher number for rapid next entry
      setVoucherNo(nextVoucherNo(voucherType, voucherNo));
    } catch (err) {
      onNotify(String(err), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateIrnForVoucher = async (id: number) => {
    try {
      const res = await fetch("/api/vouchers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action: "generate_irn" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await onRefresh();
      onNotify(json.message || "Generated IRN & e-Way Bill", "success");
    } catch (err) {
      onNotify(String(err), "error");
    }
  };

  const filteredVouchers = useMemo(() => {
    if (daybookFilter === "ALL") return data.vouchers;
    if (daybookFilter === "AI") return data.vouchers.filter((v) => v.aiPunched);
    return data.vouchers.filter((v) => v.voucherType === daybookFilter);
  }, [data.vouchers, daybookFilter]);

  const cardBg = darkMode
    ? "bg-[#1E293B] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  const inputBg = darkMode
    ? "bg-[#0B1120] border-[#334155] text-[#F8FAFC] focus:border-[#38BDF8]"
    : "bg-white border-[#CBD5E1] text-[#0F172A] focus:border-[#1E3A8A]";

  return (
    <div className="space-y-4">
      {/* Sub-navigation bar */}
      <div
        className={`rounded-md border p-3 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}
      >
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubView("studio")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              subView === "studio"
                ? "bg-[#0D9488] text-white shadow-xs"
                : "hover:bg-slate-200/60 dark:hover:bg-slate-800"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Punch & High-Velocity Voucher Entry (Alt+P)</span>
          </button>
          <button
            onClick={() => setSubView("daybook")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              subView === "daybook"
                ? "bg-[#1E3A8A] text-white shadow-xs"
                : "hover:bg-slate-200/60 dark:hover:bg-slate-800"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Day Book & Voucher Register ({data.vouchers.length})</span>
          </button>
        </div>

        {/* Voucher Type Shortcut Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { type: "Purchase", key: "F9" },
            { type: "Sales", key: "F8" },
            { type: "Receipt", key: "F6" },
            { type: "Payment", key: "F5" },
            { type: "Contra", key: "F4" },
            { type: "Journal", key: "F7" },
            { type: "Credit Note", key: "Ctrl+F8" },
            { type: "Debit Note", key: "Ctrl+F9" },
          ].map((btn) => (
            <button
              key={btn.type}
              onClick={() => {
                setSubView("studio");
                setVoucherType(btn.type);
              }}
              className={`font-mono-num text-xs px-2.5 py-1.5 rounded border transition-colors cursor-pointer ${
                voucherType === btn.type && subView === "studio"
                  ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                  : darkMode
                    ? "bg-[#0B1120] border-[#334155] text-slate-300 hover:border-sky-400"
                    : "bg-[#F8F9FA] border-[#CBD5E1] text-slate-700 hover:border-[#1E3A8A]"
              }`}
            >
              <span className="font-bold text-[#0D9488] mr-1">{btn.key}:</span>
              <span>{btn.type}</span>
            </button>
          ))}
        </div>
      </div>

      {subView === "studio" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE (5 Cols ~ 42%): AI Invoice Extraction & OCR Confidence Studio */}
          <div className={`lg:col-span-5 rounded-md border p-4 space-y-4 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded bg-[#0D9488]/15 text-[#0D9488]">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                    AI Punch OCR Extraction Engine
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Auto-extracts Supplier GSTIN, HSN codes, Place of Supply & Tax Split
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-xs px-2 py-0.5 rounded bg-[#CCFBF1] text-[#0F766E] font-bold">
                {aiConfidence}% Confidence
              </span>
            </div>

            {/* Sample Invoice Selector */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                1. Load Pre-Scanned Corporate GST Tax Invoice Sample:
              </label>
              <div className="space-y-1.5">
                {AI_PUNCH_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => applySampleToForm(sample)}
                    className={`w-full text-left p-2.5 rounded border transition-all flex items-center justify-between cursor-pointer ${
                      selectedSample.id === sample.id
                        ? darkMode
                          ? "bg-[#0D9488]/20 border-[#2DD4BF] text-white"
                          : "bg-[#CCFBF1]/50 border-[#0D9488] text-[#0F172A]"
                        : darkMode
                          ? "bg-[#0B1120] border-[#334155] hover:border-slate-500"
                          : "bg-[#F8F9FA] border-[#E2E8F0] hover:border-slate-400"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-semibold truncate">
                        {sample.label}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                        GSTIN: {sample.partyGstin} · #{sample.voucherNo}
                      </div>
                    </div>
                    <span className="font-mono-num text-[10px] px-2 py-0.5 rounded bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-sky-500/20 dark:text-sky-300 font-semibold shrink-0">
                      {sample.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* File Dropzone & Custom OCR Stream Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded border border-dashed border-[#0D9488] bg-[#0D9488]/5 hover:bg-[#0D9488]/10 text-xs font-semibold text-[#0D9488] cursor-pointer transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Invoice File</span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowRawPaste(!showRawPaste)}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-sky-400" />
                <span>{showRawPaste ? "Hide OCR Text" : "Paste Invoice Text"}</span>
              </button>
            </div>

            {showRawPaste && (
              <div className="space-y-2 p-3 rounded border border-[#0D9488]/40 bg-[#0D9488]/5">
                <textarea
                  rows={3}
                  value={rawOcrInput}
                  onChange={(e) => setRawOcrInput(e.target.value)}
                  placeholder="Paste raw vendor invoice text e.g.: INV# SIEM/2026/9021 GSTIN 27AAACS0764L1Z6 HSN 85371000 Amount Rs 84500..."
                  className={`w-full rounded border p-2 text-xs font-mono-num ${inputBg}`}
                />
                <button
                  type="button"
                  onClick={handleRunCustomOcr}
                  className="w-full py-1.5 rounded bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E] cursor-pointer"
                >
                  Parse Raw Text with AI Punch Engine
                </button>
              </div>
            )}

            {/* Simulated Tax Invoice Preview & Per-Field Confidence */}
            <div
              className={`rounded-md border p-3.5 space-y-3 relative overflow-hidden ${
                darkMode
                  ? "bg-[#0B1120] border-[#334155]"
                  : "bg-[#F8F9FA] border-[#CBD5E1]"
              }`}
            >
              {isScanning && (
                <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-xs flex flex-col items-center justify-center text-white z-10">
                  <RefreshCw className="w-6 h-6 animate-spin text-[#2DD4BF] mb-2" />
                  <span className="text-xs font-mono-num">
                    AI OCR Extracting GSTIN, HSN & Tax Split...
                  </span>
                </div>
              )}

              <div className="flex items-start justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-[10px] font-mono-num uppercase tracking-wider text-[#0D9488] font-bold">
                    {selectedSample.rawDocumentPreview.headerTitle}
                  </div>
                  <div className="text-xs font-bold mt-0.5">{partyName}</div>
                  <div className="text-[11px] text-slate-500">
                    {selectedSample.rawDocumentPreview.supplierAddress}
                  </div>
                </div>
                <div className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-center shrink-0">
                  <QrCode className="w-8 h-8 text-[#1E3A8A] dark:text-sky-400 mx-auto" />
                  <span className="block text-[9px] font-mono-num text-[#15803D] font-bold mt-0.5">
                    IRP SIGNED
                  </span>
                </div>
              </div>

              {/* IRN Hash Preview */}
              <div className="text-[11px] font-mono-num break-all bg-slate-200/60 dark:bg-slate-800/70 p-2 rounded">
                <span className="font-semibold text-slate-500">IRN: </span>
                <span>{selectedSample.rawDocumentPreview.irnPreview}</span>
              </div>

              {/* Field-level AI Confidence Bars */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Per-Field AI Extraction Confidence
                </div>
                {[
                  {
                    label: `Party GSTIN (${partyGstin})`,
                    score: selectedSample.fieldConfidence.gstin,
                  },
                  {
                    label: `Voucher No (${voucherNo})`,
                    score: selectedSample.fieldConfidence.invoiceNo,
                  },
                  {
                    label: `HSN/SAC Classification & GST Slab`,
                    score: selectedSample.fieldConfidence.hsnMapping,
                  },
                  {
                    label: `Place-of-Supply Tax Split Math`,
                    score: selectedSample.fieldConfidence.taxMath,
                  },
                ].map((f) => (
                  <div key={f.label} className="space-y-0.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="truncate">{f.label}</span>
                      <span className="font-mono-num font-semibold text-[#15803D]">
                        {f.score}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#0D9488]"
                        style={{ width: `${f.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Detected Compliance Notes */}
              <div className="space-y-1 pt-1">
                {selectedSample.rawDocumentPreview.detectedNotes.map((note, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
                    <span>{note}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT PANE (7 Cols ~ 58%): High-Velocity Tally-Prime Voucher Entry Form */}
          <form
            onSubmit={handleCommitVoucher}
            className={`lg:col-span-7 rounded-md border p-4 space-y-4 ${cardBg}`}
          >
            {/* Voucher Header Ribbon */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded text-xs font-mono-num font-bold bg-[#1E3A8A] text-white">
                  {voucherType.toUpperCase()} VOUCHER
                </span>
                <span
                  className={`font-mono-num text-xs px-2.5 py-1 rounded font-semibold ${
                    computedTotals.supplyType === "Intra-State"
                      ? "bg-[#DCFCE7] text-[#15803D]"
                      : "bg-[#CCFBF1] text-[#0F766E]"
                  }`}
                >
                  {computedTotals.supplyType} (
                  {computedTotals.supplyType === "Intra-State"
                    ? "CGST + SGST Split"
                    : "100% IGST"}
                  )
                </span>
              </div>

              <div className="font-mono-num text-xs text-slate-500">
                Home State:{" "}
                <strong className="text-slate-800 dark:text-slate-200">
                  27-Maharashtra
                </strong>
              </div>
            </div>

            {/* Row 1: Voucher No, Date, Quick Select Party */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Voucher / Invoice No *
                </label>
                <input
                  type="text"
                  required
                  value={voucherNo}
                  onChange={(e) => setVoucherNo(e.target.value)}
                  className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num ${inputBg}`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Invoice / Voucher Date *
                </label>
                <input
                  type="date"
                  required
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num ${inputBg}`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Quick Load Master Party
                </label>
                <select
                  onChange={(e) => handleSelectExistingParty(e.target.value)}
                  defaultValue=""
                  className={`w-full h-9 px-2.5 rounded border text-xs ${inputBg}`}
                >
                  <option value="">-- Select from Party Master --</option>
                  {data.parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.gstin})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Party Name, 15-Char GSTIN with Live Validator, Place of Supply State */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Party Ledger Name *
                </label>
                <input
                  type="text"
                  required
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  className={`w-full h-9 px-2.5 rounded border text-xs ${inputBg}`}
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Party GSTIN (15-Char Checksum)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={partyGstin}
                  onChange={(e) => handleGstinChange(e.target.value)}
                  placeholder="27AABCU9603R1ZN"
                  className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num uppercase ${inputBg}`}
                />
                <div
                  className={`mt-1 flex items-center gap-1 text-[10px] font-mono-num ${
                    gstinCheck.isValid ? "text-[#15803D]" : "text-[#D97706]"
                  }`}
                >
                  {gstinCheck.isValid ? (
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{gstinCheck.message}</span>
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Place of Supply State
                </label>
                <select
                  value={placeOfSupplyCode}
                  onChange={(e) => setPlaceOfSupplyCode(e.target.value)}
                  className={`w-full h-9 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                >
                  {Object.entries(INDIAN_STATES).map(([code, state]) => (
                    <option key={code} value={code}>
                      {code} - {state}
                    </option>
                  ))}
                </select>
                <div className="mt-1 text-[10px] font-mono-num text-slate-500">
                  {placeOfSupplyCode === COMPANY_PROFILE.stateCode
                    ? "Intra-State: 50% CGST + 50% SGST"
                    : "Inter-State: 100% IGST Applied"}
                </div>
              </div>
            </div>

            {/* Line Items Table (for Sales / Purchase) OR Manual Amount (for Receipt / Payment / Contra) */}
            {isNonItemVoucher ? (
              <div className="p-4 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5">
                  {voucherType} Voucher Amount (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={manualAmount}
                  onChange={(e) => setManualAmount(Number(e.target.value))}
                  className={`w-full max-w-xs h-10 px-3 rounded border text-base font-mono-num font-bold ${inputBg}`}
                />
                {(voucherType === "Contra" || voucherType === "Journal") && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                    {[
                      { label: "Debit ledger (Dr)", val: drLedger, set: setDrLedger },
                      { label: "Credit ledger (Cr)", val: crLedger, set: setCrLedger },
                    ].map((f) => (
                      <label key={f.label} className="block text-xs font-semibold">
                        {f.label}
                        <select
                          value={f.val}
                          onChange={(e) => f.set(e.target.value)}
                          className={`w-full h-10 px-2 mt-1 rounded border text-sm ${inputBg}`}
                        >
                          <option value="">-- Select ledger --</option>
                          {data.ledgers.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.code} · {l.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    HSN/SAC Line Items & Automatic GST Split Grid
                  </span>
                  <button
                    type="button"
                    onClick={handleAddLine}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-[#0D9488]/10 text-[#0D9488] hover:bg-[#0D9488]/20 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Line Item</span>
                  </button>
                </div>

                <div className="overflow-x-auto border rounded border-[#CBD5E1] dark:border-[#334155]">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr
                        className={`border-b text-left uppercase tracking-wider text-[10px] font-semibold ${
                          darkMode
                            ? "bg-[#0B1120] border-[#334155] text-slate-400"
                            : "bg-[#F1F3F5] border-[#CBD5E1] text-slate-600"
                        }`}
                      >
                        <th className="py-2 px-2 min-w-[180px]">
                          Stock Item / Description
                        </th>
                        <th className="py-2 px-2 w-24">HSN/SAC</th>
                        <th className="py-2 px-2 w-16 text-right">Qty</th>
                        <th className="py-2 px-2 w-24 text-right">Rate (₹)</th>
                        <th className="py-2 px-2 w-18 text-right">GST %</th>
                        <th className="py-2 px-2 text-right">Taxable</th>
                        <th className="py-2 px-2 text-right">
                          {placeOfSupplyCode === COMPANY_PROFILE.stateCode
                            ? "CGST+SGST"
                            : "IGST"}
                        </th>
                        <th className="py-2 px-2 text-right">Line Total</th>
                        <th className="py-2 px-1.5 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70">
                      {computedTotals.items.map((line, idx) => (
                        <tr key={idx}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={items[idx].itemName}
                              onChange={(e) =>
                                handleUpdateLineItem(idx, "itemName", e.target.value)
                              }
                              className={`w-full h-8 px-2 rounded border text-xs ${inputBg}`}
                            />
                            <select
                              onChange={(e) =>
                                handlePickInventorySku(idx, e.target.value)
                              }
                              value=""
                              className="mt-1 w-full text-[10px] text-slate-500 bg-transparent focus:outline-none"
                            >
                              <option value="">↳ Pick from HSN Stock Master...</option>
                              {data.inventory.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.sku} · {inv.name} [HSN {inv.hsnSac}]
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="text"
                              value={items[idx].hsnSac}
                              onChange={(e) =>
                                handleUpdateLineItem(idx, "hsnSac", e.target.value)
                              }
                              className={`w-full h-8 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={items[idx].qty}
                              onChange={(e) =>
                                handleUpdateLineItem(
                                  idx,
                                  "qty",
                                  Number(e.target.value)
                                )
                              }
                              className={`w-full h-8 px-1.5 rounded border text-xs font-mono-num text-right ${inputBg}`}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={items[idx].rate}
                              onChange={(e) =>
                                handleUpdateLineItem(
                                  idx,
                                  "rate",
                                  Number(e.target.value)
                                )
                              }
                              className={`w-full h-8 px-1.5 rounded border text-xs font-mono-num text-right ${inputBg}`}
                            />
                          </td>
                          <td className="p-1.5 align-top">
                            <select
                              value={items[idx].gstRate}
                              onChange={(e) =>
                                handleUpdateLineItem(
                                  idx,
                                  "gstRate",
                                  Number(e.target.value)
                                )
                              }
                              className={`w-full h-8 px-1 rounded border text-xs font-mono-num text-right ${inputBg}`}
                            >
                              {GST_SLABS.map((slab) => (
                                <option key={slab} value={slab}>
                                  {slab}%
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-1.5 align-top text-right font-mono-num pt-3">
                            {formatINR(line.taxableAmount, 0)}
                          </td>
                          <td className="p-1.5 align-top text-right font-mono-num pt-2">
                            {placeOfSupplyCode === COMPANY_PROFILE.stateCode ? (
                              <div className="text-[11px]">
                                <div>C: {formatINR(line.cgstAmount, 0)}</div>
                                <div>S: {formatINR(line.sgstAmount, 0)}</div>
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#0D9488] font-semibold">
                                I: {formatINR(line.igstAmount, 0)}
                              </div>
                            )}
                          </td>
                          <td className="p-1.5 align-top text-right font-mono-num font-bold pt-3">
                            {formatINR(line.totalAmount, 0)}
                          </td>
                          <td className="p-1.5 align-top pt-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(idx)}
                              className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Tax Summary Strip + Double-Entry Accounting Preview */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
              {/* Double-Entry Preview (7 cols) */}
              <div
                className={`md:col-span-7 rounded border p-3 text-xs space-y-1.5 ${
                  darkMode
                    ? "bg-[#0B1120] border-[#334155]"
                    : "bg-[#F8F9FA] border-[#E2E8F0]"
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                  <span>Auto Double-Entry Ledger Posting Preview</span>
                  <span className="text-[#15803D] font-mono-num">Dr === Cr</span>
                </div>
                <div className="font-mono-num text-[11px] space-y-1 pt-1">
                  {voucherType === "Purchase" ? (
                    <>
                      <div className="flex justify-between">
                        <span>Dr. Raw Material & Industrial Purchases A/c</span>
                        <span>{formatINR(computedTotals.taxableValue)}</span>
                      </div>
                      {computedTotals.igstAmount > 0 ? (
                        <div className="flex justify-between text-[#0D9488]">
                          <span>Dr. Input IGST Electronic Credit Ledger</span>
                          <span>{formatINR(computedTotals.igstAmount)}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-[#0D9488]">
                            <span>Dr. Input CGST Credit Ledger (9%)</span>
                            <span>{formatINR(computedTotals.cgstAmount)}</span>
                          </div>
                          <div className="flex justify-between text-[#0D9488]">
                            <span>Dr. Input SGST Credit Ledger (9%)</span>
                            <span>{formatINR(computedTotals.sgstAmount)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between font-bold border-t pt-1 border-slate-200 dark:border-slate-800">
                        <span>To Cr. {partyName} (Sundry Creditor)</span>
                        <span>{formatINR(computedTotals.totalAmount)}</span>
                      </div>
                    </>
                  ) : voucherType === "Sales" ? (
                    <>
                      <div className="flex justify-between font-bold">
                        <span>Dr. {partyName} (Sundry Debtor)</span>
                        <span>{formatINR(computedTotals.totalAmount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>To Cr. Domestic & Inter-State B2B Sales A/c</span>
                        <span>{formatINR(computedTotals.taxableValue)}</span>
                      </div>
                      {computedTotals.igstAmount > 0 ? (
                        <div className="flex justify-between text-blue-600 dark:text-sky-400">
                          <span>To Cr. Output IGST Liability Ledger</span>
                          <span>{formatINR(computedTotals.igstAmount)}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-blue-600 dark:text-sky-400">
                            <span>To Cr. Output CGST Liability Ledger</span>
                            <span>{formatINR(computedTotals.cgstAmount)}</span>
                          </div>
                          <div className="flex justify-between text-blue-600 dark:text-sky-400">
                            <span>To Cr. Output SGST Liability Ledger</span>
                            <span>{formatINR(computedTotals.sgstAmount)}</span>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="flex justify-between font-bold">
                      <span>
                        Dr/Cr. {partyName} ↔ HDFC Bank Cash Credit A/c
                      </span>
                      <span>{formatINR(manualAmount)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Totals Box (5 cols) */}
              <div
                className={`md:col-span-5 rounded border p-3 font-mono-num text-xs space-y-1 ${
                  darkMode
                    ? "bg-[#0B1120] border-[#334155]"
                    : "bg-[#F8F9FA] border-[#CBD5E1]"
                }`}
              >
                <div className="flex justify-between text-slate-500">
                  <span>Taxable Value:</span>
                  <span>
                    {formatINR(
                      isNonItemVoucher ? manualAmount : computedTotals.taxableValue
                    )}
                  </span>
                </div>
                {!isNonItemVoucher && (
                  <>
                    <div className="flex justify-between text-slate-500">
                      <span>CGST Amount:</span>
                      <span>{formatINR(computedTotals.cgstAmount)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>SGST Amount:</span>
                      <span>{formatINR(computedTotals.sgstAmount)}</span>
                    </div>
                    <div className="flex justify-between text-[#0D9488] font-medium">
                      <span>IGST Amount:</span>
                      <span>{formatINR(computedTotals.igstAmount)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-sm font-bold border-t pt-1.5 border-slate-300 dark:border-slate-700">
                  <span>Grand Total:</span>
                  <span className="text-[#1E3A8A] dark:text-[#38BDF8]">
                    {formatINR(
                      isNonItemVoucher ? manualAmount : computedTotals.totalAmount
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Narration & Submit Action */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider mb-1">
                  Voucher Narration & Audit Trail Remarks
                </label>
                <input
                  type="text"
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  className={`w-full h-9 px-2.5 rounded border text-xs ${inputBg}`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={generateIrnNow}
                      onChange={(e) => setGenerateIrnNow(e.target.checked)}
                      className="rounded border-slate-300 text-[#0D9488]"
                    />
                    <span>Auto-Generate 64-char e-Invoice IRN & e-Way Bill</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reverseCharge}
                      onChange={(e) => setReverseCharge(e.target.checked)}
                      className="rounded border-slate-300 text-[#1E3A8A]"
                    />
                    <span>Reverse Charge (RCM)</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs font-bold bg-[#0D9488] hover:bg-[#0F766E] text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? "Posting Ledger & Stock..."
                      : `Punch & Commit ${voucherType} Voucher`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : (
        /* DAY BOOK & FULL VOUCHER REGISTER VIEW */
        <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold uppercase tracking-wider">
                Enterprise Day Book & GST Voucher Register
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete audit register of Sales, Purchase, Receipt, and Payment vouchers
                with IRN & e-Way Bill status
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {["ALL", "AI", "Sales", "Purchase", "Receipt", "Payment"].map((f) => (
                <button
                  key={f}
                  onClick={() => setDaybookFilter(f)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    daybookFilter === f
                      ? "bg-[#1E3A8A] text-white"
                      : darkMode
                        ? "bg-[#0B1120] text-slate-300 border border-[#334155]"
                        : "bg-[#F1F3F5] text-slate-700"
                  }`}
                >
                  {f === "ALL" ? "All Vouchers" : f === "AI" ? "AI Punched" : f}
                </button>
              ))}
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
                  <th className="py-2.5 px-3">Date / Voucher No</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Party & GSTIN</th>
                  <th className="py-2.5 px-3">POS / Supply</th>
                  <th className="py-2.5 px-3 text-right">Taxable (₹)</th>
                  <th className="py-2.5 px-3 text-right">CGST (₹)</th>
                  <th className="py-2.5 px-3 text-right">SGST (₹)</th>
                  <th className="py-2.5 px-3 text-right">IGST (₹)</th>
                  <th className="py-2.5 px-3 text-right">Total (₹)</th>
                  <th className="py-2.5 px-3">e-Invoice IRN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70">
                {filteredVouchers.map((v) => (
                  <tr
                    key={v.id}
                    onClick={() => setSelectedVoucherModal(v)}
                    className={`cursor-pointer ${
                      darkMode ? "hover:bg-slate-800/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono-num">
                      <div className="font-semibold flex items-center gap-1.5">
                        <span>{v.voucherNo}</span>
                        {v.aiPunched && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#CCFBF1] text-[#0F766E] font-semibold">
                            AI {v.aiConfidence}%
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{v.voucherDate}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-slate-500/10 font-semibold">
                        {v.voucherType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium">{v.partyName}</div>
                      <div className="font-mono-num text-[11px] text-slate-400">
                        {v.partyGstin}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[11px]">
                      <div>
                        {v.placeOfSupplyCode}-{v.placeOfSupplyState}
                      </div>
                      <div className="text-slate-400">{v.supplyType}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {formatINR(v.taxableValue, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {formatINR(v.cgstAmount, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {formatINR(v.sgstAmount, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#0D9488]">
                      {formatINR(v.igstAmount, 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                      {formatINR(v.totalAmount, 0)}
                    </td>
                    <td
                      className="py-2.5 px-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {v.irnStatus === "Generated" ? (
                        <span className="inline-flex items-center gap-1 font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>IRN Active</span>
                        </span>
                      ) : v.irnStatus === "Pending" ? (
                        <button
                          onClick={() => handleGenerateIrnForVoucher(v.id)}
                          className="font-mono-num text-[11px] px-2 py-1 rounded bg-[#1E3A8A] text-white hover:bg-[#1E40AF] cursor-pointer"
                        >
                          Generate IRN
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">N/A</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedVoucherModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
              onClick={() => setSelectedVoucherModal(null)}
            >
              <div
                className={`w-full max-w-2xl rounded-md border p-5 space-y-4 shadow-xl ${cardBg}`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between border-b pb-3 border-slate-200 dark:border-slate-700">
                  <div>
                    <span className="font-mono-num text-xs px-2 py-0.5 rounded bg-[#1E3A8A] text-white font-bold">
                      {selectedVoucherModal.voucherType.toUpperCase()} VOUCHER
                    </span>
                    <h3 className="font-display text-base font-bold mt-1">
                      {selectedVoucherModal.voucherNo} · {selectedVoucherModal.partyName}
                    </h3>
                    <p className="font-mono-num text-xs text-slate-500">
                      GSTIN: {selectedVoucherModal.partyGstin} · Date:{" "}
                      {selectedVoucherModal.voucherDate} · POS:{" "}
                      {selectedVoucherModal.placeOfSupplyCode}-
                      {selectedVoucherModal.placeOfSupplyState}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => printVoucher(selectedVoucherModal)}
                      className="text-xs font-mono-num px-2.5 py-1 rounded border cursor-pointer"
                    >
                      Print
                    </button>
                    <button
                      onClick={() => setSelectedVoucherModal(null)}
                      className="text-xs font-mono-num px-2.5 py-1 rounded border cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>

                {selectedVoucherModal.irnHash && (
                  <div className="p-2.5 rounded bg-[#DCFCE7]/40 border border-[#15803D]/30 text-[11px] font-mono-num break-all">
                    <div className="font-bold text-[#15803D]">
                      NIC e-Invoice IRN (SHA-256 Verified):
                    </div>
                    <div>{selectedVoucherModal.irnHash}</div>
                    <div className="mt-1 text-slate-500">
                      Ack No: {selectedVoucherModal.ackNo} · e-Way Bill:{" "}
                      {selectedVoucherModal.ewayBillNo || "N/A"} · Vehicle:{" "}
                      {selectedVoucherModal.vehicleNo || "N/A"}
                    </div>
                  </div>
                )}

                {selectedVoucherModal.items.length > 0 && (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-y border-slate-200 dark:border-slate-700 text-left font-semibold">
                        <th className="py-1.5 px-2">Item</th>
                        <th className="py-1.5 px-2">HSN/SAC</th>
                        <th className="py-1.5 px-2 text-right">Qty</th>
                        <th className="py-1.5 px-2 text-right">Rate</th>
                        <th className="py-1.5 px-2 text-right">Taxable</th>
                        <th className="py-1.5 px-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700 font-mono-num">
                      {selectedVoucherModal.items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-1.5 px-2 font-sans">{it.itemName}</td>
                          <td className="py-1.5 px-2">{it.hsnSac}</td>
                          <td className="py-1.5 px-2 text-right">
                            {it.qty} {it.uom}
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            {formatINR(it.rate, 0)}
                          </td>
                          <td className="py-1.5 px-2 text-right">
                            {formatINR(it.taxableAmount, 0)}
                          </td>
                          <td className="py-1.5 px-2 text-right font-bold">
                            {formatINR(it.totalAmount, 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}

                <div className="text-xs text-slate-500 italic">
                  Narration: {selectedVoucherModal.narration}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
