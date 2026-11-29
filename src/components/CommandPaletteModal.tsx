"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Search,
  Sparkles,
  FileCheck2,
  Package,
  Scale,
  LayoutDashboard,
  ArrowRight,
  Command,
  Receipt,
  Building2,
} from "lucide-react";
import { ErpData, ModuleKey } from "@/types/erp";
import { formatINR } from "@/lib/gst-engine";

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ErpData | null;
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

export default function CommandPaletteModal({
  isOpen,
  onClose,
  data,
  darkMode,
  onNavigate,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (isOpen) {
      setQuery("");
    }
  }, [isOpen]);

  const actions = useMemo(() => {
    const baseActions = [
      {
        id: "act-ai-punch",
        category: "AI Punch & Vouchers",
        title: "AI Punch Tax Invoice Studio (OCR + Auto-GST Split)",
        shortcut: "Alt + P",
        icon: Sparkles,
        run: () => onNavigate("ai-punch"),
      },
      {
        id: "act-sales",
        category: "Voucher Entry",
        title: "Create Sales Voucher (Outward B2B Supply)",
        shortcut: "F8",
        icon: Receipt,
        run: () => onNavigate("ai-punch", { voucherType: "Sales" }),
      },
      {
        id: "act-purchase",
        category: "Voucher Entry",
        title: "Create Purchase Voucher (Inward ITC Supply)",
        shortcut: "F9",
        icon: Receipt,
        run: () => onNavigate("ai-punch", { voucherType: "Purchase" }),
      },
      {
        id: "act-receipt",
        category: "Voucher Entry",
        title: "Record Bank / Cash Receipt Voucher",
        shortcut: "F6",
        icon: Receipt,
        run: () => onNavigate("ai-punch", { voucherType: "Receipt" }),
      },
      {
        id: "act-payment",
        category: "Voucher Entry",
        title: "Record Vendor / Tax Payment Voucher",
        shortcut: "F5",
        icon: Receipt,
        run: () => onNavigate("ai-punch", { voucherType: "Payment" }),
      },
      {
        id: "act-gstr2b",
        category: "GST Compliance Hub",
        title: "GSTR-2B vs. Purchase Register ITC Reconciliation",
        shortcut: "Alt + 2",
        icon: FileCheck2,
        run: () => onNavigate("gst-hub", { gstTab: "gstr2b" }),
      },
      {
        id: "act-gstr1",
        category: "GST Compliance Hub",
        title: "GSTR-1 Outward Supplies & HSN Summary Return",
        shortcut: "Alt + 1",
        icon: FileCheck2,
        run: () => onNavigate("gst-hub", { gstTab: "gstr1" }),
      },
      {
        id: "act-gstr3b",
        category: "GST Compliance Hub",
        title: "GSTR-3B Monthly Return Auto-Draft & ITC Offset",
        shortcut: "Alt + 3",
        icon: FileCheck2,
        run: () => onNavigate("gst-hub", { gstTab: "gstr3b" }),
      },
      {
        id: "act-einvoice",
        category: "GST Compliance Hub",
        title: "e-Invoice (IRN) & e-Way Bill Generator Console",
        shortcut: "Alt + E",
        icon: FileCheck2,
        run: () => onNavigate("gst-hub", { gstTab: "einvoice" }),
      },
      {
        id: "act-inventory",
        category: "Masters",
        title: "Inventory Stock Register & HSN/SAC Master",
        shortcut: "Alt + I",
        icon: Package,
        run: () => onNavigate("inventory"),
      },
      {
        id: "act-ledger",
        category: "Accounting",
        title: "Double-Entry Trial Balance & General Ledger",
        shortcut: "Alt + L",
        icon: Scale,
        run: () => onNavigate("ledger"),
      },
      {
        id: "act-cmd",
        category: "Navigation",
        title: "Executive Command Center & GST KPI Strip",
        shortcut: "Alt + D",
        icon: LayoutDashboard,
        run: () => onNavigate("command-center"),
      },
    ];

    if (!data) return baseActions;

    const dynamicItems = [
      ...data.parties.map((p) => ({
        id: `party-${p.id}`,
        category: `Party Master (${p.partyType})`,
        title: `${p.name} · ${p.gstin} (${p.stateCode}-${p.stateName})`,
        shortcut: formatINR(p.openingBalance, 0),
        icon: Building2,
        run: () => onNavigate("inventory"),
      })),
      ...data.inventory.map((item) => ({
        id: `inv-${item.id}`,
        category: `HSN ${item.hsnSac} (${item.gstRate}% GST)`,
        title: `${item.sku} — ${item.name} (${item.closingQty} ${item.uom})`,
        shortcut: formatINR(item.unitPrice, 0),
        icon: Package,
        run: () => onNavigate("inventory"),
      })),
    ];

    const all = [...baseActions, ...dynamicItems];
    if (!query.trim()) return baseActions;

    const q = query.toLowerCase();
    return all.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.shortcut.toLowerCase().includes(q)
    );
  }, [query, data, onNavigate]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-2xl rounded-md border shadow-2xl overflow-hidden ${
          darkMode
            ? "bg-[#0F172A] border-[#334155] text-[#F8FAFC]"
            : "bg-white border-[#CBD5E1] text-[#0F172A]"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-center gap-3 px-4 py-3 border-b ${
            darkMode ? "border-[#334155] bg-[#1E293B]" : "border-[#E2E8F0] bg-[#F8F9FA]"
          }`}
        >
          <Search className="w-4 h-4 text-[#0D9488]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Go To (Alt+G): Type voucher (F8 Sales, F9 Purchase), GSTR-2B, GSTIN, or HSN code..."
            autoFocus
            className="w-full bg-transparent text-sm focus:outline-none placeholder:text-slate-400"
          />
          <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
            ESC
          </span>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800">
          {actions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching ERP modules, GSTINs, or HSN codes found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            actions.slice(0, 12).map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  onClick={() => {
                    act.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors ${
                    darkMode
                      ? "hover:bg-[#1E293B] text-slate-200"
                      : "hover:bg-[#F1F5F9] text-slate-800"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-1.5 rounded bg-[#0D9488]/10 text-[#0D9488] shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {act.category}
                      </div>
                      <div className="text-sm font-medium truncate">{act.title}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span
                      className={`font-mono-num text-xs px-2 py-0.5 rounded border ${
                        darkMode
                          ? "bg-[#0B1120] border-[#334155] text-[#38BDF8]"
                          : "bg-[#F8F9FA] border-[#CBD5E1] text-[#1E3A8A]"
                      }`}
                    >
                      {act.shortcut}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          className={`px-4 py-2 text-[11px] flex items-center justify-between border-t ${
            darkMode
              ? "bg-[#0B1120] border-[#334155] text-slate-400"
              : "bg-[#F1F3F5] border-[#E2E8F0] text-slate-500"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Command className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>AI Punch Prime — Sovereign Fiscal Command Terminal</span>
          </span>
          <span className="font-mono-num">Click any command to execute</span>
        </div>
      </div>
    </div>
  );
}
