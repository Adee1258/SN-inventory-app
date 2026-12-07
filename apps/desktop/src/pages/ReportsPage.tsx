import React, { useEffect, useState, useCallback } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Download,
  RefreshCw,
  ChevronRight,
  TrendingUp,
  ShoppingCart,
  Boxes,
  Users,
  Truck,
  Package,
  Layers,
  Percent,
  UserCheck,
  BarChart2,
  ArrowDownCircle,
  ArrowUpCircle,
  List,
  Receipt,
  AlertTriangle,
  Search,
  FileText,
} from 'lucide-react';
import { api } from '../api/client.js';
import { exportToCsv, downloadPdfDocument, printFormattedReport, type PrintableReportOptions } from '../utils/exportUtils.js';

// ─── Report Meta ───────────────────────────────────────────────────────────────
interface ReportMeta {
  id: string;
  title: string;
  urduTitle: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const REPORT_CATEGORIES = [
  {
    label: '📦 اسٹاک اور مال',
    color: 'text-amber-600',
    ids: ['raw_material', 'stock_valuation', 'product_list', 'low_stock'],
  },
  {
    label: '📊 فروخت',
    color: 'text-brand-600',
    ids: ['daily_sales', 'sale_summary', 'unpaid_sales'],
  },
  {
    label: '🛒 خریداری',
    color: 'text-sky-600',
    ids: ['purchase_register', 'purchase_summary'],
  },
  {
    label: '👥 گاہک کھاتہ',
    color: 'text-rose-600',
    ids: ['customer_aging', 'customer_list'],
  },
  {
    label: '🚚 سپلائر کھاتہ',
    color: 'text-sky-600',
    ids: ['supplier_ap', 'supplier_list'],
  },
  {
    label: '📋 کمیشن / امانت مال',
    color: 'text-violet-600',
    ids: ['commission_summary', 'commission_expenses', 'consignment_stock'],
  },
  {
    label: '👷 ملازمین حساب',
    color: 'text-orange-600',
    ids: ['employee_list', 'employee_advances'],
  },
];

const REPORTS: ReportMeta[] = [
  // Inventory (No FG! Pure Raw Stock & Valuation)
  { id: 'raw_material', title: 'Raw Material / Stock Register', urduTitle: 'خام مال اندراج رپورٹ', category: 'Inventory', icon: Layers, color: 'text-amber-500' },
  { id: 'stock_valuation', title: 'Current Stock Valuation', urduTitle: 'موجودہ مال کی مالیت', category: 'Inventory', icon: Boxes, color: 'text-amber-600' },
  { id: 'product_list', title: 'Product / Item Directory', urduTitle: 'تمام اجناس کی فہرست', category: 'Inventory', icon: List, color: 'text-amber-400' },
  { id: 'low_stock', title: 'Low Stock Alert', urduTitle: 'کم اسٹاک وارننگ رپورٹ', category: 'Inventory', icon: AlertTriangle, color: 'text-orange-500' },

  // Sales
  { id: 'daily_sales', title: 'Daily Sales Invoices', urduTitle: 'روزانہ فروخت رجسٹر', category: 'Sales', icon: TrendingUp, color: 'text-brand-500' },
  { id: 'sale_summary', title: 'Sale Summary (by Date)', urduTitle: 'فروخت کا خلاصہ', category: 'Sales', icon: BarChart2, color: 'text-brand-600' },
  { id: 'unpaid_sales', title: 'Unpaid / Udhar Sales', urduTitle: 'باقی وصولی فروخت', category: 'Sales', icon: Receipt, color: 'text-rose-500' },

  // Purchases
  { id: 'purchase_register', title: 'Purchase Register', urduTitle: 'خریداری بل رجسٹر', category: 'Purchases', icon: ShoppingCart, color: 'text-sky-500' },
  { id: 'purchase_summary', title: 'Purchase Summary (by Supplier)', urduTitle: 'سپلائر کے مطابق خریداری', category: 'Purchases', icon: Package, color: 'text-sky-600' },

  // Customers
  { id: 'customer_aging', title: 'Customer Balances & Udhar', urduTitle: 'گاہکوں کا باقی کھاتہ', category: 'Customers', icon: Users, color: 'text-rose-500' },
  { id: 'customer_list', title: 'Customer Directory (Full)', urduTitle: 'تمام گاہکوں کی فہرست', category: 'Customers', icon: UserCheck, color: 'text-rose-600' },

  // Suppliers
  { id: 'supplier_ap', title: 'Supplier Balances (AP)', urduTitle: 'سپلائرز کا باقی دینا', category: 'Suppliers', icon: Truck, color: 'text-sky-500' },
  { id: 'supplier_list', title: 'Supplier Directory (Full)', urduTitle: 'تمام سپلائرز کی فہرست', category: 'Suppliers', icon: List, color: 'text-sky-600' },

  // Commission & Consignment
  { id: 'commission_summary', title: 'Commission Summary (Per Supplier)', urduTitle: 'کمیشن کا خلاصہ', category: 'Commission', icon: Percent, color: 'text-violet-500' },
  { id: 'commission_expenses', title: 'Commission Expenses Log', urduTitle: 'کمیشن اخراجات', category: 'Commission', icon: ArrowUpCircle, color: 'text-violet-600' },
  { id: 'consignment_stock', title: 'Consignment Stock Status', urduTitle: 'امانت مال کی تفصیل', category: 'Commission', icon: Layers, color: 'text-violet-400' },

  // Employees
  { id: 'employee_list', title: 'Employee Directory & Salary', urduTitle: 'ملازمین کی فہرست', category: 'Employees', icon: UserCheck, color: 'text-orange-500' },
  { id: 'employee_advances', title: 'Staff Advance Ledger', urduTitle: 'ملازم ایڈوانس کھاتہ', category: 'Employees', icon: ArrowDownCircle, color: 'text-orange-600' },
];

const fmt = (v: number | string | undefined | null) => {
  const n = parseFloat(String(v || 0));
  return isNaN(n) ? '0.00' : n.toFixed(2);
};
const fmtDate = (d: string | Date | undefined) => {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ─── Table Headers ──────────────────────────────────────────────────────────────
const TABLE_HEADERS: Record<string, string[]> = {
  raw_material: ['اندراج #', 'تاریخ', 'جنس / مواد', 'بیوپاری', 'خریداری نرخ', 'داخل شدہ مقدار', 'فروخت', 'باقی مقدار', 'تعداد (آیا / بکا / باقی)', 'اضافی اخراجات', 'کل مالیت (روپے)', 'حالت'],
  stock_valuation: ['کوڈ', 'جنس کا نام', 'اکائی', 'کل موجود مال', 'اپنا مال', 'امانت مال', 'تعداد (کل / اپنا / امانت)', 'اپنے مال کی مالیت (FIFO)'],
  product_list: ['کوڈ', 'جنس کا نام', 'قسم', 'بنیادی اکائی', 'پیک/اکائی', 'حالت'],
  low_stock: ['کوڈ', 'جنس کا نام', 'اکائی', 'موجودہ اسٹاک', 'حالت'],
  daily_sales: ['بل نمبر', 'تاریخ', 'گاہک', 'اجناس', 'قسم', 'کل بل', 'وصول شدہ', 'بقایا'],
  sale_summary: ['تاریخ', 'بلوں کی تعداد', 'کل فروخت (روپے)', 'کل وصول (روپے)', 'کل بقایا (روپے)'],
  unpaid_sales: ['بل نمبر', 'تاریخ', 'گاہک', 'اجناس', 'قسم', 'کل بل', 'وصول', 'باقی ادھار (روپے)'],
  purchase_register: ['بل نمبر', 'تاریخ', 'بیوپاری', 'اجناس', 'قسم', 'لینڈڈ', 'ادا شدہ', 'بقایا'],
  purchase_summary: ['بیوپاری کا نام', 'فون', 'بلوں کی تعداد', 'کل خریداری (روپے)', 'ادا شدہ (روپے)', 'باقی دینا (روپے)'],
  customer_aging: ['کوڈ', 'گاہک کا نام', 'فون', 'پتہ', 'ابتدائی بیلنس', 'باقی لینا (روپے)', 'ایڈوانس (روپے)'],
  customer_list: ['کوڈ', 'گاہک کا نام', 'فون', 'پتہ', 'ابتدائی بیلنس', 'باقی لینا (روپے)', 'ایڈوانس (روپے)'],
  supplier_ap: ['کوڈ', 'بیوپاری کا نام', 'فون', 'اپنا مال بقایا (روپے)', 'امانت مال بقایا (روپے)', 'کل دینا', 'ایڈوانس (روپے)'],
  supplier_list: ['کوڈ', 'بیوپاری کا نام', 'فون', 'پتہ', 'ابتدائی بیلنس', 'اپنا مال دینا', 'امانت مال دینا', 'ایڈوانس (روپے)'],
  commission_summary: ['بیوپاری', 'مال آیا', 'مال بکا', 'باقی مال', 'کل فروخت (روپے)', 'کمیشن کمائی', 'اخراجات (منہا)', 'خالص کمیشن', 'تصفیہ شدہ', 'باقی دینا'],
  commission_expenses: ['تاریخ', 'قسم', 'تفصیل', 'بیوپاری', 'رقم (روپے)'],
  consignment_stock: ['بیوپاری', 'بیچ / رسید #', 'تاریخ وصولی', 'جنس کا نام', 'آئی مقدار', 'باقی مقدار', 'تعداد (آیا / باقی)', 'حالت'],
  employee_list: ['کوڈ', 'ملازم کا نام', 'فون', 'عہدہ', 'ماہانہ تنخواہ', 'سابقہ ایڈوانس', 'باقی ایڈوانس'],
  employee_advances: ['ملازم کا نام', 'تاریخ', 'قسم', 'رقم (روپے)', 'تفصیل / نوٹ'],
};

export const ReportsPage: React.FC = () => {
  const [selectedReport, setSelectedReport] = useState('raw_material');
  const [dateRange, setDateRange] = useState({
    start: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0],
  });
  const [reportData, setReportData] = useState<any[]>([]);
  const [summaryData, setSummaryData] = useState<any>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [loading, setLoading] = useState(false);

  // Quick date presets
  const setToday = () => {
    const t = new Date().toISOString().split('T')[0];
    setDateRange({ start: t, end: t });
  };
  const setThisWeek = () => {
    const now = new Date();
    const day = now.getDay();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - day);
    setDateRange({ start: startOfWeek.toISOString().split('T')[0], end: now.toISOString().split('T')[0] });
  };
  const setThisMonth = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
    setDateRange({ start, end: now.toISOString().split('T')[0] });
  };
  const setLastMonth = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
    const end = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
    setDateRange({ start, end });
  };
  const setThisYear = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0];
    setDateRange({ start, end: now.toISOString().split('T')[0] });
  };

  // ─── Fetch Report Data (Real-Time Live API Calls) ──────────────────────────────
  const fetchReportData = useCallback(async () => {
    setLoading(true);
    setSummaryData(null);
    setReportData([]);
    try {
      let data: any[] = [];

      /* 1. RAW MATERIAL REGISTER — Directly from live opening-stock */
      if (selectedReport === 'raw_material') {
        const entries = await api.get<any[]>('/opening-stock');
        const rows: any[] = [];
        let totalQtyIn = 0;
        let totalQtyRem = 0;
        let totalVal = 0;

        (entries || []).forEach((entry: any) => {
          const d = entry.entryDate?.split('T')[0];
          if (dateRange.start && d < dateRange.start) return;
          if (dateRange.end && d > dateRange.end) return;

          (entry.items || []).forEach((it: any) => {
            const qty = parseFloat(it.enteredQuantity || 0);
            const rem = parseFloat(it.remainingQuantity ?? it.enteredQuantity);
            const rate = parseFloat(it.unitCost || 0);

            // Parse extra charges from notes (e.g. "Payment: DEBIT | Extra Charges: Rs.15 (Bilti)")
            let extra = 0;
            let extraNote = '';
            if (it.notes) {
              const m = it.notes.match(/Extra Charges: Rs\.([\d.]+)(?:\s+\((.+)\))?/);
              if (m) {
                extra = parseFloat(m[1]) || 0;
                extraNote = m[2] ?? '';
              }
            }

            const baseVal = qty * rate;
            const val = baseVal + extra;

            totalQtyIn += qty;
            totalQtyRem += rem;
            totalVal += val;

            rows.push({
              id: it.id,
              entryNumber: entry.entryNumber,
              entryDate: entry.entryDate,
              itemName: it.item?.name || '—',
              itemCode: it.item?.code || '—',
              supplierName: it.supplier?.name || '—',
              rate: it.unitCost,
              enteredQty: `${it.enteredQuantity} ${it.enteredUnitName || ''}`,
              soldQty: it.soldQuantity || '0.00',
              remainingQty: `${rem.toFixed(2)} ${it.enteredUnitName || ''}`,
              bagsText: parseFloat(it.initialBags || '0') > 0
                ? `${parseFloat(it.initialBags || '0')} / ${parseFloat(it.soldBags || '0')} / ${parseFloat(it.remainingBags || '0')}`
                : '—',
              extraCharges: extra > 0 ? `Rs. ${extra.toFixed(2)}${extraNote ? ` (${extraNote})` : ''}` : '—',
              extraAmount: extra,
              totalValue: val.toFixed(2),
              status: it.batchStatus || (rem > 0 ? 'ACTIVE' : 'EXHAUSTED'),
            });
          });
        });

        data = rows;
        setSummaryData({ totalQtyIn, totalQtyRem, totalVal });
      }

      /* 2. CURRENT STOCK VALUATION (Own + Consignment) */
      else if (selectedReport === 'stock_valuation') {
        const raw = await api.get<any[]>('/inventory/summary');
        // Only include items that actually have physical stock or valuation
        data = (raw || []).filter(
          (st) => parseFloat(st.totalPhysicalBaseQty || 0) > 0 || parseFloat(st.ownStockValuation || 0) > 0
        );
        let totalPhysical = 0;
        let totalOwn = 0;
        let totalConsignment = 0;
        let totalVal = 0;
        data.forEach((st) => {
          totalPhysical += parseFloat(st.totalPhysicalBaseQty || 0);
          totalOwn += parseFloat(st.ownStockBaseQty || 0);
          totalConsignment += parseFloat(st.consignmentStockBaseQty || 0);
          totalVal += parseFloat(st.ownStockValuation || 0);
        });
        setSummaryData({ totalPhysical, totalOwn, totalConsignment, totalVal });
      }

      /* 3. PRODUCT LIST */
      else if (selectedReport === 'product_list') {
        data = await api.get<any[]>('/items');
      }

      /* 4. LOW STOCK ALERT */
      else if (selectedReport === 'low_stock') {
        const all = await api.get<any[]>('/inventory/summary');
        data = (all || []).filter((s: any) => {
          const qty = parseFloat(s.totalPhysicalBaseQty || 0);
          return qty > 0 && qty < 10;
        });
      }

      /* 5. DAILY SALES */
      else if (selectedReport === 'daily_sales') {
        const all = await api.get<any[]>('/sales');
        data = all.filter((s: any) => {
          const d = s.invoiceDate?.split('T')[0];
          return d >= dateRange.start && d <= dateRange.end;
        });
        let totalGross = 0;
        let totalPaid = 0;
        let totalBaqi = 0;
        data.forEach((s) => {
          totalGross += parseFloat(s.netInvoiceAmount || 0);
          totalPaid += parseFloat(s.paidAmount || 0);
          totalBaqi += parseFloat(s.remainingBalance || 0);
        });
        setSummaryData({ totalGross, totalPaid, totalBaqi });
      }

      /* 6. SALE SUMMARY BY DATE */
      else if (selectedReport === 'sale_summary') {
        const all = await api.get<any[]>('/sales');
        const filtered = all.filter((s: any) => {
          const d = s.invoiceDate?.split('T')[0];
          return d >= dateRange.start && d <= dateRange.end;
        });
        const grouped: Record<string, { total: number; paid: number; baqi: number; count: number }> = {};
        filtered.forEach((s: any) => {
          const d = s.invoiceDate?.split('T')[0];
          if (!grouped[d]) grouped[d] = { total: 0, paid: 0, baqi: 0, count: 0 };
          grouped[d].total += parseFloat(s.netInvoiceAmount || 0);
          grouped[d].paid += parseFloat(s.paidAmount || 0);
          grouped[d].baqi += parseFloat(s.remainingBalance || 0);
          grouped[d].count += 1;
        });
        data = Object.entries(grouped)
          .map(([date, v]) => ({ date, ...v }))
          .sort((a, b) => b.date.localeCompare(a.date));
        const grand = { totalSale: 0, totalPaid: 0, totalBaqi: 0 };
        data.forEach((r) => { grand.totalSale += r.total; grand.totalPaid += r.paid; grand.totalBaqi += r.baqi; });
        setSummaryData(grand);
      }

      /* 7. UNPAID / UDHAR SALES */
      else if (selectedReport === 'unpaid_sales') {
        const all = await api.get<any[]>('/sales');
        data = all.filter((s: any) => {
          const rem = parseFloat(s.remainingBalance || 0);
          const custBal = parseFloat(s.customer?.currentBalance ?? '1');
          return rem > 0 && custBal > 0;
        });
        const totalPending = data.reduce((sum, s) => sum + parseFloat(s.remainingBalance || 0), 0);
        setSummaryData({ totalPending });
      }

      /* 8. PURCHASE REGISTER */
      else if (selectedReport === 'purchase_register') {
        const all = await api.get<any[]>('/purchases');
        data = all.filter((p: any) => {
          const d = p.invoiceDate?.split('T')[0];
          return d >= dateRange.start && d <= dateRange.end;
        });
      }

      /* 9. PURCHASE SUMMARY BY SUPPLIER */
      else if (selectedReport === 'purchase_summary') {
        const all = await api.get<any[]>('/purchases');
        const filtered = all.filter((p: any) => {
          const d = p.invoiceDate?.split('T')[0];
          return d >= dateRange.start && d <= dateRange.end;
        });
        const grouped: Record<string, { name: string; phone: string; total: number; paid: number; baqi: number; count: number }> = {};
        filtered.forEach((p: any) => {
          const key = p.supplier?.id || 'unknown';
          if (!grouped[key]) grouped[key] = { name: p.supplier?.name || '—', phone: p.supplier?.phone || '—', total: 0, paid: 0, baqi: 0, count: 0 };
          grouped[key].total += parseFloat(p.netLandedAmount || 0);
          grouped[key].paid += parseFloat(p.paidAmount || 0);
          grouped[key].baqi += parseFloat(p.remainingBalance || 0);
          grouped[key].count += 1;
        });
        data = Object.values(grouped).sort((a, b) => b.total - a.total);
      }

      /* 10. CUSTOMERS */
      else if (selectedReport === 'customer_aging' || selectedReport === 'customer_list') {
        // Auto-recalculate balances before showing (fixes stale data from deleted invoices)
        await api.post('/parties/recalculate', {}).catch(() => null);
        data = await api.get<any[]>('/parties/customers');
        let totalReceivable = 0;
        let totalCustomerAdvance = 0;
        data.forEach((c) => {
          const bal = parseFloat(c.currentBalance || 0);
          if (bal > 0) totalReceivable += bal;
          else if (bal < 0) totalCustomerAdvance += Math.abs(bal);
        });
        setSummaryData({ totalReceivable, totalCustomerAdvance });
      }

      /* 11. SUPPLIERS (Bug #7 Fix: exclude pure commission suppliers from shop supplier reports) */
      else if (selectedReport === 'supplier_ap' || selectedReport === 'supplier_list') {
        // Auto-recalculate supplier balances before showing
        await api.post('/parties/recalculate', {}).catch(() => null);
        const allSuppliers = await api.get<any[]>('/parties/suppliers');
        data = (allSuppliers || []).filter((s: any) => {
          const hasConsign =
            Number(s._count?.consignmentReceipts || 0) > 0 ||
            Number(s._count?.commissionAgreements || 0) > 0 ||
            parseFloat(s.currentBalanceConsignment || '0') !== 0 ||
            parseFloat(s.openingBalanceConsignment || '0') !== 0;
          const hasTrade =
            Number(s._count?.purchaseInvoices || 0) > 0 ||
            parseFloat(s.currentBalanceOwn || '0') !== 0 ||
            parseFloat(s.openingBalanceOwn || '0') !== 0;
          return !(hasConsign && !hasTrade);
        });
        let totalOwnAp = 0;
        let totalConsignmentAp = 0;
        let totalSupplierAdvance = 0;
        data.forEach((s) => {
          const own = parseFloat(s.currentBalanceOwn || 0);
          const cons = parseFloat(s.currentBalanceConsignment || 0);
          if (own > 0) totalOwnAp += own;
          else if (own < 0) totalSupplierAdvance += Math.abs(own);
          if (cons > 0) totalConsignmentAp += cons;
          else if (cons < 0) totalSupplierAdvance += Math.abs(cons);
        });
        setSummaryData({
          totalOwnAp,
          totalConsignmentAp,
          grandTotal: totalOwnAp + totalConsignmentAp,
          totalSupplierAdvance,
        });
      }

      /* 12. COMMISSION SUMMARY */
      else if (selectedReport === 'commission_summary') {
        const dash = await api.get<any>('/commission/supplier-dashboard');
        const list = Array.isArray(dash) ? dash : (dash?.suppliers || []);
        data = list
          .filter((s: any) =>
            parseFloat(s.totalReceivedQty || s.totalReceived || 0) > 0 ||
            parseFloat(s.totalSoldQty || s.totalSold || 0) > 0 ||
            parseFloat(s.currentBalanceConsignment || s.remainingPayable || 0) > 0
          )
          .map((s: any) => ({
            name: s.supplierName,
            maalAaya: s.totalReceivedQty || s.totalReceived || '0.00',
            maalBika: s.totalSoldQty || s.totalSold || '0.00',
            maalBaqi: s.totalRemainingQty || s.totalRemaining || '0.00',
            bagsAaya: s.totalReceivedBags || '0',
            bagsBika: s.totalSoldBags || '0',
            bagsBaqi: s.totalRemainingBags || '0',
            totalSale: s.totalSoldAmount || s.totalSaleValue || '0.00',
            commissionEarned: s.totalCommissionEarned || s.totalCommission || '0.00',
            kharche: s.totalSupplierExpenses || s.totalExpenses || '0.00',
            netCommission: s.netCommissionFromSupplier || s.totalCommissionEarned || s.totalCommission || '0.00',
            diyaGaya: s.totalSettled || '0.00',
            baqiDena: s.currentBalanceConsignment || s.remainingPayable || '0.00',
          }));
        const summary = await api.get<any>('/commission/final-summary').catch(() => null);
        setSummaryData(summary);
      }

      /* 13. COMMISSION EXPENSES */
      else if (selectedReport === 'commission_expenses') {
        const all = await api.get<any[]>('/commission/expenses');
        data = all.filter((e: any) => {
          const d = e.expenseDate?.split('T')[0];
          return d >= dateRange.start && d <= dateRange.end;
        });
        const totalExp = data.reduce((s, e) => s + parseFloat(e.amount || 0), 0);
        setSummaryData({ totalExp });
      }

      /* 14. CONSIGNMENT STOCK (Amanat Maal Status) */
      else if (selectedReport === 'consignment_stock') {
        const batches = await api.get<any[]>('/inventory/batches?ownershipType=CONSIGNMENT');
        data = (batches || [])
          .filter((b: any) => parseFloat(b.initialBaseQty || 0) > 0)
          .map((b: any) => ({
            supplierName: b.supplier?.name || '—',
            batchNumber: b.batchNumber || `BATCH-${b.id}`,
            receivedDate: b.receivedDate,
            itemName: b.item?.name || '—',
            initialQty: b.initialBaseQty,
            remainingQty: b.remainingBaseQty,
            bagsText: parseFloat(b.initialBags || '0') > 0
              ? `${parseFloat(b.initialBags || '0')} / ${parseFloat(b.remainingBags || '0')}`
              : '—',
            status: parseFloat(b.remainingBaseQty) > 0 ? 'فعال' : 'ختم',
          }));
      }

      /* 15. EMPLOYEES & ADVANCES */
      else if (selectedReport === 'employee_list') {
        data = await api.get<any[]>('/parties/employees');
      } else if (selectedReport === 'employee_advances') {
        const employees = await api.get<any[]>('/parties/employees');
        const rows: any[] = [];
        employees.forEach((emp: any) => {
          if (emp.advances && emp.advances.length > 0) {
            emp.advances.forEach((adv: any) => {
              rows.push({
                employee: emp.name,
                date: adv.date,
                type: adv.type,
                amount: adv.amount,
                note: adv.notes || '—',
              });
            });
          }
        });
        data = rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const totalGiven = rows.filter((r) => r.type === 'GIVEN').reduce((s, r) => s + parseFloat(r.amount || 0), 0);
        const totalDeducted = rows.filter((r) => r.type === 'DEDUCTED').reduce((s, r) => s + parseFloat(r.amount || 0), 0);
        setSummaryData({ totalGiven, totalDeducted, net: totalGiven - totalDeducted });
      }

      setReportData(data);
    } catch (err) {
      console.error('رپورٹ لوڈ ناکام:', err);
      setReportData([]);
    } finally {
      setLoading(false);
    }
  }, [selectedReport, dateRange]);

  useEffect(() => {
    fetchReportData();
  }, [fetchReportData]);

  // ─── Filtered Data by Search ──────────────────────────────────────────────────
  const filteredData = React.useMemo(() => {
    if (!searchFilter) return reportData;
    const q = searchFilter.toLowerCase();
    return reportData.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
  }, [reportData, searchFilter]);

  const activeMeta = REPORTS.find((r) => r.id === selectedReport);

  // ─── Export / PDF / Print Data Builder ────────────────────────────────────────
  const getReportExportData = (): { filename: string; options: PrintableReportOptions } => {
    const filename = `${selectedReport}_${dateRange.start}_to_${dateRange.end}`;
    const headers = TABLE_HEADERS[selectedReport] || [];
    let rows: (string | number)[][] = [];

    if (selectedReport === 'raw_material') {
      rows = filteredData.map((r) => [r.entryNumber, fmtDate(r.entryDate), r.itemName, r.supplierName, r.rate, r.enteredQty, r.soldQty, r.remainingQty, r.bagsText || '—', r.extraCharges, r.totalValue, r.status]);
    } else if (selectedReport === 'stock_valuation') {
      rows = filteredData.map((s) => [
        s.itemCode,
        s.itemName,
        s.baseUnit,
        s.totalPhysicalBaseQty,
        s.ownStockBaseQty,
        s.consignmentStockBaseQty,
        parseFloat(s.totalPhysicalBags || '0') > 0 ? `${parseFloat(s.totalPhysicalBags || '0')} (${parseFloat(s.ownStockBags || '0')} / ${parseFloat(s.consignmentStockBags || '0')})` : '—',
        s.ownStockValuation,
      ]);
    } else if (selectedReport === 'product_list') {
      rows = filteredData.map((i) => [i.code, i.name, i.category?.name || '', i.baseUnit?.symbol || '', i.piecesPerPack || 1, i.isActive ? 'Active' : 'Inactive']);
    } else if (selectedReport === 'daily_sales' || selectedReport === 'unpaid_sales') {
      rows = filteredData.map((s) => [
        s.invoiceNumber,
        fmtDate(s.invoiceDate),
        s.customer?.name || 'نقد گاہک',
        (s.items || []).map((it: any) => `${it.item?.name || 'Item'}${it.enteredQuantity ? ` (${it.enteredQuantity} ${it.enteredUnitName || ''})` : ''}`).join(', ') || '—',
        s.paymentMethod,
        s.netInvoiceAmount,
        s.paidAmount || 0,
        s.remainingBalance || 0,
      ]);
    } else if (selectedReport === 'sale_summary') {
      rows = filteredData.map((r) => [r.date, r.count, fmt(r.total), fmt(r.paid), fmt(r.baqi)]);
    } else if (selectedReport === 'purchase_register') {
      rows = filteredData.map((p) => [
        p.invoiceNumber,
        fmtDate(p.invoiceDate),
        p.supplier?.name || '',
        (p.items || []).map((it: any) => `${it.item?.name || 'Item'}${it.enteredQuantity || it.quantity ? ` (${it.enteredQuantity || it.quantity} ${it.enteredUnitName || ''})` : ''}`).join(', ') || '—',
        p.paymentMethod,
        p.netLandedAmount,
        p.paidAmount || 0,
        p.remainingBalance || 0,
      ]);
    } else if (selectedReport === 'purchase_summary') {
      rows = filteredData.map((r) => [r.name, r.phone, r.count, fmt(r.total), fmt(r.paid), fmt(r.baqi)]);
    } else if (selectedReport === 'customer_aging' || selectedReport === 'customer_list') {
      rows = filteredData.map((c) => {
        const op = parseFloat(c.openingBalance || 0);
        const cur = parseFloat(c.currentBalance || 0);
        return [
          c.code,
          c.name,
          c.phone,
          c.address || '',
          op < 0 ? `ایڈوانس ${fmt(Math.abs(op))}` : fmt(op),
          fmt(Math.max(0, cur)),
          fmt(Math.max(0, -cur)),
        ];
      });
    } else if (selectedReport === 'supplier_ap') {
      rows = filteredData.map((s) => {
        const own = parseFloat(s.currentBalanceOwn || 0);
        const cons = parseFloat(s.currentBalanceConsignment || 0);
        const payOwn = Math.max(0, own);
        const payCons = Math.max(0, cons);
        const adv = Math.max(0, -own) + Math.max(0, -cons);
        return [s.code, s.name, s.phone, fmt(payOwn), fmt(payCons), fmt(payOwn + payCons), fmt(adv)];
      });
    } else if (selectedReport === 'supplier_list') {
      rows = filteredData.map((s) => {
        const opOwn = parseFloat(s.openingBalanceOwn || 0);
        const own = parseFloat(s.currentBalanceOwn || 0);
        const cons = parseFloat(s.currentBalanceConsignment || 0);
        const adv = Math.max(0, -own) + Math.max(0, -cons);
        return [
          s.code,
          s.name,
          s.phone,
          s.address || '',
          opOwn < 0 ? `ایڈوانس ${fmt(Math.abs(opOwn))}` : fmt(opOwn),
          fmt(Math.max(0, own)),
          fmt(Math.max(0, cons)),
          fmt(adv),
        ];
      });
    } else if (selectedReport === 'commission_summary') {
      rows = filteredData.map((r) => [
        r.name,
        parseFloat(r.bagsAaya || '0') > 0 ? `${fmt(r.maalAaya)} (${parseFloat(r.bagsAaya)} تعداد)` : r.maalAaya,
        parseFloat(r.bagsAaya || '0') > 0 ? `${fmt(r.maalBika)} (${parseFloat(r.bagsBika)} تعداد)` : r.maalBika,
        parseFloat(r.bagsAaya || '0') > 0 ? `${fmt(r.maalBaqi)} (${parseFloat(r.bagsBaqi)} تعداد)` : r.maalBaqi,
        r.totalSale,
        r.commissionEarned,
        r.kharche,
        r.netCommission,
        r.diyaGaya,
        r.baqiDena,
      ]);
    } else if (selectedReport === 'commission_expenses') {
      rows = filteredData.map((e) => [fmtDate(e.expenseDate), e.category || '', e.tafseel || e.description || '', e.supplier?.name || '', fmt(e.amount)]);
    } else if (selectedReport === 'consignment_stock') {
      rows = filteredData.map((b) => [b.supplierName, b.batchNumber, fmtDate(b.receivedDate), b.itemName, b.initialQty, b.remainingQty, b.bagsText || '—', b.status]);
    } else if (selectedReport === 'employee_list') {
      rows = filteredData.map((e) => [e.code, e.name, e.phone, e.designation || '', e.salary || 0, e.openingBalance || 0, e.currentAdvance || 0]);
    } else if (selectedReport === 'employee_advances') {
      rows = filteredData.map((r) => [r.employee, fmtDate(r.date), r.type, fmt(r.amount), r.note]);
    }

    return {
      filename,
      options: {
        title: activeMeta ? `${activeMeta.title} (${activeMeta.urduTitle})` : 'Business Report (رپورٹ)',
        subtitle: activeMeta?.category ? `Category: ${activeMeta.category}` : undefined,
        dateRange: `${dateRange.start} to ${dateRange.end}`,
        headers,
        rows,
      },
    };
  };

  const handleDownloadCsv = () => {
    const { filename, options } = getReportExportData();
    exportToCsv(filename, options.headers, options.rows);
  };

  const handleDownloadPdf = async () => {
    const { filename, options } = getReportExportData();
    await downloadPdfDocument(filename, options);
  };

  const handlePrintReport = async () => {
    const { options } = getReportExportData();
    await printFormattedReport(options);
  };

  // ─── Table Row Renderer ───────────────────────────────────────────────────────
  const renderRows = () => {
    if (filteredData.length === 0) {
      return (
        <tr>
          <td colSpan={10} className="table-td text-center text-gray-400 italic py-12">
            <div className="flex flex-col items-center gap-2">
              <FileSpreadsheet className="w-8 h-8 text-gray-300" />
              <span>Is report ka koi data nahi mila. Date range tabdeel karein ya Refresh karein.</span>
            </div>
          </td>
        </tr>
      );
    }

    /* 1. RAW MATERIAL REGISTER */
    if (selectedReport === 'raw_material') {
      return filteredData.map((r, i) => (
        <tr key={r.id || i} className="table-row">
          <td className="table-td font-mono font-bold text-brand-600 text-[11px]">{r.entryNumber}</td>
          <td className="table-td text-gray-500 text-[11px]">{fmtDate(r.entryDate)}</td>
          <td className="table-td font-medium text-gray-900">{r.itemName}</td>
          <td className="table-td text-gray-700">{r.supplierName}</td>
          <td className="table-td text-right font-mono text-gray-900">Rs. {fmt(r.rate)}</td>
          <td className="table-td text-right font-mono font-bold text-gray-900">{r.enteredQty}</td>
          <td className="table-td text-right font-mono text-amber-600">{r.soldQty}</td>
          <td className="table-td text-right font-mono font-bold text-brand-700">{r.remainingQty}</td>
          <td className="table-td text-center font-mono text-xs text-amber-700">{r.bagsText || '—'}</td>
          <td className="table-td text-right font-mono text-amber-700 text-xs">
            {r.extraAmount > 0 ? <span className="font-semibold text-amber-600">+{r.extraCharges}</span> : '—'}
          </td>
          <td className="table-td text-right font-mono font-bold text-gray-900">Rs. {r.totalValue}</td>
          <td className="table-td text-center">
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${r.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'
                }`}
            >
              {r.status === 'ACTIVE' ? 'موجود' : 'ختم'}
            </span>
          </td>
        </tr>
      ));
    }

    /* 2. CURRENT STOCK VALUATION */
    if (selectedReport === 'stock_valuation') {
      return filteredData.map((st) => (
        <tr key={st.itemId} className="table-row">
          <td className="table-td font-mono text-gray-500 text-[11px]">{st.itemCode}</td>
          <td className="table-td font-medium text-gray-800">{st.itemName}</td>
          <td className="table-td text-gray-500">{st.baseUnit}</td>
          <td className="table-td text-right font-mono text-gray-900 font-bold">{fmt(st.totalPhysicalBaseQty)}</td>
          <td className="table-td text-right font-mono text-brand-600 font-bold">{fmt(st.ownStockBaseQty)}</td>
          <td className="table-td text-right font-mono text-violet-600">{fmt(st.consignmentStockBaseQty)}</td>
          <td className="table-td text-center font-mono text-xs text-amber-700">
            {parseFloat(st.totalPhysicalBags || '0') > 0
              ? `${parseFloat(st.totalPhysicalBags || '0')} (${parseFloat(st.ownStockBags || '0')} / ${parseFloat(st.consignmentStockBags || '0')})`
              : '—'}
          </td>
          <td className="table-td text-right font-mono font-bold text-emerald-700">Rs. {fmt(st.ownStockValuation)}</td>
        </tr>
      ));
    }

    /* 3. PRODUCT LIST */
    if (selectedReport === 'product_list') {
      return filteredData.map((item) => (
        <tr key={item.id} className="table-row">
          <td className="table-td font-mono text-brand-600 text-[11px]">{item.code}</td>
          <td className="table-td font-medium text-gray-800">{item.name}</td>
          <td className="table-td text-gray-500">{item.category?.name || '—'}</td>
          <td className="table-td text-gray-500">{item.baseUnit?.symbol || item.baseUnit?.name || '—'}</td>
          <td className="table-td text-center font-mono">{item.piecesPerPack || 1}</td>
          <td className="table-td text-center">
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-medium ${item.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-400'
                }`}
            >
              {item.isActive ? 'فعال' : 'بند'}
            </span>
          </td>
        </tr>
      ));
    }

    /* 4. LOW STOCK */
    if (selectedReport === 'low_stock') {
      return filteredData.map((st, idx) => (
        <tr key={String(st.itemId ?? idx)} className="table-row">
          <td className="table-td font-mono text-gray-500 text-[11px]">{String(st.itemCode ?? '—')}</td>
          <td className="table-td font-medium text-gray-800">{String(st.itemName ?? '—')}</td>
          <td className="table-td text-gray-500">{typeof st.baseUnit === 'object' ? (st.baseUnit?.name ?? '—') : String(st.baseUnit ?? '—')}</td>
          <td className="table-td text-right font-mono font-bold text-rose-600">{fmt(st.totalPhysicalBaseQty)}</td>
          <td className="table-td text-center">
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${parseFloat(st.totalPhysicalBaseQty) === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                }`}
            >
              {parseFloat(st.totalPhysicalBaseQty) === 0 ? '🚨 ختم' : '⚠️ کم ہے'}
            </span>
          </td>
        </tr>
      ));
    }

    /* 5. SALES */
    if (selectedReport === 'daily_sales' || selectedReport === 'unpaid_sales') {
      return filteredData.map((s) => {
        const itemsText = (s.items || [])
          .map((it: any) => `${it.item?.name || 'Item'}${it.enteredQuantity ? ` (${it.enteredQuantity} ${it.enteredUnitName || ''})` : ''}`)
          .join(', ') || '—';
        return (
          <tr key={s.id} className="table-row">
            <td className="table-td font-mono font-bold text-brand-600 text-[11px]">{s.invoiceNumber}</td>
            <td className="table-td text-gray-500 text-[11px]">{fmtDate(s.invoiceDate)}</td>
            <td className="table-td text-gray-800 font-medium">{s.customer?.name || 'نقد گاہک'}</td>
            <td className="table-td text-gray-700 text-xs max-w-[240px]">{itemsText}</td>
            <td className="table-td">
              <span className="badge-blue text-[9px]">{s.paymentMethod}</span>
            </td>
            <td className="table-td text-right font-mono font-bold text-gray-900">Rs. {fmt(s.netInvoiceAmount)}</td>
            <td className="table-td text-right font-mono text-emerald-600">Rs. {fmt(s.paidAmount)}</td>
            <td className="table-td text-right font-mono text-rose-600 font-bold">Rs. {fmt(s.remainingBalance)}</td>
          </tr>
        );
      });
    }

    /* 6. SALE SUMMARY */
    if (selectedReport === 'sale_summary') {
      return filteredData.map((r, i) => (
        <tr key={i} className="table-row">
          <td className="table-td font-medium text-gray-800">{r.date}</td>
          <td className="table-td text-center font-mono text-gray-500">{r.count}</td>
          <td className="table-td text-right font-mono font-bold text-gray-900">Rs. {fmt(r.total)}</td>
          <td className="table-td text-right font-mono text-emerald-600">Rs. {fmt(r.paid)}</td>
          <td className="table-td text-right font-mono text-rose-600 font-bold">Rs. {fmt(r.baqi)}</td>
        </tr>
      ));
    }

    /* 7. PURCHASES */
    if (selectedReport === 'purchase_register') {
      return filteredData.map((p) => {
        const itemsText = (p.items || [])
          .map((it: any) => `${it.item?.name || 'Item'}${it.enteredQuantity || it.quantity ? ` (${it.enteredQuantity || it.quantity} ${it.enteredUnitName || ''})` : ''}`)
          .join(', ') || '—';
        return (
          <tr key={p.id} className="table-row">
            <td className="table-td font-mono font-bold text-sky-600 text-[11px]">{p.invoiceNumber}</td>
            <td className="table-td text-gray-500 text-[11px]">{fmtDate(p.invoiceDate)}</td>
            <td className="table-td text-gray-800 font-medium">{p.supplier?.name || '—'}</td>
            <td className="table-td text-gray-700 text-xs max-w-[240px]">{itemsText}</td>
            <td className="table-td">
              <span className="badge-blue text-[9px]">{p.paymentMethod}</span>
            </td>
            <td className="table-td text-right font-mono font-bold text-gray-900">Rs. {fmt(p.netLandedAmount)}</td>
            <td className="table-td text-right font-mono text-emerald-600">Rs. {fmt(p.paidAmount)}</td>
            <td className="table-td text-right font-mono text-amber-600 font-bold">Rs. {fmt(p.remainingBalance)}</td>
          </tr>
        );
      });
    }

    if (selectedReport === 'purchase_summary') {
      return filteredData.map((r, i) => (
        <tr key={i} className="table-row">
          <td className="table-td font-medium text-gray-800">{r.name}</td>
          <td className="table-td text-gray-500">{r.phone}</td>
          <td className="table-td text-center font-mono text-gray-500">{r.count}</td>
          <td className="table-td text-right font-mono font-bold text-gray-900">Rs. {fmt(r.total)}</td>
          <td className="table-td text-right font-mono text-emerald-600">Rs. {fmt(r.paid)}</td>
          <td className="table-td text-right font-mono text-rose-600 font-bold">Rs. {fmt(r.baqi)}</td>
        </tr>
      ));
    }

    /* 8. CUSTOMERS */
    if (selectedReport === 'customer_aging' || selectedReport === 'customer_list') {
      return filteredData.map((c) => {
        const op = parseFloat(c.openingBalance || 0);
        const cur = parseFloat(c.currentBalance || 0);
        const rec = Math.max(0, cur);
        const adv = Math.max(0, -cur);
        return (
          <tr key={c.id} className="table-row">
            <td className="table-td font-mono text-brand-600 text-[11px]">{c.code}</td>
            <td className="table-td font-medium text-gray-800">{c.name}</td>
            <td className="table-td text-gray-500">{c.phone}</td>
            <td className="table-td text-gray-400 text-[11px]">{c.address || '—'}</td>
            <td className={`table-td text-right font-mono ${op < 0 ? 'text-emerald-700 font-semibold' : 'text-gray-500'}`}>
              {op < 0 ? `ایڈوانس Rs. ${fmt(Math.abs(op))}` : `Rs. ${fmt(op)}`}
            </td>
            <td className="table-td text-right font-mono font-bold text-rose-600">Rs. {fmt(rec)}</td>
            <td className={`table-td text-right font-mono font-bold ${adv > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
              Rs. {fmt(adv)}
            </td>
          </tr>
        );
      });
    }

    /* 9. SUPPLIERS */
    if (selectedReport === 'supplier_ap') {
      return filteredData.map((s) => {
        const own = parseFloat(s.currentBalanceOwn || 0);
        const cons = parseFloat(s.currentBalanceConsignment || 0);
        const payOwn = Math.max(0, own);
        const payCons = Math.max(0, cons);
        const adv = Math.max(0, -own) + Math.max(0, -cons);
        return (
          <tr key={s.id} className="table-row">
            <td className="table-td font-mono text-sky-600 text-[11px]">{s.code}</td>
            <td className="table-td font-medium text-gray-800">{s.name}</td>
            <td className="table-td text-gray-500">{s.phone}</td>
            <td className="table-td text-right font-mono text-sky-600">Rs. {fmt(payOwn)}</td>
            <td className="table-td text-right font-mono text-violet-600">Rs. {fmt(payCons)}</td>
            <td className="table-td text-right font-mono font-bold text-gray-900">
              Rs. {fmt(payOwn + payCons)}
            </td>
            <td className={`table-td text-right font-mono font-bold ${adv > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
              Rs. {fmt(adv)}
            </td>
          </tr>
        );
      });
    }

    if (selectedReport === 'supplier_list') {
      return filteredData.map((s) => {
        const opOwn = parseFloat(s.openingBalanceOwn || 0);
        const own = parseFloat(s.currentBalanceOwn || 0);
        const cons = parseFloat(s.currentBalanceConsignment || 0);
        const payOwn = Math.max(0, own);
        const payCons = Math.max(0, cons);
        const adv = Math.max(0, -own) + Math.max(0, -cons);
        return (
          <tr key={s.id} className="table-row">
            <td className="table-td font-mono text-sky-600 text-[11px]">{s.code}</td>
            <td className="table-td font-medium text-gray-800">{s.name}</td>
            <td className="table-td text-gray-500">{s.phone}</td>
            <td className="table-td text-gray-400 text-[11px]">{s.address || '—'}</td>
            <td className={`table-td text-right font-mono ${opOwn < 0 ? 'text-emerald-700 font-semibold' : 'text-gray-500'}`}>
              {opOwn < 0 ? `ایڈوانس Rs. ${fmt(Math.abs(opOwn))}` : `Rs. ${fmt(opOwn)}`}
            </td>
            <td className="table-td text-right font-mono text-sky-600">Rs. {fmt(payOwn)}</td>
            <td className="table-td text-right font-mono text-violet-600">Rs. {fmt(payCons)}</td>
            <td className={`table-td text-right font-mono font-bold ${adv > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
              Rs. {fmt(adv)}
            </td>
          </tr>
        );
      });
    }

    /* 10. COMMISSION SUMMARY */
    if (selectedReport === 'commission_summary') {
      return filteredData.map((r, i) => (
        <tr key={i} className="table-row">
          <td className="table-td font-medium text-gray-800">{r.name}</td>
          <td className="table-td text-right font-mono text-gray-700">
            <div>{fmt(r.maalAaya)}</div>
            {parseFloat(r.bagsAaya || '0') > 0 && <div className="text-[10px] text-gray-500">{parseFloat(r.bagsAaya)} تعداد</div>}
          </td>
          <td className="table-td text-right font-mono text-gray-700">
            <div>{fmt(r.maalBika)}</div>
            {parseFloat(r.bagsAaya || '0') > 0 && <div className="text-[10px] text-blue-600">{parseFloat(r.bagsBika)} تعداد</div>}
          </td>
          <td className="table-td text-right font-mono text-gray-900 font-semibold">
            <div>{fmt(r.maalBaqi)}</div>
            {parseFloat(r.bagsAaya || '0') > 0 && <div className="text-[10px] text-amber-700">{parseFloat(r.bagsBaqi)} تعداد</div>}
          </td>
          <td className="table-td text-right font-mono text-gray-900 font-bold">Rs. {fmt(r.totalSale)}</td>
          <td className="table-td text-right font-mono text-emerald-600">Rs. {fmt(r.commissionEarned)}</td>
          <td className="table-td text-right font-mono text-rose-600">Rs. {fmt(r.kharche)}</td>
          <td className={`table-td text-right font-mono font-bold ${parseFloat(r.netCommission) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
            Rs. {fmt(r.netCommission)}
          </td>
          <td className="table-td text-right font-mono text-gray-500">Rs. {fmt(r.diyaGaya)}</td>
          <td className="table-td text-right font-mono text-amber-600 font-bold">Rs. {fmt(r.baqiDena)}</td>
        </tr>
      ));
    }

    /* 11. COMMISSION EXPENSES */
    if (selectedReport === 'commission_expenses') {
      return filteredData.map((e, i) => (
        <tr key={i} className="table-row">
          <td className="table-td text-gray-500 text-[11px]">{fmtDate(e.expenseDate)}</td>
          <td className="table-td text-gray-700">{e.category || '—'}</td>
          <td className="table-td font-medium text-gray-800">{e.tafseel || e.description || '—'}</td>
          <td className="table-td text-gray-600">{e.supplier?.name || 'عام خرچہ'}</td>
          <td className="table-td text-right font-mono font-bold text-rose-600">Rs. {fmt(e.amount)}</td>
        </tr>
      ));
    }

    /* 12. CONSIGNMENT STOCK */
    if (selectedReport === 'consignment_stock') {
      return filteredData.map((b, i) => (
        <tr key={i} className="table-row">
          <td className="table-td font-medium text-gray-800">{b.supplierName}</td>
          <td className="table-td font-mono text-violet-600 text-[11px]">{b.batchNumber}</td>
          <td className="table-td text-gray-500 text-[11px]">{fmtDate(b.receivedDate)}</td>
          <td className="table-td text-gray-800">{b.itemName}</td>
          <td className="table-td text-right font-mono text-gray-700">{fmt(b.initialQty)}</td>
          <td className="table-td text-right font-mono font-bold text-violet-700">{fmt(b.remainingQty)}</td>
          <td className="table-td text-center font-mono text-xs text-amber-700">{b.bagsText || '—'}</td>
          <td className="table-td text-center">
            <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${b.status === 'ACTIVE' ? 'bg-violet-100 text-violet-800' : 'bg-gray-100 text-gray-500'}`}>
              {b.status === 'ACTIVE' ? 'موجود' : 'بک گیا'}
            </span>
          </td>
        </tr>
      ));
    }

    /* 13. EMPLOYEES */
    if (selectedReport === 'employee_list') {
      return filteredData.map((e) => (
        <tr key={e.id} className="table-row">
          <td className="table-td font-mono text-orange-600 text-[11px]">{e.code}</td>
          <td className="table-td font-medium text-gray-800">{e.name}</td>
          <td className="table-td text-gray-500">{e.phone}</td>
          <td className="table-td text-gray-400">{e.designation || '—'}</td>
          <td className="table-td text-right font-mono text-gray-900 font-bold">Rs. {fmt(e.salary)}</td>
          <td className="table-td text-right font-mono text-gray-500">Rs. {fmt(e.openingBalance)}</td>
          <td className="table-td text-right font-mono text-orange-600 font-bold">Rs. {fmt(e.currentAdvance)}</td>
        </tr>
      ));
    }

    if (selectedReport === 'employee_advances') {
      return filteredData.map((r, i) => (
        <tr key={i} className="table-row">
          <td className="table-td font-medium text-gray-800">{r.employee}</td>
          <td className="table-td text-gray-500 text-[11px]">{fmtDate(r.date)}</td>
          <td className="table-td">
            <span
              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${r.type === 'GIVEN' ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'
                }`}
            >
              {r.type === 'GIVEN' ? '➕ دیا گیا' : '➖ کاٹا گیا'}
            </span>
          </td>
          <td className={`table-td text-right font-mono font-bold ${r.type === 'GIVEN' ? 'text-rose-600' : 'text-emerald-700'}`}>
            Rs. {fmt(r.amount)}
          </td>
          <td className="table-td text-gray-500 text-[11px]">{r.note}</td>
        </tr>
      ));
    }

    return null;
  };

  // ─── Summary Totals Bar ───────────────────────────────────────────────────────
  const renderSummary = () => {
    if (!summaryData) return null;

    if (selectedReport === 'raw_material') {
      return (
        <div className="flex gap-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs">
          <div className="text-center">
            <div className="text-gray-500">Total Stock In (کل داخل مال)</div>
            <div className="font-bold font-mono text-gray-900">{fmt(summaryData.totalQtyIn)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Total Remaining (کل باقی)</div>
            <div className="font-bold font-mono text-brand-700">{fmt(summaryData.totalQtyRem)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Total Valuation (کل مالیت)</div>
            <div className="font-bold font-mono text-emerald-700">Rs. {fmt(summaryData.totalVal)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'stock_valuation') {
      return (
        <div className="flex gap-4 p-3 bg-brand-50 border border-brand-200 rounded-xl text-xs">
          <div className="text-center">
            <div className="text-gray-500">Total Physical (کل موجود مال)</div>
            <div className="font-bold font-mono text-gray-900">{fmt(summaryData.totalPhysical)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Own Stock (اپنا مال)</div>
            <div className="font-bold font-mono text-brand-700">{fmt(summaryData.totalOwn)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Consignment (امانت مال)</div>
            <div className="font-bold font-mono text-violet-700">{fmt(summaryData.totalConsignment)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Stock Valuation (کل مالیت)</div>
            <div className="font-bold font-mono text-emerald-700">Rs. {fmt(summaryData.totalVal)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'daily_sales' || selectedReport === 'sale_summary') {
      return (
        <div className="flex gap-4 p-3 bg-brand-50 border border-brand-200 rounded-xl text-xs">
          <div className="text-center">
            <div className="text-gray-500">Total Sale (کل فروخت)</div>
            <div className="font-bold font-mono text-gray-900">Rs. {fmt(summaryData.totalGross || summaryData.totalSale)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Total Paid (کل وصول)</div>
            <div className="font-bold font-mono text-emerald-700">Rs. {fmt(summaryData.totalPaid)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Remaining Udhar (باقی ادھار)</div>
            <div className="font-bold font-mono text-rose-600">Rs. {fmt(summaryData.totalBaqi)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'unpaid_sales') {
      return (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs">
          <span className="text-rose-700 font-bold">Total Receivable (کل ادھار باقی): </span>
          <span className="font-mono font-bold text-base text-rose-800">Rs. {fmt(summaryData.totalPending)}</span>
        </div>
      );
    }

    if (selectedReport === 'customer_aging' || selectedReport === 'customer_list') {
      return (
        <div className="flex gap-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs">
          <div className="text-center">
            <div className="text-gray-500">کل قابلِ وصول (باقی لینا)</div>
            <div className="font-bold font-mono text-rose-700">Rs. {fmt(summaryData.totalReceivable)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">گاہکوں کا ایڈوانس (ہمارے پاس)</div>
            <div className="font-bold font-mono text-emerald-700">Rs. {fmt(summaryData.totalCustomerAdvance)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'supplier_ap' || selectedReport === 'supplier_list') {
      return (
        <div className="flex gap-4 p-3 bg-sky-50 border border-sky-200 rounded-xl text-xs">
          <div className="text-center">
            <div className="text-gray-500">Trade AP (اپنا مال باقی)</div>
            <div className="font-bold font-mono text-sky-800">Rs. {fmt(summaryData.totalOwnAp)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Consignment AP (امانت مال حق)</div>
            <div className="font-bold font-mono text-violet-800">Rs. {fmt(summaryData.totalConsignmentAp)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Total Payable (کل دینا)</div>
            <div className="font-bold font-mono text-gray-900">Rs. {fmt(summaryData.grandTotal)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">بیوپاریوں کے پاس ایڈوانس</div>
            <div className="font-bold font-mono text-emerald-700">Rs. {fmt(summaryData.totalSupplierAdvance)}</div>
          </div>
        </div>
      );
    }

    if (selectedReport === 'employee_advances') {
      return (
        <div className="flex gap-4 p-3 bg-orange-50 border border-orange-200 rounded-xl text-xs">
          <div className="text-center">
            <div className="text-gray-500">Advance Given (دیا گیا ایڈوانس)</div>
            <div className="font-bold font-mono text-rose-600">Rs. {fmt(summaryData.totalGiven)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Deducted (کٹوتی)</div>
            <div className="font-bold font-mono text-emerald-700">Rs. {fmt(summaryData.totalDeducted)}</div>
          </div>
          <div className="text-center">
            <div className="text-gray-500">Remaining Advance (باقی ایڈوانس)</div>
            <div className="font-bold font-mono text-orange-700">Rs. {fmt(summaryData.net)}</div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="page-wrapper">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="page-title">
            <FileSpreadsheet className="w-5 h-5 text-brand-600" />
            Reports &amp; Intelligence (رپورٹس)
          </h1>
          <p className="page-subtitle">
            Real-time reports: Stock • Sales • Purchases • Customer &amp; Supplier Ledgers • Commission (مکمل کاروباری رپورٹس)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={handleDownloadCsv} className="btn-secondary">
            <Download className="w-3.5 h-3.5" /> Export CSV (ایکسسل ڈاؤنلوڈ)
          </button>
          <button onClick={handleDownloadPdf} className="btn-secondary">
            <FileText className="w-3.5 h-3.5" /> Download PDF (پی ڈی ایف ڈاؤنلوڈ)
          </button>
          <button onClick={handlePrintReport} className="btn-primary">
            <Printer className="w-3.5 h-3.5" /> Print (پرنٹ)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-5 items-start">
        {/* ── Left Sidebar (Grouped Reports) ── */}
        <div className="card p-3 space-y-1 md:col-span-1 max-h-[82vh] overflow-y-auto">
          <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-2 py-1">Select Report (رپورٹ منتخب کریں)</h3>
          {REPORT_CATEGORIES.map((cat) => (
            <div key={cat.label} className="mb-2">
              <div className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 mt-1 ${cat.color}`}>{cat.label}</div>
              {cat.ids.map((rid) => {
                const rep = REPORTS.find((r) => r.id === rid);
                if (!rep) return null;
                const Icon = rep.icon;
                const isActive = selectedReport === rep.id;
                return (
                  <button
                    key={rep.id}
                    onClick={() => {
                      setSelectedReport(rep.id);
                      setSearchFilter('');
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition flex items-center gap-2.5 ${isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                      }`}
                  >
                    <Icon className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? 'text-white' : rep.color}`} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate ${isActive ? 'font-bold' : ''}`}>{rep.urduTitle}</div>
                      <div className="text-[9px] opacity-70 truncate">{rep.urduTitle}</div>
                    </div>
                    {isActive && <ChevronRight className="w-3 h-3 ml-auto flex-shrink-0" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* ── Right Panel ── */}
        <div className="card md:col-span-3 overflow-hidden">
          {/* Panel Header */}
          <div className="card-header flex-wrap gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {activeMeta && React.createElement(activeMeta.icon, { className: `w-4 h-4 ${activeMeta.color} flex-shrink-0` })}
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-gray-900 truncate">{activeMeta?.urduTitle}</h2>
                <span className="text-[10px] text-gray-500">{filteredData.length} ریکارڈ</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Search input */}
              <div className="relative">
                <Search className="w-3 h-3 absolute left-2 top-2 text-gray-400" />
                <input
                  type="text"
                  placeholder="تلاش کریں…"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="form-input pl-6 py-1 text-[11px] w-36"
                />
              </div>

              {/* Quick presets */}
              {[
                { label: 'آج', fn: setToday },
                { label: 'ہفتہ', fn: setThisWeek },
                { label: 'ماہ', fn: setThisMonth },
                { label: 'پچھلا ماہ', fn: setLastMonth },
                { label: 'سال', fn: setThisYear },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={item.fn}
                  className="px-2 py-1 rounded-lg text-[10px] font-medium bg-gray-100 text-gray-600 hover:bg-brand-600 hover:text-white transition"
                >
                  {item.label}
                </button>
              ))}

              <input
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange((d) => ({ ...d, start: e.target.value }))}
                className="form-input py-1 text-[10px] w-28"
              />
              <span className="text-gray-400 text-xs">→</span>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange((d) => ({ ...d, end: e.target.value }))}
                className="form-input py-1 text-[10px] w-28"
              />

              <button onClick={fetchReportData} className="btn-secondary py-1 px-2.5" title="Refresh Live Data">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Summary bar */}
          {summaryData && <div className="px-4 pb-3">{renderSummary()}</div>}

          {/* Table */}
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="table-base">
              <thead className="table-head sticky top-0">
                <tr>
                  {(TABLE_HEADERS[selectedReport] || []).map((h) => (
                    <th key={h} className="table-th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={10} className="table-td text-center text-gray-400 py-12">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto text-brand-600" />
                      <span className="text-xs mt-2 block">ڈیٹا لوڈ ہو رہا ہے…</span>
                    </td>
                  </tr>
                ) : (
                  renderRows()
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};







