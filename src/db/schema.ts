import {
  pgTable,
  serial,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";

export const parties = pgTable("parties", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  gstin: text("gstin").notNull(),
  stateCode: text("state_code").notNull(),
  stateName: text("state_name").notNull(),
  partyType: text("party_type").notNull(), // 'Customer' | 'Vendor' | 'Both'
  address: text("address").notNull(),
  email: text("email"),
  phone: text("phone"),
  openingBalance: doublePrecision("opening_balance").notNull().default(0),
  balanceType: text("balance_type").notNull().default("Dr"), // 'Dr' | 'Cr'
  isVerified: boolean("is_verified").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const inventoryItems = pgTable("inventory_items", {
  id: serial("id").primaryKey(),
  sku: text("sku").notNull(),
  name: text("name").notNull(),
  hsnSac: text("hsn_sac").notNull(),
  itemType: text("item_type").notNull().default("Goods"), // 'Goods' | 'Services'
  uom: text("uom").notNull().default("NOS"), // 'NOS' | 'KGS' | 'MTR' | 'SET' | 'HRS'
  gstRate: doublePrecision("gst_rate").notNull().default(18),
  openingQty: doublePrecision("opening_qty").notNull().default(0),
  inwardQty: doublePrecision("inward_qty").notNull().default(0),
  outwardQty: doublePrecision("outward_qty").notNull().default(0),
  closingQty: doublePrecision("closing_qty").notNull().default(0),
  reorderLevel: doublePrecision("reorder_level").notNull().default(10),
  unitPrice: doublePrecision("unit_price").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const vouchers = pgTable("vouchers", {
  id: serial("id").primaryKey(),
  voucherNo: text("voucher_no").notNull(),
  voucherType: text("voucher_type").notNull(), // 'Sales' | 'Purchase' | 'Receipt' | 'Payment' | 'Contra' | 'Journal'
  voucherDate: text("voucher_date").notNull(), // YYYY-MM-DD
  financialYear: text("financial_year").notNull().default("FY 2025-26"),
  partyId: integer("party_id"),
  partyName: text("party_name").notNull(),
  partyGstin: text("party_gstin").notNull(),
  placeOfSupplyCode: text("place_of_supply_code").notNull(),
  placeOfSupplyState: text("place_of_supply_state").notNull(),
  supplyType: text("supply_type").notNull(), // 'Intra-State' | 'Inter-State'
  invoiceCategory: text("invoice_category").notNull().default("B2B"), // 'B2B' | 'B2CL' | 'B2CS' | 'Export'
  reverseCharge: boolean("reverse_charge").notNull().default(false),
  taxableValue: doublePrecision("taxable_value").notNull().default(0),
  cgstAmount: doublePrecision("cgst_amount").notNull().default(0),
  sgstAmount: doublePrecision("sgst_amount").notNull().default(0),
  igstAmount: doublePrecision("igst_amount").notNull().default(0),
  cessAmount: doublePrecision("cess_amount").notNull().default(0),
  roundOff: doublePrecision("round_off").notNull().default(0),
  totalAmount: doublePrecision("total_amount").notNull().default(0),
  narration: text("narration").notNull().default(""),
  aiPunched: boolean("ai_punched").notNull().default(false),
  aiConfidence: doublePrecision("ai_confidence").notNull().default(99.2),
  irnStatus: text("irn_status").notNull().default("Pending"), // 'Generated' | 'Pending' | 'Not Applicable'
  irnHash: text("irn_hash"),
  ackNo: text("ack_no"),
  ackDate: text("ack_date"),
  ewayBillNo: text("eway_bill_no"),
  vehicleNo: text("vehicle_no"),
  transporterName: text("transporter_name"),
  status: text("status").notNull().default("Posted"), // 'Posted' | 'Draft' | 'Verified'
  drLedger: text("dr_ledger"), // Journal / Contra only
  crLedger: text("cr_ledger"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const voucherItems = pgTable("voucher_items", {
  id: serial("id").primaryKey(),
  voucherId: integer("voucher_id").notNull(),
  inventoryItemId: integer("inventory_item_id"),
  itemName: text("item_name").notNull(),
  hsnSac: text("hsn_sac").notNull(),
  qty: doublePrecision("qty").notNull().default(1),
  uom: text("uom").notNull().default("NOS"),
  rate: doublePrecision("rate").notNull().default(0),
  discountPercent: doublePrecision("discount_percent").notNull().default(0),
  taxableAmount: doublePrecision("taxable_amount").notNull().default(0),
  gstRate: doublePrecision("gst_rate").notNull().default(18),
  cgstRate: doublePrecision("cgst_rate").notNull().default(9),
  cgstAmount: doublePrecision("cgst_amount").notNull().default(0),
  sgstRate: doublePrecision("sgst_rate").notNull().default(9),
  sgstAmount: doublePrecision("sgst_amount").notNull().default(0),
  igstRate: doublePrecision("igst_rate").notNull().default(0),
  igstAmount: doublePrecision("igst_amount").notNull().default(0),
  totalAmount: doublePrecision("total_amount").notNull().default(0),
});

export const gstr2bRecords = pgTable("gstr2b_records", {
  id: serial("id").primaryKey(),
  supplierName: text("supplier_name").notNull(),
  supplierGstin: text("supplier_gstin").notNull(),
  stateCode: text("state_code").notNull(),
  portalInvoiceNo: text("portal_invoice_no").notNull(),
  portalInvoiceDate: text("portal_invoice_date").notNull(),
  returnPeriod: text("return_period").notNull().default("022026"),
  booksVoucherId: integer("books_voucher_id"),
  booksInvoiceNo: text("books_invoice_no"),
  portalTaxableValue: doublePrecision("portal_taxable_value").notNull().default(0),
  booksTaxableValue: doublePrecision("books_taxable_value").notNull().default(0),
  portalIgst: doublePrecision("portal_igst").notNull().default(0),
  portalCgst: doublePrecision("portal_cgst").notNull().default(0),
  portalSgst: doublePrecision("portal_sgst").notNull().default(0),
  booksIgst: doublePrecision("books_igst").notNull().default(0),
  booksCgst: doublePrecision("books_cgst").notNull().default(0),
  booksSgst: doublePrecision("books_sgst").notNull().default(0),
  portalTotalTax: doublePrecision("portal_total_tax").notNull().default(0),
  booksTotalTax: doublePrecision("books_total_tax").notNull().default(0),
  taxDifference: doublePrecision("tax_difference").notNull().default(0),
  matchStatus: text("match_status").notNull(), // 'Exact Match' | 'Value Mismatch' | 'Missing in GSTR-2B' | 'Missing in Books'
  itcAction: text("itc_action").notNull().default("Pending"), // 'Accepted' | 'Flagged' | 'Deferred' | 'Pending'
  itcEligibility: text("itc_eligibility").notNull().default("Eligible"), // 'Eligible' | 'Ineligible Sec 17(5)'
  remarks: text("remarks").notNull().default(""),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const ledgerAccounts = pgTable("ledger_accounts", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  accountGroup: text("account_group").notNull(),
  gstin: text("gstin"),
  debitTotal: doublePrecision("debit_total").notNull().default(0),
  creditTotal: doublePrecision("credit_total").notNull().default(0),
  closingBalance: doublePrecision("closing_balance").notNull().default(0),
  balanceType: text("balance_type").notNull().default("Dr"), // 'Dr' | 'Cr'
});
