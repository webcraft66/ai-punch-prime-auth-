import { requireUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { inventoryItems, parties } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { COMPANY_PROFILE, INDIAN_STATES, validateGSTIN } from "@/lib/gst-engine";
import { ensureDatabaseSeeded } from "@/lib/seed";

export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const body = await req.json();

    if (body.entity === "party") {
      const {
        name,
        gstin = "",
        partyType = "Customer",
        address = "",
        email = "",
        phone = "",
        openingBalance = 0,
        balanceType = "Dr",
      } = body;

      if (!String(name || "").trim()) {
        return NextResponse.json({ error: "Party Name is required" }, { status: 400 });
      }

      const check = validateGSTIN(gstin);
      if (gstin && !check.isValid) {
        return NextResponse.json({ error: `GSTIN invalid: ${check.message}` }, { status: 400 });
      }
      if (check.normalized) {
        const dup = await db.select({ id: parties.id }).from(parties).where(eq(parties.gstin, check.normalized));
        if (dup.length) {
          return NextResponse.json({ error: "A party with this GSTIN already exists" }, { status: 409 });
        }
      }
      // unregistered (B2C) party: state must be chosen by the user, else home state
      const stateCode = check.stateCode || String(body.stateCode || COMPANY_PROFILE.stateCode);
      const stateName = INDIAN_STATES[stateCode] || COMPANY_PROFILE.stateName;

      const inserted = await db
        .insert(parties)
        .values({
          name,
          gstin: check.normalized,
          stateCode,
          stateName,
          partyType,
          address: address || stateName,
          email,
          phone,
          openingBalance: Number(openingBalance) || 0,
          balanceType,
          isVerified: check.isValid,
        })
        .returning();

      return NextResponse.json({
        party: inserted[0],
        message: `Registered Party ${name} (${check.normalized})`,
      });
    }

    // Default: Create Inventory Item
    const {
      sku,
      name,
      hsnSac,
      itemType = "Goods",
      uom = "NOS",
      gstRate = 18,
      openingQty = 0,
      reorderLevel = 10,
      unitPrice = 0,
    } = body;

    if (!name || !hsnSac) {
      return NextResponse.json(
        { error: "Item Name and HSN/SAC code are required" },
        { status: 400 }
      );
    }

    const open = Number(openingQty) || 0;
    let finalSku = String(sku || "").trim();
    if (!finalSku) {
      const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(inventoryItems);
      finalSku = `SKU-${String(n + 1).padStart(4, "0")}`;
    }
    const clash = await db.select({ id: inventoryItems.id }).from(inventoryItems).where(eq(inventoryItems.sku, finalSku));
    if (clash.length) {
      return NextResponse.json({ error: `SKU ${finalSku} already exists` }, { status: 409 });
    }
    const inserted = await db
      .insert(inventoryItems)
      .values({
        sku: finalSku,
        name,
        hsnSac,
        itemType,
        uom,
        gstRate: Number(gstRate) || 18,
        openingQty: open,
        inwardQty: 0,
        outwardQty: 0,
        closingQty: open,
        reorderLevel: Number(reorderLevel) || 10,
        unitPrice: Number(unitPrice) || 0,
      })
      .returning();

    return NextResponse.json({
      item: inserted[0],
      message: `Created Stock Item ${name} [HSN ${hsnSac}]`,
    });
  } catch (error) {
    console.error("Error in POST /api/inventory:", error);
    return NextResponse.json(
      { error: "Failed to create record", details: String(error) },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.res;
  try {
    await ensureDatabaseSeeded();
    const body = await req.json();
    const { id, adjustmentType, qty, unitPrice } = body;

    if (!id) {
      return NextResponse.json({ error: "Item ID required" }, { status: 400 });
    }

    const existing = await db
      .select()
      .from(inventoryItems)
      .where(eq(inventoryItems.id, Number(id)));

    if (!existing.length) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const item = existing[0];
    const delta = Math.max(0, Number(qty) || 0);

    let newInward = item.inwardQty;
    let newOutward = item.outwardQty;
    let newClosing = item.closingQty;

    if (adjustmentType === "inward") {
      newInward = Number((item.inwardQty + delta).toFixed(2));
      newClosing = Number((item.closingQty + delta).toFixed(2));
    } else if (adjustmentType === "outward") {
      if (delta > item.closingQty) {
        return NextResponse.json(
          { error: `Insufficient stock: available ${item.closingQty} ${item.uom}, you are trying to remove ${delta}` },
          { status: 409 }
        );
      }
      newOutward = Number((item.outwardQty + delta).toFixed(2));
      newClosing = Number((item.closingQty - delta).toFixed(2));
    }

    const updated = await db
      .update(inventoryItems)
      .set({
        inwardQty: newInward,
        outwardQty: newOutward,
        closingQty: newClosing,
        unitPrice: unitPrice !== undefined ? Number(unitPrice) : item.unitPrice,
      })
      .where(eq(inventoryItems.id, item.id))
      .returning();

    return NextResponse.json({
      item: updated[0],
      message: `Updated stock for ${item.name} (Closing: ${newClosing} ${item.uom})`,
    });
  } catch (error) {
    console.error("Error in PATCH /api/inventory:", error);
    return NextResponse.json(
      { error: "Failed to adjust stock" },
      { status: 500 }
    );
  }
}
