"use client";

import React, { useState, useMemo } from "react";
import {
  Package,
  Building2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  ArrowUpCircle,
  ArrowDownCircle,
} from "lucide-react";
import { ErpData } from "@/types/erp";
import {
  formatINR,
  GST_SLABS,
  validateGSTIN,
} from "@/lib/gst-engine";

interface InventoryHsnMasterModuleProps {
  data: ErpData;
  darkMode: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "warning" | "error") => void;
}

export default function InventoryHsnMasterModule({
  data,
  darkMode,
  onRefresh,
  onNotify,
}: InventoryHsnMasterModuleProps) {
  const [activeTab, setActiveTab] = useState<"stock" | "parties">("stock");
  const [slabFilter, setSlabFilter] = useState<string>("ALL");
  const [showAddStock, setShowAddStock] = useState(false);
  const [showAddParty, setShowAddParty] = useState(false);

  // New Stock Item Form
  const [sku, setSku] = useState("APX-VAL-601");
  const [itemName, setItemName] = useState("");
  const [hsnSac, setHsnSac] = useState("84818030");
  const [itemType, setItemType] = useState("Goods");
  const [uom, setUom] = useState("NOS");
  const [gstRate, setGstRate] = useState(18);
  const [openingQty, setOpeningQty] = useState(50);
  const [reorderLevel, setReorderLevel] = useState(15);
  const [unitPrice, setUnitPrice] = useState(18500);

  // New Party Form
  const [partyName, setPartyName] = useState("");
  const [partyGstin, setPartyGstin] = useState("29AAACM4912K1ZC");
  const [partyType, setPartyType] = useState("Customer");
  const [partyAddress, setPartyAddress] = useState("");
  const [openingBalance, setOpeningBalance] = useState(250000);

  const gstinCheck = useMemo(() => validateGSTIN(partyGstin), [partyGstin]);

  const filteredStock = useMemo(() => {
    if (slabFilter === "ALL") return data.inventory;
    if (slabFilter === "LOW") {
      return data.inventory.filter(
        (i) => i.itemType === "Goods" && i.closingQty <= i.reorderLevel
      );
    }
    return data.inventory.filter((i) => String(i.gstRate) === slabFilter);
  }, [data.inventory, slabFilter]);

  const handleAdjustStock = async (
    id: number,
    adjustmentType: "inward" | "outward",
    qty: number
  ) => {
    try {
      const res = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, adjustmentType, qty }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await onRefresh();
      onNotify(json.message, "success");
    } catch (err) {
      onNotify(String(err), "error");
    }
  };

  const handleCreateStockItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "inventory",
          sku,
          name: itemName,
          hsnSac,
          itemType,
          uom,
          gstRate,
          openingQty,
          reorderLevel,
          unitPrice,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await onRefresh();
      setShowAddStock(false);
      setItemName("");
      onNotify(json.message, "success");
    } catch (err) {
      onNotify(String(err), "error");
    }
  };

  const handleCreateParty = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "party",
          name: partyName,
          gstin: partyGstin,
          partyType,
          address: partyAddress,
          openingBalance,
          balanceType: partyType === "Vendor" ? "Cr" : "Dr",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      await onRefresh();
      setShowAddParty(false);
      setPartyName("");
      onNotify(json.message, "success");
    } catch (err) {
      onNotify(String(err), "error");
    }
  };

  const cardBg = darkMode
    ? "bg-[#1E293B] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  const inputBg = darkMode
    ? "bg-[#0B1120] border-[#334155] text-[#F8FAFC]"
    : "bg-white border-[#CBD5E1] text-[#0F172A]";

  return (
    <div className="space-y-4">
      {/* Header Switcher */}
      <div
        className={`rounded-md border p-3 flex flex-wrap items-center justify-between gap-3 ${cardBg}`}
      >
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("stock")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              activeTab === "stock"
                ? "bg-[#1E3A8A] text-white"
                : "hover:bg-slate-200/60 dark:hover:bg-slate-800"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>HSN/SAC Stock Movement Register ({data.inventory.length})</span>
          </button>
          <button
            onClick={() => setActiveTab("parties")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              activeTab === "parties"
                ? "bg-[#0D9488] text-white"
                : "hover:bg-slate-200/60 dark:hover:bg-slate-800"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Party & Vendor GSTIN Master ({data.parties.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === "stock" ? (
            <button
              onClick={() => setShowAddStock(!showAddStock)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Stock Item / HSN</span>
            </button>
          ) : (
            <button
              onClick={() => setShowAddParty(!showAddParty)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#1E3A8A] hover:bg-[#1E40AF] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register New Party GSTIN</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === "stock" ? (
        <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
          {showAddStock && (
            <form
              onSubmit={handleCreateStockItem}
              className="p-4 rounded-md border border-[#0D9488] bg-[#0D9488]/5 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-[#0D9488]">
                Create New HSN/SAC Inventory Master Item
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    SKU Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num ${inputBg}`}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold mb-1">
                    Item / Service Description *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Industrial Hydraulic Manifold Valve"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className={`w-full h-9 px-2.5 rounded border text-xs ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    8-Digit HSN / 6-Digit SAC *
                  </label>
                  <input
                    type="text"
                    required
                    value={hsnSac}
                    onChange={(e) => setHsnSac(e.target.value)}
                    className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    GST Rate Slab
                  </label>
                  <select
                    value={gstRate}
                    onChange={(e) => setGstRate(Number(e.target.value))}
                    className={`w-full h-9 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                  >
                    {GST_SLABS.map((s) => (
                      <option key={s} value={s}>
                        {s}% GST
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    UOM & Type
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={itemType}
                      onChange={(e) => setItemType(e.target.value)}
                      className={`w-1/2 h-9 px-2 rounded border text-xs ${inputBg}`}
                    >
                      <option value="Goods">Goods</option>
                      <option value="Services">Services</option>
                    </select>
                    <select
                      value={uom}
                      onChange={(e) => setUom(e.target.value)}
                      className={`w-1/2 h-9 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                    >
                      <option value="NOS">NOS</option>
                      <option value="KGS">KGS</option>
                      <option value="SET">SET</option>
                      <option value="HRS">HRS</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Opening Qty & Reorder
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      value={openingQty}
                      onChange={(e) => setOpeningQty(Number(e.target.value))}
                      className={`w-1/2 h-9 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                    />
                    <input
                      type="number"
                      value={reorderLevel}
                      onChange={(e) => setReorderLevel(Number(e.target.value))}
                      className={`w-1/2 h-9 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Standard Unit Rate (₹)
                  </label>
                  <input
                    type="number"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(Number(e.target.value))}
                    className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num ${inputBg}`}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddStock(false)}
                  className="px-3 py-1.5 rounded border text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  Save HSN Stock Item
                </button>
              </div>
            </form>
          )}

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "ALL", label: "All HSN/SAC Items" },
                { id: "LOW", label: "Low Stock Alert" },
                { id: "18", label: "18% GST Slab" },
                { id: "12", label: "12% GST Slab" },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSlabFilter(f.id)}
                  className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    slabFilter === f.id
                      ? "bg-[#1E3A8A] text-white"
                      : darkMode
                        ? "bg-[#0B1120] border border-[#334155] text-slate-300"
                        : "bg-[#F1F3F5] text-slate-700"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="font-mono-num text-xs">
              Total Stock Valuation:{" "}
              <strong className="text-[#0D9488]">
                {formatINR(data.summary.inventoryMetrics.stockValuationTotal)}
              </strong>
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
                  <th className="py-2.5 px-3">SKU & Description</th>
                  <th className="py-2.5 px-3">HSN/SAC</th>
                  <th className="py-2.5 px-3 text-right">GST %</th>
                  <th className="py-2.5 px-3 text-right">Opening</th>
                  <th className="py-2.5 px-3 text-right">Inward</th>
                  <th className="py-2.5 px-3 text-right">Outward</th>
                  <th className="py-2.5 px-3 text-right">Closing Stock</th>
                  <th className="py-2.5 px-3 text-right">Unit Rate (₹)</th>
                  <th className="py-2.5 px-3 text-right">Valuation (₹)</th>
                  <th className="py-2.5 px-3 text-center">Quick Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70 font-mono-num">
                {filteredStock.map((item) => {
                  const isLow =
                    item.itemType === "Goods" &&
                    item.closingQty <= item.reorderLevel;
                  const val = item.closingQty * item.unitPrice;
                  return (
                    <tr key={item.id}>
                      <td className="py-2.5 px-3 font-sans">
                        <div className="font-semibold flex items-center gap-1.5">
                          <span>{item.name}</span>
                          {isLow && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] bg-[#FEE2E2] text-[#B91C1C] font-mono-num font-bold">
                              <AlertTriangle className="w-3 h-3" />
                              Reorder
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-400">
                          {item.sku} · {item.itemType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0D9488]">
                        {item.hsnSac}
                      </td>
                      <td className="py-2.5 px-3 text-right">{item.gstRate}%</td>
                      <td className="py-2.5 px-3 text-right">
                        {item.openingQty} {item.uom}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#15803D]">
                        +{item.inwardQty}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#D97706]">
                        -{item.outwardQty}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-bold ${
                          isLow ? "text-[#DC2626]" : ""
                        }`}
                      >
                        {item.closingQty} {item.uom}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {formatINR(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold">
                        {item.itemType === "Goods" ? formatINR(val, 0) : "Service"}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {item.itemType === "Goods" && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() =>
                                handleAdjustStock(item.id, "inward", 10)
                              }
                              title="Add +10 Inward Stock"
                              className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[11px] font-bold hover:bg-green-200 cursor-pointer"
                            >
                              <ArrowUpCircle className="w-3 h-3 inline mr-0.5" />
                              +10
                            </button>
                            <button
                              onClick={() =>
                                handleAdjustStock(item.id, "outward", 5)
                              }
                              title="Issue -5 Outward Stock"
                              className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] text-[11px] font-bold hover:bg-amber-200 cursor-pointer"
                            >
                              <ArrowDownCircle className="w-3 h-3 inline mr-0.5" />
                              -5
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* PARTY & VENDOR GSTIN MASTER DIRECTORY */
        <div className={`rounded-md border p-4 space-y-4 ${cardBg}`}>
          {showAddParty && (
            <form
              onSubmit={handleCreateParty}
              className="p-4 rounded-md border border-[#1E3A8A] bg-[#1E3A8A]/5 space-y-3"
            >
              <div className="text-xs font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-sky-400">
                Register New B2B Customer / Vendor GSTIN Master
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Legal / Trade Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Mahindra CIE Automotive Ltd"
                    value={partyName}
                    onChange={(e) => setPartyName(e.target.value)}
                    className={`w-full h-9 px-2.5 rounded border text-xs ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    15-Char GSTIN *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={partyGstin}
                    onChange={(e) => setPartyGstin(e.target.value.toUpperCase())}
                    className={`w-full h-9 px-2.5 rounded border text-xs font-mono-num uppercase ${inputBg}`}
                  />
                  <div className="text-[10px] font-mono-num text-[#15803D] mt-0.5">
                    {gstinCheck.message}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Party Type & Opening Bal (₹)
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={partyType}
                      onChange={(e) => setPartyType(e.target.value)}
                      className={`w-1/2 h-9 px-2 rounded border text-xs ${inputBg}`}
                    >
                      <option value="Customer">Customer</option>
                      <option value="Vendor">Vendor</option>
                      <option value="Both">Both</option>
                    </select>
                    <input
                      type="number"
                      value={openingBalance}
                      onChange={(e) => setOpeningBalance(Number(e.target.value))}
                      className={`w-1/2 h-9 px-2 rounded border text-xs font-mono-num ${inputBg}`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">
                    Registered Principal Address
                  </label>
                  <input
                    type="text"
                    value={partyAddress}
                    onChange={(e) => setPartyAddress(e.target.value)}
                    placeholder="Industrial Area, City, State"
                    className={`w-full h-9 px-2.5 rounded border text-xs ${inputBg}`}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddParty(false)}
                  className="px-3 py-1.5 rounded border text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded bg-[#1E3A8A] text-white text-xs font-semibold cursor-pointer"
                >
                  Register Party Master
                </button>
              </div>
            </form>
          )}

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
                  <th className="py-2.5 px-3">Party Name & Address</th>
                  <th className="py-2.5 px-3">15-Char GSTIN</th>
                  <th className="py-2.5 px-3">State & Supply Type</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-right">Opening Balance</th>
                  <th className="py-2.5 px-3">GSTN Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700/70">
                {data.parties.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{p.name}</div>
                      <div className="text-[11px] text-slate-400">{p.address}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono-num font-bold text-[#1E3A8A] dark:text-[#38BDF8]">
                      {p.gstin}
                    </td>
                    <td className="py-2.5 px-3 font-mono-num text-[11px]">
                      <div>
                        {p.stateCode} - {p.stateName}
                      </div>
                      <div className="text-slate-400">
                        {p.stateCode === "27"
                          ? "Intra-State (CGST+SGST)"
                          : "Inter-State (IGST)"}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono-num text-[11px] px-2 py-0.5 rounded bg-slate-500/10 font-semibold">
                        {p.partyType}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                      {formatINR(p.openingBalance)}{" "}
                      <span className="text-[#0D9488]">{p.balanceType}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-semibold">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Active Verified</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
