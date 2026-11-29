"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  LayoutDashboard,
  Sparkles,
  FileCheck2,
  FileText,
  Package,
  Scale,
  Search,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Terminal,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { ErpData, ModuleKey } from "@/types/erp";
import { financialYearOf, formatINR } from "@/lib/gst-engine";
import CommandPaletteModal from "@/components/CommandPaletteModal";
import CommandCenterModule from "@/components/CommandCenterModule";
import AiPunchVouchersModule from "@/components/AiPunchVouchersModule";
import GstComplianceHubModule from "@/components/GstComplianceHubModule";
import InventoryHsnMasterModule from "@/components/InventoryHsnMasterModule";
import LedgerTrialBalanceModule from "@/components/LedgerTrialBalanceModule";
import ReportsModule from "@/components/ReportsModule";

export default function AiPunchPrimeErpPage() {
  const [data, setData] = useState<ErpData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [me, setMe] = useState<{ name: string; role: string } | null>(null);
  useEffect(() => {
    fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)).then((j) => j && setMe(j.user)).catch(() => {});
  }, []);
  const logout = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; };
  const [activeModule, setActiveModule] = useState<ModuleKey>("command-center");
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    if (window.innerWidth < 768) setSidebarCollapsed(true); // phone: icon-only sidebar
  }, []);
  const [financialYear, setFinancialYear] = useState(financialYearOf(new Date().toISOString().slice(0, 10)));
  const [commandOpen, setCommandOpen] = useState(false);

  // Module sub-options
  const [voucherTypePreset, setVoucherTypePreset] = useState<string>("Purchase");
  const [gstTabPreset, setGstTabPreset] = useState<
    "gstr1" | "gstr2b" | "gstr3b" | "einvoice"
  >("gstr2b");

  // Toast Notification
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "warning" | "error";
  } | null>(null);

  const showToast = useCallback(
    (
      message: string,
      type: "success" | "warning" | "error" = "success"
    ) => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 4200);
    },
    []
  );

  const fetchErpData = useCallback(async () => {
    try {
      const res = await fetch("/api/erp", { cache: "no-store" });
      if (res.status === 401) { window.location.href = "/login"; return; }
      if (!res.ok) {
        const e = await res.json().catch(() => null);
        throw new Error(e?.details || e?.error || "Failed to load ERP data");
      }
      const json: ErpData = await res.json();
      setData(json);
      setLoadError(null);
    } catch (err) {
      console.error(err);
      setLoadError(err instanceof Error ? err.message : "Unknown error");
      showToast(
        err instanceof Error && err.message.includes("DATABASE_URL")
          ? "DATABASE_URL is not set (.env.local / Vercel Environment Variables)"
          : "Could not load data from the database. Check the terminal/logs",
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchErpData();
  }, [fetchErpData]);

  const handleNavigate = useCallback(
    (
      module: ModuleKey,
      options?: {
        voucherType?: string;
        gstTab?: "gstr1" | "gstr2b" | "gstr3b" | "einvoice";
      }
    ) => {
      setActiveModule(module);
      if (options?.voucherType) {
        setVoucherTypePreset(options.voucherType);
      }
      if (options?.gstTab) {
        setGstTabPreset(options.gstTab);
      }
    },
    []
  );

  // Global Tally-Prime + Linear Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        handleNavigate("ai-punch", { voucherType: "Purchase" });
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "g") {
        e.preventDefault();
        handleNavigate("gst-hub", { gstTab: "gstr2b" });
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        handleNavigate("inventory");
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        handleNavigate("reports");
      }
      if (e.altKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        handleNavigate("ledger");
        return;
      }
      if (e.altKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        handleNavigate("command-center");
        return;
      }
      if (e.key === "F8") {
        e.preventDefault();
        handleNavigate("ai-punch", { voucherType: "Sales" });
        showToast("Switched to F8: Sales Voucher Entry", "success");
      } else if (e.key === "F9") {
        e.preventDefault();
        handleNavigate("ai-punch", { voucherType: "Purchase" });
        showToast("Switched to F9: Purchase Voucher Entry", "success");
      } else if (e.key === "F6") {
        e.preventDefault();
        handleNavigate("ai-punch", { voucherType: "Receipt" });
        showToast("Switched to F6: Receipt Voucher Entry", "success");
      } else if (e.key === "F5") {
        e.preventDefault();
        handleNavigate("ai-punch", { voucherType: "Payment" });
        showToast("Switched to F5: Payment Voucher Entry", "success");
      } else if (e.key === "F4") {
        e.preventDefault();
        handleNavigate("ai-punch", { voucherType: "Contra" });
        showToast("Switched to F4: Contra Voucher Entry", "success");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNavigate, showToast]);

  const navItems: {
    id: ModuleKey;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "command-center",
      label: "Command Center",
      shortcut: "Alt+D",
      icon: LayoutDashboard,
    },
    {
      id: "ai-punch",
      label: "AI Punch & Vouchers",
      shortcut: "Alt+P",
      icon: Sparkles,
    },
    {
      id: "gst-hub",
      label: "GST Compliance Hub",
      shortcut: "Alt+G",
      icon: FileCheck2,
    },
    {
      id: "inventory",
      label: "Inventory & HSN Master",
      shortcut: "Alt+I",
      icon: Package,
    },
    {
      id: "ledger",
      label: "Ledger & Trial Balance",
      shortcut: "Alt+L",
      icon: Scale,
    },
    {
      id: "reports",
      label: "Reports (P&L, Balance Sheet)",
      shortcut: "Alt+R",
      icon: FileText,
    },
  ];

  return (
    <div
      className={`min-h-screen flex flex-col ${
        darkMode
          ? "dark bg-[#0B1120] text-[#F8FAFC]"
          : "bg-[#F8F9FA] text-[#0F172A]"
      }`}
    >
      {/* 1. TOP COMMAND HEADER (48px height) */}
      <header
        className={`h-12 px-3 border-b flex items-center justify-between gap-2 shrink-0 sticky top-0 z-30 ${
          darkMode
            ? "bg-[#0F172A] border-[#334155]"
            : "bg-white border-[#CBD5E1]"
        }`}
      >
        {/* Left: Brand & Active Company GSTIN */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-[#1E3A8A] text-white flex items-center justify-center font-mono-num font-bold text-xs shadow-xs">
              AP
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-sm tracking-tight">
                  AI Punch Prime
                </span>
                <span className="hidden sm:inline-block font-mono-num text-[10px] px-1.5 py-0.2 rounded bg-[#0D9488]/15 text-[#0D9488] font-semibold">
                  Accounting · Inventory · GST
                </span>
              </div>
            </div>
          </div>

          <div className="hidden xl:flex items-center gap-2 pl-3 border-l border-slate-200 dark:border-slate-700 text-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            <span className="font-medium truncate max-w-[210px]">
              {data?.company.name || "Apex Precision Engineering Pvt. Ltd."}
            </span>
            <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-semibold text-[#1E3A8A] dark:text-[#38BDF8]">
              GSTIN: {data?.company.gstin || "27AABCU9603R1ZN"}
            </span>
          </div>
        </div>

        {/* Center: Global Command Bar Trigger */}
        <button
          onClick={() => setCommandOpen(true)}
          className={`flex items-center justify-between gap-3 px-3 h-8 rounded border text-xs w-56 sm:w-72 md:w-80 transition-colors cursor-pointer ${
            darkMode
              ? "bg-[#1E293B] border-[#334155] text-slate-300 hover:border-[#38BDF8]"
              : "bg-[#F1F3F5] border-[#CBD5E1] text-slate-600 hover:border-[#1E3A8A]"
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 text-[#0D9488] shrink-0" />
            <span className="truncate">
              Go To: Vouchers, GSTR-2B, HSN...
            </span>
          </span>
          <kbd className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shrink-0">
            ⌘K / Alt+G
          </kbd>
        </button>

        {/* Right: Financial Year, Terminal Mode Toggle, Quick AI Punch CTA */}
        <div className="flex items-center gap-2">
          <select
            value={financialYear}
            onChange={(e) => setFinancialYear(e.target.value)}
            aria-label="Financial Year"
            className={`hidden md:block h-8 px-2 rounded border text-xs font-mono-num font-semibold ${
              darkMode
                ? "bg-[#1E293B] border-[#334155] text-slate-200"
                : "bg-[#F8F9FA] border-[#CBD5E1] text-slate-800"
            }`}
          >
            <option value="FY 2026-27">FY 2026-27 (Apr-Mar)</option>
            <option value="FY 2025-26">FY 2025-26 (Apr-Mar)</option>
            <option value="FY 2024-25">FY 2024-25 (Audited)</option>
          </select>

          {me && (
            <div className="flex items-center gap-1.5 text-xs">
              {me.role === "admin" && <a href="/admin" className="h-8 px-2.5 rounded border border-slate-300 flex items-center font-semibold">Admin</a>}
              <button onClick={logout} title={me.name} className="h-8 px-2.5 rounded border border-slate-300 cursor-pointer font-semibold">Logout</button>
            </div>
          )}

          <button
            onClick={() => setDarkMode(!darkMode)}
            title="Toggle High-Contrast Terminal Mode"
            className={`h-8 px-2.5 rounded border text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
              darkMode
                ? "bg-[#1E293B] border-[#334155] text-amber-300 hover:bg-slate-800"
                : "bg-[#F8F9FA] border-[#CBD5E1] text-slate-700 hover:bg-slate-200/60"
            }`}
          >
            {darkMode ? (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span className="hidden sm:inline font-mono-num text-[11px]">
                  Ledger Light
                </span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline font-mono-num text-[11px]">
                  Terminal Dark
                </span>
              </>
            )}
          </button>

          <button
            onClick={() =>
              handleNavigate("ai-punch", { voucherType: "Purchase" })
            }
            className="h-8 px-3 rounded text-xs font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-white flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">+ AI Punch Invoice</span>
          </button>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE BODY (Left Sidebar + Primary Content Canvas) */}
      <div className="flex-1 flex min-h-0">
        {/* Left Collapsible Sidebar (220px width) */}
        <aside
          className={`${
            sidebarCollapsed ? "w-14" : "w-[220px]"
          } shrink-0 border-r flex flex-col justify-between transition-all duration-150 ${
            darkMode
              ? "bg-[#0F172A] border-[#334155]"
              : "bg-[#F1F3F5] border-[#CBD5E1]"
          }`}
        >
          <div className="p-2 space-y-1">
            <div className="flex items-center justify-between px-2 py-1.5">
              {!sidebarCollapsed && (
                <span className="text-[10px] font-mono-num uppercase tracking-wider font-bold text-slate-400">
                  ERP Modules (6)
                </span>
              )}
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                title={sidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronLeft className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.id)}
                  title={`${item.label} (${item.shortcut})`}
                  className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#1E3A8A] text-white shadow-xs"
                      : darkMode
                        ? "text-slate-300 hover:bg-[#1E293B]"
                        : "text-slate-700 hover:bg-white/80"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-[#2DD4BF]" : "text-[#0D9488]"
                      }`}
                    />
                    {!sidebarCollapsed && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </div>
                  {!sidebarCollapsed && (
                    <span
                      className={`font-mono-num text-[10px] px-1.5 py-0.2 rounded ${
                        isActive
                          ? "bg-white/15 text-white"
                          : "text-slate-400"
                      }`}
                    >
                      {item.shortcut}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Bottom Sidebar Fiscal Telemetry Card */}
          {!sidebarCollapsed && data && (
            <div className="p-2.5 m-2 rounded-md border text-[11px] space-y-2 bg-white/80 dark:bg-[#1E293B] border-[#CBD5E1] dark:border-[#334155]">
              <div className="flex items-center justify-between">
                <span className="font-mono-num uppercase text-[10px] font-bold text-slate-400">
                  Live GST Position
                </span>
                <span className="w-2 h-2 rounded-full bg-[#15803D]" />
              </div>
              <div className="space-y-1 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-slate-500">Output Tax:</span>
                  <span className="font-semibold">
                    {formatINR(data.summary.outputGst.total, 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Eligible ITC:</span>
                  <span className="font-semibold text-[#0D9488]">
                    {formatINR(data.summary.inputItc.total, 0)}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-1 border-slate-200 dark:border-slate-700 font-bold">
                  <span>Net Payable:</span>
                  <span className="text-[#1E3A8A] dark:text-amber-400">
                    {formatINR(data.summary.netTaxHead.totalNetPayable, 0)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Primary Content Canvas */}
        <main className="flex-1 min-w-0 p-2 sm:p-4 pb-10 overflow-y-auto">
          <div className="max-w-[1600px] mx-auto">
            {!loading && !data ? (
              <div className="p-12 text-center space-y-3">
                <p className="text-sm font-semibold text-red-600">Could not load data from the database</p>
                <p className="text-xs font-mono-num text-slate-500 break-words max-w-xl mx-auto">{loadError}</p>
                <button
                  onClick={() => { setLoading(true); fetchErpData(); }}
                  className="px-4 py-2 rounded-lg bg-[#0D9488] text-white text-sm font-semibold"
                >
                  Retry
                </button>
              </div>
            ) : loading || !data ? (
              <div className="p-12 text-center space-y-3">
                <div className="w-8 h-8 border-2 border-[#0D9488] border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-mono-num text-slate-500">
                  Initializing AI Punch Prime Fiscal Engine & Double-Entry Ledgers...
                </p>
              </div>
            ) : (
              <>
                {activeModule === "command-center" && (
                  <CommandCenterModule
                    data={data}
                    darkMode={darkMode}
                    onNavigate={handleNavigate}
                  />
                )}
                {activeModule === "ai-punch" && (
                  <AiPunchVouchersModule
                    data={data}
                    darkMode={darkMode}
                    initialVoucherType={voucherTypePreset}
                    onRefresh={fetchErpData}
                    onNotify={showToast}
                  />
                )}
                {activeModule === "gst-hub" && (
                  <GstComplianceHubModule
                    data={data}
                    darkMode={darkMode}
                    initialTab={gstTabPreset}
                    onRefresh={fetchErpData}
                    onNotify={showToast}
                  />
                )}
                {activeModule === "inventory" && (
                  <InventoryHsnMasterModule
                    data={data}
                    darkMode={darkMode}
                    onRefresh={fetchErpData}
                    onNotify={showToast}
                  />
                )}
                {activeModule === "ledger" && (
                  <LedgerTrialBalanceModule data={data} darkMode={darkMode} />
                )}
                {activeModule === "reports" && (
                  <ReportsModule data={data} darkMode={darkMode} />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* 3. PERSISTENT BOTTOM SHORTCUT HINT BAR (28px height - Tally Prime Inspired) */}
      <footer
        className={`h-7 px-3 border-t flex items-center justify-between text-[11px] font-mono-num shrink-0 sticky bottom-0 z-30 overflow-x-auto ${
          darkMode
            ? "bg-[#0F172A] border-[#334155] text-slate-300"
            : "bg-[#1E3A8A] border-[#1E3A8A] text-white"
        }`}
      >
        <div className="flex items-center gap-1 sm:gap-2 whitespace-nowrap">
          <span className="inline-flex items-center gap-1 text-[#2DD4BF] font-bold mr-1">
            <Terminal className="w-3 h-3" />
            <span>PRIME KEYS:</span>
          </span>
          {[
            {
              key: "F4",
              label: "Contra",
              action: () =>
                handleNavigate("ai-punch", { voucherType: "Contra" }),
            },
            {
              key: "F5",
              label: "Payment",
              action: () =>
                handleNavigate("ai-punch", { voucherType: "Payment" }),
            },
            {
              key: "F6",
              label: "Receipt",
              action: () =>
                handleNavigate("ai-punch", { voucherType: "Receipt" }),
            },
            {
              key: "F8",
              label: "Sales",
              action: () =>
                handleNavigate("ai-punch", { voucherType: "Sales" }),
            },
            {
              key: "F9",
              label: "Purchase",
              action: () =>
                handleNavigate("ai-punch", { voucherType: "Purchase" }),
            },
            {
              key: "Alt+P",
              label: "AI Punch",
              action: () => handleNavigate("ai-punch"),
            },
            {
              key: "Alt+G",
              label: "GSTR-2B",
              action: () => handleNavigate("gst-hub", { gstTab: "gstr2b" }),
            },
            {
              key: "Alt+I",
              label: "HSN Stock",
              action: () => handleNavigate("inventory"),
            },
            {
              key: "Alt+L",
              label: "Trial Bal",
              action: () => handleNavigate("ledger"),
            },
          ].map((s) => (
            <button
              key={s.key}
              onClick={s.action}
              className="px-1.5 py-0.5 rounded hover:bg-white/15 transition-colors cursor-pointer"
            >
              <span className="text-[#2DD4BF] font-bold">{s.key}:</span>{" "}
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        <div className="hidden lg:flex items-center gap-3 text-[10px] opacity-85 whitespace-nowrap">
          <span>State: 27-Maharashtra</span>
          <span>·</span>
          <span>Double-Entry: Balanced</span>
        </div>
      </footer>

      {/* Global Command Palette Modal */}
      <CommandPaletteModal
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        data={data}
        darkMode={darkMode}
        onNavigate={handleNavigate}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-10 right-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-md shadow-lg border text-xs font-semibold ${
            toast.type === "error"
              ? "bg-[#FEE2E2] border-[#DC2626] text-[#B91C1C]"
              : toast.type === "warning"
                ? "bg-[#FEF3C7] border-[#D97706] text-[#B45309]"
                : "bg-[#DCFCE7] border-[#15803D] text-[#15803D]"
          }`}
        >
          {toast.type === "error" || toast.type === "warning" ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
