import { sql } from "drizzle-orm";
import { ledgerAccounts, inventoryItems } from "@/db/schema";

// Works with both `db` and a transaction handle.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Tx = any;

export class PostingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const r2 = (n: number) => Number(n.toFixed(2));

/** Atomic ledger update — safe under concurrent requests (no read-modify-write). */
export async function postToLedger(
  tx: Tx,
  code: string,
  addDebit: number,
  addCredit: number
) {
  if (!addDebit && !addCredit) return;
  const d = r2(addDebit);
  const c = r2(addCredit);
  const done = await tx
    .update(ledgerAccounts)
    .set({
      debitTotal: sql`${ledgerAccounts.debitTotal} + ${d}`,
      creditTotal: sql`${ledgerAccounts.creditTotal} + ${c}`,
      closingBalance: sql`ABS(ROUND((${ledgerAccounts.debitTotal} + ${d} - ${ledgerAccounts.creditTotal} - ${c})::numeric, 2))`,
      balanceType: sql`CASE WHEN ${ledgerAccounts.debitTotal} + ${d} - ${ledgerAccounts.creditTotal} - ${c} >= 0 THEN 'Dr' ELSE 'Cr' END`,
    })
    .where(sql`${ledgerAccounts.code} = ${code}`)
    .returning({ id: ledgerAccounts.id });
  if (!done.length) throw new PostingError(`Ledger ${code} not found in the database`, 500);
}

export interface PostableVoucher {
  voucherType: string;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  roundOff: number;
  totalAmount: number;
  drLedger?: string | null; // Journal / Contra
  crLedger?: string | null;
}

/** sign = +1 to post, -1 to reverse (used when a voucher is deleted). */
export async function postVoucherLedger(tx: Tx, v: PostableVoucher, sign: 1 | -1 = 1) {
  // reversal = swap debit and credit
  const post = (code: string, debit: number, credit: number) =>
    postToLedger(tx, code, sign === 1 ? debit : credit, sign === 1 ? credit : debit);

  switch (v.voucherType) {
    case "Sales":
      await post("1101", v.totalAmount, 0);
      await post("3001", 0, r2(v.taxableValue + v.roundOff));
      await post("2101", 0, v.igstAmount);
      await post("2102", 0, v.cgstAmount);
      await post("2103", 0, v.sgstAmount);
      break;
    case "Purchase":
      await post("4001", r2(v.taxableValue + v.roundOff), 0);
      await post("1301", v.igstAmount, 0);
      await post("1302", v.cgstAmount, 0);
      await post("1303", v.sgstAmount, 0);
      await post("2001", 0, v.totalAmount);
      break;
    case "Receipt":
      await post("1001", v.totalAmount, 0);
      await post("1101", 0, v.totalAmount);
      break;
    case "Payment":
      await post("2001", v.totalAmount, 0);
      await post("1001", 0, v.totalAmount);
      break;
    case "Credit Note": // sales return: reverse of a sale
      await post("3001", r2(v.taxableValue + v.roundOff), 0);
      await post("2101", v.igstAmount, 0);
      await post("2102", v.cgstAmount, 0);
      await post("2103", v.sgstAmount, 0);
      await post("1101", 0, v.totalAmount);
      break;
    case "Debit Note": // purchase return: reverse of a purchase
      await post("2001", v.totalAmount, 0);
      await post("4001", 0, r2(v.taxableValue + v.roundOff));
      await post("1301", 0, v.igstAmount);
      await post("1302", 0, v.cgstAmount);
      await post("1303", 0, v.sgstAmount);
      break;
    case "Journal":
    case "Contra":
      if (!v.drLedger || !v.crLedger || v.drLedger === v.crLedger) {
        throw new PostingError("Choose different Debit and Credit ledgers");
      }
      await post(v.drLedger, v.totalAmount, 0);
      await post(v.crLedger, 0, v.totalAmount);
      break;
    default:
      throw new PostingError(
        `${v.voucherType} voucher is not supported yet (cannot post to ledger)`
      );
  }
}

/** Move stock for goods. sign = +1 post, -1 reverse. Blocks negative stock. */
export async function moveStock(
  tx: Tx,
  opts: {
    inventoryItemId: number;
    qty: number;
    voucherType: string;
    sign: 1 | -1;
    allowNegative?: boolean;
  }
) {
  const { inventoryItemId, qty, voucherType, sign, allowNegative } = opts;
  const STOCK_TYPES = ["Purchase", "Sales", "Credit Note", "Debit Note"];
  if (!STOCK_TYPES.includes(voucherType)) return;
  // Purchase and Credit Note (sales return) bring stock in; Sales and Debit Note send it out.
  const inward = (voucherType === "Purchase" || voucherType === "Credit Note") === (sign === 1);
  const delta = inward ? qty : -qty;

  const rows = await tx
    .update(inventoryItems)
    .set({
      inwardQty: inward ? sql`${inventoryItems.inwardQty} + ${qty}` : inventoryItems.inwardQty,
      outwardQty: inward ? inventoryItems.outwardQty : sql`${inventoryItems.outwardQty} + ${qty}`,
      closingQty: sql`${inventoryItems.closingQty} + ${delta}`,
    })
    .where(
      allowNegative || delta >= 0
        ? sql`${inventoryItems.id} = ${inventoryItemId} AND ${inventoryItems.itemType} = 'Goods'`
        : sql`${inventoryItems.id} = ${inventoryItemId} AND ${inventoryItems.itemType} = 'Goods' AND ${inventoryItems.closingQty} + ${delta} >= 0`
    )
    .returning({ id: inventoryItems.id });

  if (!rows.length && !(await isService(tx, inventoryItemId))) {
    throw new PostingError(
      "Insufficient stock: this quantity is not available. Record a purchase/inward entry first.",
      409
    );
  }
}

async function isService(tx: Tx, id: number) {
  const r = await tx
    .select({ t: inventoryItems.itemType })
    .from(inventoryItems)
    .where(sql`${inventoryItems.id} = ${id}`);
  return r.length > 0 && r[0].t !== "Goods";
}
