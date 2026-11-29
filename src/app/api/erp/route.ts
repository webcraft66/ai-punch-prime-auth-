import { requireUser } from "@/lib/auth";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  parties,
  inventoryItems,
  vouchers,
  voucherItems,
  gstr2bRecords,
  ledgerAccounts,
} from "@/db/schema";
import { desc, asc } from "drizzle-orm";
import { ensureDatabaseSeeded } from "@/lib/seed";
import { COMPANY_PROFILE } from "@/lib/gst-engine";

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();

    const [
      allParties,
      allInventory,
      allVouchers,
      allVoucherItems,
      allGstr2b,
      allLedgers,
    ] = await Promise.all([
      db.select().from(parties).orderBy(asc(parties.name)),
      db.select().from(inventoryItems).orderBy(asc(inventoryItems.sku)),
      db.select().from(vouchers).orderBy(desc(vouchers.voucherDate), desc(vouchers.id)),
      db.select().from(voucherItems).orderBy(asc(voucherItems.id)),
      db.select().from(gstr2bRecords).orderBy(asc(gstr2bRecords.id)),
      db.select().from(ledgerAccounts).orderBy(asc(ledgerAccounts.code)),
    ]);

    const itemsByVoucher = new Map<number, typeof allVoucherItems>();
    for (const item of allVoucherItems) {
      const list = itemsByVoucher.get(item.voucherId) || [];
      list.push(item);
      itemsByVoucher.set(item.voucherId, list);
    }

    const enrichedVouchers = allVouchers.map((v) => ({
      ...v,
      items: itemsByVoucher.get(v.id) || [],
    }));

    // Calculate Output GST Liability from Sales Vouchers
    const salesVouchers = allVouchers.filter((v) => v.voucherType === "Sales");
    const purchaseVouchers = allVouchers.filter((v) => v.voucherType === "Purchase");
    const creditNotes = allVouchers.filter((v) => v.voucherType === "Credit Note");
    const debitNotes = allVouchers.filter((v) => v.voucherType === "Debit Note");

    const outputCgst = Number(
      (salesVouchers.reduce((s, v) => s + v.cgstAmount, 0) - creditNotes.reduce((s, v) => s + v.cgstAmount, 0)).toFixed(2)
    );
    const outputSgst = Number(
      (salesVouchers.reduce((s, v) => s + v.sgstAmount, 0) - creditNotes.reduce((s, v) => s + v.sgstAmount, 0)).toFixed(2)
    );
    const outputIgst = Number(
      (salesVouchers.reduce((s, v) => s + v.igstAmount, 0) - creditNotes.reduce((s, v) => s + v.igstAmount, 0)).toFixed(2)
    );
    const totalOutputGst = Number((outputCgst + outputSgst + outputIgst).toFixed(2));

    // Books ITC (everything booked) vs claimable ITC (only what GSTR-2B shows and is accepted)
    const sum = (arr: number[]) => Number(arr.reduce((x, y) => x + y, 0).toFixed(2));
    const inputCgstBooks = sum(purchaseVouchers.map((v) => v.cgstAmount)) - sum(debitNotes.map((v) => v.cgstAmount));
    const inputSgstBooks = sum(purchaseVouchers.map((v) => v.sgstAmount)) - sum(debitNotes.map((v) => v.sgstAmount));
    const inputIgstBooks = sum(purchaseVouchers.map((v) => v.igstAmount)) - sum(debitNotes.map((v) => v.igstAmount));
    const totalItcBooks = Number((inputCgstBooks + inputSgstBooks + inputIgstBooks).toFixed(2));

    const claimable2b = allGstr2b.filter(
      (r) => r.itcAction === "Accepted" && r.itcEligibility === "Eligible"
    );
    const verifiedItcIgst = sum(claimable2b.map((r) => Math.min(r.booksIgst, r.portalIgst || r.booksIgst)));
    const verifiedItcCgst = sum(claimable2b.map((r) => Math.min(r.booksCgst, r.portalCgst || r.booksCgst)));
    const verifiedItcSgst = sum(claimable2b.map((r) => Math.min(r.booksSgst, r.portalSgst || r.booksSgst)));

    // GST set-off order: IGST credit -> IGST, CGST, SGST; CGST credit -> CGST, IGST; SGST credit -> SGST, IGST.
    // CGST credit can never pay SGST and vice-versa.
    let oI = outputIgst, oC = outputCgst, oS = outputSgst;
    let cI = verifiedItcIgst, cC = verifiedItcCgst, cS = verifiedItcSgst;
    const use = (credit: number, liab: number) => {
      const u = Math.min(credit, liab);
      return [credit - u, liab - u] as const;
    };
    [cI, oI] = use(cI, oI);
    [cI, oC] = use(cI, oC);
    [cI, oS] = use(cI, oS);
    [cC, oC] = use(cC, oC);
    [cC, oI] = use(cC, oI);
    [cS, oS] = use(cS, oS);
    [cS, oI] = use(cS, oI);
    const netIgstAfterOwn = Number(oI.toFixed(2));
    const netCgstAfterOwn = Number(oC.toFixed(2));
    const netSgstAfterOwn = Number(oS.toFixed(2));
    const netGstPayable = Number((oI + oC + oS).toFixed(2));
    const itcCarryForward = Number((cI + cC + cS).toFixed(2));

    const totalSalesTaxable = Number(
      (salesVouchers.reduce((s, v) => s + v.taxableValue, 0) - creditNotes.reduce((s, v) => s + v.taxableValue, 0)).toFixed(2)
    );
    const totalSalesInvoiceVal = Number(
      salesVouchers.reduce((s, v) => s + v.totalAmount, 0).toFixed(2)
    );
    const totalPurchaseTaxable = Number(
      purchaseVouchers.reduce((s, v) => s + v.taxableValue, 0).toFixed(2)
    );

    const stockValuationTotal = Number(
      allInventory
        .filter((i) => i.itemType === "Goods")
        .reduce((s, i) => s + i.closingQty * i.unitPrice, 0)
        .toFixed(2)
    );

    const lowStockItems = allInventory.filter(
      (i) => i.itemType === "Goods" && i.closingQty <= i.reorderLevel
    );

    return NextResponse.json({
      company: COMPANY_PROFILE,
      parties: allParties,
      inventory: allInventory,
      vouchers: enrichedVouchers,
      gstr2b: allGstr2b,
      ledgers: allLedgers,
      summary: {
        outputGst: {
          cgst: outputCgst,
          sgst: outputSgst,
          igst: outputIgst,
          total: totalOutputGst,
        },
        inputItc: {
          cgst: inputCgstBooks,
          sgst: inputSgstBooks,
          igst: inputIgstBooks,
          total: totalItcBooks,
          verified2bTotal: Number(
            (verifiedItcIgst + verifiedItcCgst + verifiedItcSgst).toFixed(2)
          ),
          carryForward: itcCarryForward,
        },
        netTaxHead: {
          igst: Number(netIgstAfterOwn.toFixed(2)),
          cgst: Number(netCgstAfterOwn.toFixed(2)),
          sgst: Number(netSgstAfterOwn.toFixed(2)),
          totalNetPayable: netGstPayable,
        },
        revenue: {
          totalSalesTaxable,
          totalSalesInvoiceVal,
          totalPurchaseTaxable,
        },
        inventoryMetrics: {
          stockValuationTotal,
          totalSkus: allInventory.length,
          lowStockCount: lowStockItems.length,
        },
        aiMetrics: {
          aiPunchedCount: allVouchers.filter((v) => v.aiPunched).length,
          totalVouchers: allVouchers.length,
          avgConfidence: (() => {
            const ai = allVouchers.filter((v) => v.aiPunched && v.aiConfidence > 0);
            return ai.length
              ? Number((ai.reduce((a, v) => a + v.aiConfidence, 0) / ai.length).toFixed(1))
              : 0;
          })(),
        },
      },
    });
  } catch (error) {
    console.error("Error in GET /api/erp:", error);
    return NextResponse.json(
      { error: "Failed to load ERP data", details: String(error) },
      { status: 500 }
    );
  }
}
