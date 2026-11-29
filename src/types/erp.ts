export type ModuleKey =
  | "command-center"
  | "ai-punch"
  | "gst-hub"
  | "inventory"
  | "ledger"
  | "reports";

export interface Party {
  id: number;
  name: string;
  gstin: string;
  stateCode: string;
  stateName: string;
  partyType: string;
  address: string;
  email: string | null;
  phone: string | null;
  openingBalance: number;
  balanceType: string;
  isVerified: boolean;
}

export interface InventoryItem {
  id: number;
  sku: string;
  name: string;
  hsnSac: string;
  itemType: string;
  uom: string;
  gstRate: number;
  openingQty: number;
  inwardQty: number;
  outwardQty: number;
  closingQty: number;
  reorderLevel: number;
  unitPrice: number;
}

export interface VoucherItemRecord {
  id: number;
  voucherId: number;
  inventoryItemId: number | null;
  itemName: string;
  hsnSac: string;
  qty: number;
  uom: string;
  rate: number;
  discountPercent: number;
  taxableAmount: number;
  gstRate: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalAmount: number;
}

export interface VoucherRecord {
  id: number;
  voucherNo: string;
  voucherType: string;
  voucherDate: string;
  financialYear: string;
  partyId: number | null;
  partyName: string;
  partyGstin: string;
  placeOfSupplyCode: string;
  placeOfSupplyState: string;
  supplyType: string;
  invoiceCategory: string;
  reverseCharge: boolean;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  roundOff: number;
  totalAmount: number;
  narration: string;
  aiPunched: boolean;
  aiConfidence: number;
  irnStatus: string;
  irnHash: string | null;
  ackNo: string | null;
  ackDate: string | null;
  ewayBillNo: string | null;
  vehicleNo: string | null;
  transporterName: string | null;
  status: string;
  drLedger: string | null;
  crLedger: string | null;
  items: VoucherItemRecord[];
}

export interface Gstr2bRecord {
  id: number;
  supplierName: string;
  supplierGstin: string;
  stateCode: string;
  portalInvoiceNo: string;
  portalInvoiceDate: string;
  returnPeriod: string;
  booksVoucherId: number | null;
  booksInvoiceNo: string | null;
  portalTaxableValue: number;
  booksTaxableValue: number;
  portalIgst: number;
  portalCgst: number;
  portalSgst: number;
  booksIgst: number;
  booksCgst: number;
  booksSgst: number;
  portalTotalTax: number;
  booksTotalTax: number;
  taxDifference: number;
  matchStatus: string;
  itcAction: string;
  itcEligibility: string;
  remarks: string;
}

export interface LedgerAccount {
  id: number;
  code: string;
  name: string;
  accountGroup: string;
  gstin: string | null;
  debitTotal: number;
  creditTotal: number;
  closingBalance: number;
  balanceType: string;
}

export interface ErpData {
  company: {
    name: string;
    tradeName: string;
    gstin: string;
    stateCode: string;
    stateName: string;
    pan: string;
    cin: string;
    address: string;
    financialYear: string;
    returnPeriod: string;
  };
  parties: Party[];
  inventory: InventoryItem[];
  vouchers: VoucherRecord[];
  gstr2b: Gstr2bRecord[];
  ledgers: LedgerAccount[];
  summary: {
    outputGst: {
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
    };
    inputItc: {
      cgst: number;
      sgst: number;
      igst: number;
      total: number;
      verified2bTotal: number;
    };
    netTaxHead: {
      igst: number;
      cgst: number;
      sgst: number;
      totalNetPayable: number;
    };
    revenue: {
      totalSalesTaxable: number;
      totalSalesInvoiceVal: number;
      totalPurchaseTaxable: number;
    };
    inventoryMetrics: {
      stockValuationTotal: number;
      totalSkus: number;
      lowStockCount: number;
    };
    aiMetrics: {
      aiPunchedCount: number;
      totalVouchers: number;
      avgConfidence: number;
    };
  };
}
