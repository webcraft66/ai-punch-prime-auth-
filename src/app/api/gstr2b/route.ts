import { requireUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { gstr2bRecords, vouchers, voucherItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  COMPANY_PROFILE,
  financialYearOf,
  INDIAN_STATES,
  returnPeriodOf,
} from "@/lib/gst-engine";
import { ensureDatabaseSeeded } from "@/lib/seed";
import { PostingError, postVoucherLedger } from "@/lib/posting";

const norm = (s: string) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const r2 = (n: number) => Number(n.toFixed(2));
const num = (v: unknown) => Number(v) || 0;

/** dd-mm-yyyy (GST portal) -> yyyy-mm-dd */
function portalDate(d: string): string {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : new Date().toISOString().slice(0, 10);
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const { id, action, itcAction, remarks } = await req.json();
    if (!id) return NextResponse.json({ error: "Record ID required" }, { status: 400 });

    const [record] = await db.select().from(gstr2bRecords).where(eq(gstr2bRecords.id, Number(id)));
    if (!record) return NextResponse.json({ error: "GSTR-2B record not found" }, { status: 404 });

    if (action === "auto_punch_to_books") {
      if (record.booksVoucherId) {
        return NextResponse.json({ error: "This invoice is already in the books" }, { status: 409 });
      }
      if (record.portalTaxableValue <= 0) {
        return NextResponse.json({ error: "No portal data in this record" }, { status: 400 });
      }
      const posCode = record.stateCode || COMPANY_PROFILE.stateCode;
      const totalAmount = r2(record.portalTaxableValue + record.portalTotalTax);
      const supplyType = posCode === COMPANY_PROFILE.stateCode ? "Intra-State" : "Inter-State";

      const result = await db.transaction(async (tx) => {
        const [v] = await tx
          .insert(vouchers)
          .values({
            voucherNo: record.portalInvoiceNo,
            voucherType: "Purchase",
            voucherDate: record.portalInvoiceDate,
            financialYear: financialYearOf(record.portalInvoiceDate),
            partyId: null,
            partyName: record.supplierName,
            partyGstin: record.supplierGstin,
            placeOfSupplyCode: posCode,
            placeOfSupplyState: INDIAN_STATES[posCode] || "",
            supplyType,
            invoiceCategory: "B2B",
            reverseCharge: false,
            taxableValue: record.portalTaxableValue,
            cgstAmount: record.portalCgst,
            sgstAmount: record.portalSgst,
            igstAmount: record.portalIgst,
            cessAmount: 0,
            roundOff: 0,
            totalAmount,
            narration: `Auto-posted from GSTR-2B invoice ${record.portalInvoiceNo} (line items are not in the portal JSON; edit to add details)`,
            aiPunched: false,
            aiConfidence: 0,
            irnStatus: "Not Applicable",
            status: "Posted",
          })
          .returning();

        const rate = (amt: number) =>
          record.portalTaxableValue > 0 ? r2((amt / record.portalTaxableValue) * 100) : 0;
        await tx.insert(voucherItems).values({
          voucherId: v.id,
          inventoryItemId: null,
          itemName: `Supply from ${record.supplierName} (per GSTR-2B)`,
          hsnSac: "",
          qty: 1,
          uom: "NOS",
          rate: record.portalTaxableValue,
          discountPercent: 0,
          taxableAmount: record.portalTaxableValue,
          gstRate: rate(record.portalCgst + record.portalSgst + record.portalIgst),
          cgstRate: rate(record.portalCgst),
          cgstAmount: record.portalCgst,
          sgstRate: rate(record.portalSgst),
          sgstAmount: record.portalSgst,
          igstRate: rate(record.portalIgst),
          igstAmount: record.portalIgst,
          totalAmount,
        });

        await postVoucherLedger(tx, v, 1);

        const [updated] = await tx
          .update(gstr2bRecords)
          .set({
            booksVoucherId: v.id,
            booksInvoiceNo: record.portalInvoiceNo,
            booksTaxableValue: record.portalTaxableValue,
            booksIgst: record.portalIgst,
            booksCgst: record.portalCgst,
            booksSgst: record.portalSgst,
            booksTotalTax: record.portalTotalTax,
            taxDifference: 0,
            matchStatus: "Exact Match",
            itcAction: "Accepted",
            remarks: "Posted to books from portal data",
            updatedAt: new Date(),
          })
          .where(eq(gstr2bRecords.id, record.id))
          .returning();
        return { v, updated };
      });

      return NextResponse.json({
        record: result.updated,
        voucher: result.v,
        message: `${record.portalInvoiceNo} posted to books`,
      });
    }

    if (action === "resolve_mismatch") {
      // ITC can only be claimed up to the LOWER of books vs portal; we do not rewrite books numbers.
      const claimable = Math.min(record.booksTotalTax, record.portalTotalTax);
      const [updated] = await db
        .update(gstr2bRecords)
        .set({
          itcAction: "Accepted",
          remarks: `ITC accepted — claimable tax ₹${claimable.toFixed(2)} (the lower of the books and portal values). Resolve the difference with the supplier or a debit/credit note.`,
          updatedAt: new Date(),
        })
        .where(eq(gstr2bRecords.id, record.id))
        .returning();
      return NextResponse.json({
        record: updated,
        message: `Mismatch ke liye ITC ₹${claimable.toFixed(2)} tak accept kiya`,
      });
    }

    const [updated] = await db
      .update(gstr2bRecords)
      .set({
        itcAction: itcAction || record.itcAction,
        remarks: remarks !== undefined ? String(remarks) : record.remarks,
        updatedAt: new Date(),
      })
      .where(eq(gstr2bRecords.id, record.id))
      .returning();
    return NextResponse.json({ record: updated, message: `ITC status: ${itcAction}` });
  } catch (error) {
    if (error instanceof PostingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error in PATCH /api/gstr2b:", error);
    return NextResponse.json({ error: "Failed to update GSTR-2B record" }, { status: 500 });
  }
}

interface PortalInv {
  inum: string;
  dt: string;
  itcavl?: string;
  items?: { txval?: number; igst?: number; cgst?: number; sgst?: number }[];
  // some exports are flat
  txval?: number;
  igst?: number;
  cgst?: number;
  sgst?: number;
  pos?: string;
}
interface PortalSupplier {
  ctin: string;
  trdnm?: string;
  inv?: PortalInv[];
}

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const body = await req.json();

    if (body.action === "sync_gstn_2b") {
      return NextResponse.json(
        {
          error:
            "Live GST portal sync needs a GSP API. For now, download the GSTR-2B JSON from the GST portal and use 'Import GSTR-2B JSON'.",
        },
        { status: 501 }
      );
    }

    if (body.action !== "import_2b_json") {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const root = body.json?.data ?? body.json ?? {};
    const suppliers: PortalSupplier[] = root?.docdata?.b2b ?? root?.b2b ?? [];
    if (!Array.isArray(suppliers) || !suppliers.length) {
      return NextResponse.json(
        { error: "No b2b invoices found in the JSON. Use the original GSTR-2B JSON file." },
        { status: 400 }
      );
    }

    const summary = { added: 0, matched: 0, mismatched: 0, missingInBooks: 0, duplicates: 0 };

    await db.transaction(async (tx) => {
      const purchases = await tx.select().from(vouchers).where(eq(vouchers.voucherType, "Purchase"));
      const existing = await tx.select().from(gstr2bRecords);

      for (const s of suppliers) {
        for (const inv of s.inv ?? []) {
          const gstin = String(s.ctin || "").toUpperCase();
          const invNorm = norm(inv.inum);
          const date = portalDate(inv.dt);

          const lines = inv.items?.length ? inv.items : [inv];
          const pTax = r2(lines.reduce((a, l) => a + num(l.txval), 0));
          const pIgst = r2(lines.reduce((a, l) => a + num(l.igst), 0));
          const pCgst = r2(lines.reduce((a, l) => a + num(l.cgst), 0));
          const pSgst = r2(lines.reduce((a, l) => a + num(l.sgst), 0));
          const pTotal = r2(pIgst + pCgst + pSgst);

          if (existing.some((r) => r.supplierGstin === gstin && norm(r.portalInvoiceNo) === invNorm)) {
            summary.duplicates++;
            continue;
          }

          const book = purchases.find(
            (p) => p.partyGstin === gstin && norm(p.voucherNo) === invNorm
          );

          const base = {
            supplierName: s.trdnm || gstin,
            supplierGstin: gstin,
            stateCode: gstin.slice(0, 2),
            portalInvoiceNo: inv.inum,
            portalInvoiceDate: date,
            returnPeriod: String(root?.rtnprd || returnPeriodOf(date)),
            portalTaxableValue: pTax,
            portalIgst: pIgst,
            portalCgst: pCgst,
            portalSgst: pSgst,
            portalTotalTax: pTotal,
            itcEligibility: inv.itcavl === "N" ? "Ineligible Sec 17(5)" : "Eligible",
          };

          if (!book) {
            await tx.insert(gstr2bRecords).values({
              ...base,
              booksVoucherId: null,
              booksInvoiceNo: null,
              booksTaxableValue: 0,
              booksIgst: 0,
              booksCgst: 0,
              booksSgst: 0,
              booksTotalTax: 0,
              taxDifference: pTotal,
              matchStatus: "Missing in Books",
              itcAction: "Pending",
              remarks: "In portal but not found in books",
            });
            summary.missingInBooks++;
            summary.added++;
            continue;
          }

          const bTotal = r2(book.cgstAmount + book.sgstAmount + book.igstAmount);
          const exact = Math.abs(bTotal - pTotal) <= 1 && Math.abs(book.taxableValue - pTax) <= 1;
          const values = {
            ...base,
            booksVoucherId: book.id,
            booksInvoiceNo: book.voucherNo,
            booksTaxableValue: book.taxableValue,
            booksIgst: book.igstAmount,
            booksCgst: book.cgstAmount,
            booksSgst: book.sgstAmount,
            booksTotalTax: bTotal,
            taxDifference: r2(bTotal - pTotal),
            matchStatus: exact ? "Exact Match" : "Value Mismatch",
            itcAction: exact ? "Accepted" : "Pending",
            remarks: exact
              ? "Matched with GSTR-2B"
              : `Difference ₹${r2(bTotal - pTotal)} (books − portal)`,
            updatedAt: new Date(),
          };

          // reuse the books-only row created at purchase time, if any
          const placeholder = existing.find(
            (r) => r.booksVoucherId === book.id && (r.portalInvoiceNo === "—" || r.portalTotalTax === 0)
          );
          if (placeholder) {
            await tx.update(gstr2bRecords).set(values).where(eq(gstr2bRecords.id, placeholder.id));
          } else {
            await tx.insert(gstr2bRecords).values(values);
          }
          if (exact) summary.matched++;
          else summary.mismatched++;
          summary.added++;
        }
      }
    });

    return NextResponse.json({
      summary,
      message: `Imported: ${summary.added} invoices (${summary.matched} match, ${summary.mismatched} mismatch, ${summary.missingInBooks} missing in books, ${summary.duplicates} duplicates skipped)`,
    });
  } catch (error) {
    console.error("Error in POST /api/gstr2b:", error);
    return NextResponse.json({ error: "GSTR-2B import fail hua" }, { status: 500 });
  }
}
