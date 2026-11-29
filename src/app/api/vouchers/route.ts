import { requireUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import {
  vouchers,
  voucherItems,
  inventoryItems,
  gstr2bRecords,
} from "@/db/schema";
import { and, eq } from "drizzle-orm";
import {
  calculateVoucherTotals,
  COMPANY_PROFILE,
  financialYearOf,
  generateIRNHash,
  GST_SLABS,
  INDIAN_STATES,
  LineItemInput,
  returnPeriodOf,
  validateGSTIN,
} from "@/lib/gst-engine";
import { ensureDatabaseSeeded } from "@/lib/seed";
import { moveStock, PostingError, postVoucherLedger } from "@/lib/posting";

const POSTABLE = ["Sales", "Purchase", "Credit Note", "Debit Note", "Receipt", "Payment", "Journal", "Contra"];
const ITEM_VOUCHERS = ["Sales", "Purchase", "Credit Note", "Debit Note"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type InvRow = typeof inventoryItems.$inferSelect;

function matchInventory(all: InvRow[], line: LineItemInput): InvRow | null {
  if (line.inventoryItemId) {
    const byId = all.find((i) => i.id === Number(line.inventoryItemId));
    if (byId) return byId;
  }
  const byName = all.find(
    (i) => i.name.toLowerCase() === String(line.itemName).toLowerCase()
  );
  if (byName) return byName;
  // HSN is shared by many SKUs, so only trust it when it points to exactly one item.
  const byHsn = all.filter((i) => i.hsnSac === line.hsnSac);
  return byHsn.length === 1 ? byHsn[0] : null;
}

/** Simulated e-invoice reference. Real IRN needs NIC IRP / GSP API credentials. */
function simulatedIrn(gstin: string, voucherNo: string, date: string) {
  return {
    irnHash: generateIRNHash(gstin, voucherNo, date),
    ackNo: "SIMULATED",
    ackDate: new Date().toISOString().slice(0, 19).replace("T", " "),
  };
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const body = await req.json();

    const voucherNo = String(body.voucherNo || "").trim();
    const isLedgerEntry = body.voucherType === "Journal" || body.voucherType === "Contra";
    const partyName = String(body.partyName || "").trim() || (isLedgerEntry ? "Internal entry" : "");
    const drLedger = body.drLedger ? String(body.drLedger) : null;
    const crLedger = body.crLedger ? String(body.crLedger) : null;
    const voucherType = String(body.voucherType || "Purchase");
    const voucherDate = String(body.voucherDate || new Date().toISOString().slice(0, 10));
    const partyGstin = String(body.partyGstin || "").trim().toUpperCase();
    const reverseCharge = Boolean(body.reverseCharge);
    const narration = String(body.narration || "");
    const aiPunched = Boolean(body.aiPunched);
    const aiConfidence = Number(body.aiConfidence) || 0;
    const generateIrnNow = Boolean(body.generateIrnNow);
    const allowNegativeStock = Boolean(body.allowNegativeStock);
    const partyId = body.partyId ? Number(body.partyId) : null;
    const manualAmount = Number(body.manualAmount) || 0;
    const items: LineItemInput[] = Array.isArray(body.items) ? body.items : [];

    if (!partyName || !voucherNo) {
      return NextResponse.json(
        { error: "Party Name and Voucher Number are required" },
        { status: 400 }
      );
    }
    if (!POSTABLE.includes(voucherType)) {
      return NextResponse.json(
        {
          error: `${voucherType} voucher is not supported.`,
        },
        { status: 400 }
      );
    }
    if (!DATE_RE.test(voucherDate)) {
      return NextResponse.json({ error: "Enter the date in YYYY-MM-DD format" }, { status: 400 });
    }
    if (partyGstin && !validateGSTIN(partyGstin).isValid) {
      return NextResponse.json(
        { error: `GSTIN invalid: ${validateGSTIN(partyGstin).message}` },
        { status: 400 }
      );
    }

    const isItemVoucher = ITEM_VOUCHERS.includes(voucherType);
    if (isItemVoucher) {
      if (!items.length) {
        return NextResponse.json({ error: "At least one line item is required" }, { status: 400 });
      }
      for (const [i, it] of items.entries()) {
        if (!(Number(it.qty) > 0) || !(Number(it.rate) >= 0)) {
          return NextResponse.json(
            { error: `Line ${i + 1}: qty > 0 aur rate >= 0 hona chahiye` },
            { status: 400 }
          );
        }
        if (!(GST_SLABS as readonly number[]).includes(Number(it.gstRate))) {
          return NextResponse.json(
            { error: `Line ${i + 1}: GST rate ${it.gstRate}% is not a valid slab` },
            { status: 400 }
          );
        }
      }
    } else if (!(manualAmount > 0)) {
      return NextResponse.json({ error: "Amount must be greater than 0" }, { status: 400 });
    }

    const posCode = (
      String(body.placeOfSupplyCode || "") ||
      partyGstin.slice(0, 2) ||
      COMPANY_PROFILE.stateCode
    ).padStart(2, "0");
    if (!INDIAN_STATES[posCode]) {
      return NextResponse.json({ error: `State code ${posCode} is not valid` }, { status: 400 });
    }
    const posState = INDIAN_STATES[posCode];

    const computed = isItemVoucher
      ? calculateVoucherTotals(items, posCode)
      : {
          items: [] as ReturnType<typeof calculateVoucherTotals>["items"],
          supplyType: (posCode === COMPANY_PROFILE.stateCode
            ? "Intra-State"
            : "Inter-State") as "Intra-State" | "Inter-State",
          taxableValue: manualAmount,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalTax: 0,
          roundOff: 0,
          totalAmount: manualAmount,
        };

    // IRN is raised by the SUPPLIER, so only our Sales invoices can have one — and only on request.
    const wantsIrn = voucherType === "Sales" && generateIrnNow;
    const irn = wantsIrn ? simulatedIrn(COMPANY_PROFILE.gstin, voucherNo, voucherDate) : null;

    const created = await db.transaction(async (tx) => {
      const dup = await tx
        .select({ id: vouchers.id })
        .from(vouchers)
        .where(
          voucherType === "Purchase"
            ? and(
                eq(vouchers.voucherType, voucherType),
                eq(vouchers.voucherNo, voucherNo),
                eq(vouchers.partyGstin, partyGstin)
              )
            : and(eq(vouchers.voucherType, voucherType), eq(vouchers.voucherNo, voucherNo))
        );
      if (dup.length) {
        throw new PostingError(`${voucherType} voucher "${voucherNo}" already exists`, 409);
      }

      const [v] = await tx
        .insert(vouchers)
        .values({
          voucherNo,
          voucherType,
          voucherDate,
          financialYear: financialYearOf(voucherDate),
          partyId,
          partyName,
          partyGstin,
          placeOfSupplyCode: posCode,
          placeOfSupplyState: posState,
          supplyType: computed.supplyType,
          invoiceCategory:
            voucherType === "Credit Note" ? (partyGstin ? "CDNR" : "CDNUR") : partyGstin ? "B2B" : "B2CS",
          reverseCharge,
          taxableValue: computed.taxableValue,
          cgstAmount: computed.cgstAmount,
          sgstAmount: computed.sgstAmount,
          igstAmount: computed.igstAmount,
          cessAmount: 0,
          roundOff: computed.roundOff,
          totalAmount: computed.totalAmount,
          narration:
            narration ||
            `${aiPunched ? "AI Punched" : "Posted"} ${voucherType} Voucher #${voucherNo}`,
          aiPunched,
          aiConfidence,
          irnStatus: !isItemVoucher || voucherType === "Purchase"
            ? "Not Applicable"
            : irn
              ? "Generated"
              : "Pending",
          irnHash: irn?.irnHash ?? null,
          ackNo: irn?.ackNo ?? null,
          ackDate: irn?.ackDate ?? null,
          ewayBillNo: null,
          vehicleNo: body.vehicleNo ? String(body.vehicleNo) : null,
          transporterName: body.transporterName ? String(body.transporterName) : null,
          status: "Posted",
          drLedger: isLedgerEntry ? drLedger : null,
          crLedger: isLedgerEntry ? crLedger : null,
        })
        .returning();

      const allInv = await tx.select().from(inventoryItems);
      for (const line of computed.items) {
        const inv = matchInventory(allInv, line);
        await tx.insert(voucherItems).values({
          voucherId: v.id,
          inventoryItemId: inv ? inv.id : null,
          itemName: line.itemName,
          hsnSac: line.hsnSac,
          qty: line.qty,
          uom: line.uom || "NOS",
          rate: line.rate,
          discountPercent: line.discountPercent,
          taxableAmount: line.taxableAmount,
          gstRate: line.gstRate,
          cgstRate: line.cgstRate,
          cgstAmount: line.cgstAmount,
          sgstRate: line.sgstRate,
          sgstAmount: line.sgstAmount,
          igstRate: line.igstRate,
          igstAmount: line.igstAmount,
          totalAmount: line.totalAmount,
        });
        if (inv && inv.itemType === "Goods") {
          await moveStock(tx, {
            inventoryItemId: inv.id,
            qty: line.qty,
            voucherType,
            sign: 1,
            allowNegative: allowNegativeStock,
          });
        }
      }

      await postVoucherLedger(tx, v, 1);

      if (voucherType === "Purchase") {
        // Honest reconciliation: nothing is "matched" until real GSTR-2B data is imported.
        await tx.insert(gstr2bRecords).values({
          supplierName: partyName,
          supplierGstin: partyGstin,
          stateCode: posCode,
          portalInvoiceNo: "—",
          portalInvoiceDate: voucherDate,
          returnPeriod: returnPeriodOf(voucherDate),
          booksVoucherId: v.id,
          booksInvoiceNo: voucherNo,
          portalTaxableValue: 0,
          booksTaxableValue: computed.taxableValue,
          portalIgst: 0,
          portalCgst: 0,
          portalSgst: 0,
          booksIgst: computed.igstAmount,
          booksCgst: computed.cgstAmount,
          booksSgst: computed.sgstAmount,
          portalTotalTax: 0,
          booksTotalTax: computed.totalTax,
          taxDifference: -computed.totalTax,
          matchStatus: "Missing in GSTR-2B",
          itcAction: "Pending",
          itcEligibility: "Eligible",
          remarks: "Entry recorded in books. Matching with GSTR-2B is pending",
        });
      }
      return v;
    });

    return NextResponse.json({
      voucher: created,
      message: `${voucherType} Voucher ${voucherNo} committed successfully.`,
    });
  } catch (error) {
    if (error instanceof PostingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error in POST /api/vouchers:", error);
    return NextResponse.json({ error: "Failed to save voucher" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const { id, action, vehicleNo, transporterName } = await req.json();
    if (!id) return NextResponse.json({ error: "Voucher ID required" }, { status: 400 });

    const [v] = await db.select().from(vouchers).where(eq(vouchers.id, Number(id)));
    if (!v) return NextResponse.json({ error: "Voucher not found" }, { status: 404 });

    if (action === "generate_irn") {
      if (v.voucherType !== "Sales") {
        return NextResponse.json(
          { error: "IRN is generated only for Sales invoices. For purchases, the supplier generates the IRN." },
          { status: 400 }
        );
      }
      const irn = simulatedIrn(COMPANY_PROFILE.gstin, v.voucherNo, v.voucherDate);
      const [updated] = await db
        .update(vouchers)
        .set({
          irnStatus: "Generated",
          ...irn,
          vehicleNo: vehicleNo || v.vehicleNo,
          transporterName: transporterName || v.transporterName,
          status: "Verified",
        })
        .where(eq(vouchers.id, v.id))
        .returning();
      return NextResponse.json({
        voucher: updated,
        message:
          "Simulated IRN reference bana (demo). Asli IRN ke liye GSP/IRP API connect karni padegi.",
      });
    }
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    console.error("Error in PATCH /api/vouchers:", error);
    return NextResponse.json({ error: "Failed to update voucher" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    await db.transaction(async (tx) => {
      const [v] = await tx.select().from(vouchers).where(eq(vouchers.id, id));
      if (!v) throw new PostingError("Voucher not found", 404);
      const lines = await tx.select().from(voucherItems).where(eq(voucherItems.voucherId, id));

      // reverse stock
      for (const l of lines) {
        if (l.inventoryItemId) {
          await moveStock(tx, {
            inventoryItemId: l.inventoryItemId,
            qty: l.qty,
            voucherType: v.voucherType,
            sign: -1,
          });
        }
      }
      // reverse ledger
      if (POSTABLE.includes(v.voucherType)) await postVoucherLedger(tx, v, -1);

      // GSTR-2B rows: keep real portal data, drop books-only rows
      const links = await tx.select().from(gstr2bRecords).where(eq(gstr2bRecords.booksVoucherId, id));
      for (const r of links) {
        if (r.portalTotalTax > 0 || r.portalTaxableValue > 0) {
          await tx
            .update(gstr2bRecords)
            .set({
              booksVoucherId: null,
              booksInvoiceNo: null,
              booksTaxableValue: 0,
              booksIgst: 0,
              booksCgst: 0,
              booksSgst: 0,
              booksTotalTax: 0,
              taxDifference: r.portalTotalTax,
              matchStatus: "Missing in Books",
              itcAction: "Pending",
              updatedAt: new Date(),
            })
            .where(eq(gstr2bRecords.id, r.id));
        } else {
          await tx.delete(gstr2bRecords).where(eq(gstr2bRecords.id, r.id));
        }
      }

      await tx.delete(voucherItems).where(eq(voucherItems.voucherId, id));
      await tx.delete(vouchers).where(eq(vouchers.id, id));
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof PostingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error in DELETE /api/vouchers:", error);
    return NextResponse.json({ error: "Failed to delete voucher" }, { status: 500 });
  }
}
