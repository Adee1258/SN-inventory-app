import React, { useEffect, useState, useMemo } from 'react';
import {
  Receipt,
  Plus,
  CheckCircle,
  ShieldAlert,
  Printer,
  Trash2,
  Eye,
  UserPlus,
  X,
  ChevronDown,
  ChevronUp,
  User,
  RefreshCw,
  History,
  Package,
  Banknote,
  CreditCard,
  ArrowLeftRight,
  Layers,
  AlertCircle,
  Search,
} from 'lucide-react';
import { api } from '../api/client.js';
import { InvoiceModal } from '../components/invoices/InvoiceModal.js';
import { ConfirmModal, type ConfirmDialogState } from '../components/common/ConfirmModal.js';
import { DecimalInput } from '../components/common/DecimalInput.js';

/* ─── Types ─── */
interface ItemBase {
  id: number;
  name: string;
  code: string;
  baseUnit: { id: number; name: string };
  conversions: Array<{
    unitId: number;
    unit: { id: number; name: string };
    multiplierToBase: string;
  }>;
  ownStockRemaining?: string;
  consignmentStockRemaining?: string;
  totalStockRemaining?: string;
  ownBagsRemaining?: string;
  consignmentBagsRemaining?: string;
  totalBagsRemaining?: string;
}

// Item returned from /inventory/consignment-stock?supplierId=X
interface CommissionStockItem extends ItemBase {
  totalRemainingBaseQty: string; // formatted e.g. "120.000000"
  totalRemainingBags?: string;
}

interface Customer {
  id: number;
  name: string;
  code: string;
  phone?: string;
  address?: string;
  currentBalance: string;
}

interface Supplier {
  id: number;
  name: string;
  code: string;
}

interface RecentSaleRecord {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  paymentMethod: string;
  grossAmount: string;
  discountAmount: string;
  netInvoiceAmount: string;
  paidAmount: string;
  remainingBalance: string;
  notes?: string;
  customer?: { name: string; phone?: string };
  items?: Array<{
    id: number;
    enteredQuantity: string;
    enteredUnitName: string;
    bags?: string;
    ratePerEnteredUnit: string;
    grossAmount: string;
    discountAmount: string;
    netAmount: string;
    ownershipType: string;
    item?: { name: string; code: string };
  }>;
}

/* ─── Line item in the sale form ─── */
interface SaleLine {
  itemName: string;
  selectedItemId: number;          // 0 = nothing selected yet
  ownershipType: 'OWN' | 'CONSIGNMENT';
  supplierId: number;              // only used for CONSIGNMENT
  bags: string;                    // تعداد (Number of bags)
  grossWeight: string;             // کل وزن (Gross KG)
  tareWeight: string;              // کاٹ / باردانہ وزن (Tare KG, defaults to bags)
  enteredQuantity: string;         // صافی وزن (Net Weight KG)
  unitId: number;
  unitName: string;
  ratePerEnteredUnit: string;
  discountAmount: string;
  extraChargesAmount: string;
  extraChargesNote: string;
}

const blankLine = (): SaleLine => ({
  itemName: '',
  selectedItemId: 0,
  ownershipType: 'OWN',
  supplierId: 0,
  bags: '',
  grossWeight: '',
  tareWeight: '',
  enteredQuantity: '',
  unitId: 0,
  unitName: '',
  ratePerEnteredUnit: '',
  discountAmount: '0',
  extraChargesAmount: '0',
  extraChargesNote: '',
});

type PaymentMethod = 'CREDIT' | 'CASH' | 'BANK' | 'PARTIAL';

const PAYMENT_META: Record<PaymentMethod, { label: string; icon: React.ReactNode; badge: string }> = {
  CREDIT: { label: 'ادھار فروخت', icon: <CreditCard className="w-3.5 h-3.5" />, badge: 'badge-blue' },
  CASH: { label: 'نقد فروخت', icon: <Banknote className="w-3.5 h-3.5" />, badge: 'badge-green' },
  BANK: { label: 'بینک ٹرانسفر', icon: <ArrowLeftRight className="w-3.5 h-3.5" />, badge: 'badge-gray' },
  PARTIAL: { label: 'جزوی ادائیگی', icon: <Layers className="w-3.5 h-3.5" />, badge: 'badge-amber' },
};

/* ══════════════════════════════════════════
   Component
══════════════════════════════════════════ */
export const SalePage: React.FC = () => {
  /* ── master data ── */
  const [allItems, setAllItems] = useState<ItemBase[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [recentSales, setRecentSales] = useState<RecentSaleRecord[]>([]);

  // commission stock cache: supplierId → items list
  const [commissionStock, setCommissionStock] = useState<Record<number, CommissionStockItem[]>>({});
  const [commissionLoading, setCommissionLoading] = useState<Record<number, boolean>>({});

  /* ── UI state ── */
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string; invoiceNumber?: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [expandedSale, setExpandedSale] = useState<number | null>(null);
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<any | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);

  /* ── customer section ── */
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('existing');
  const [customerId, setCustomerId] = useState<number>(0);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [newCustBalance, setNewCustBalance] = useState('0.00');
  const [newCustAdvance, setNewCustAdvance] = useState('0.00');
  const [creatingCust, setCreatingCust] = useState(false);

  /* ── invoice header ── */
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CREDIT');
  const [paidAmount, setPaidAmount] = useState('0.00');
  const [expBardana, setExpBardana] = useState('');
  const [expCommission, setExpCommission] = useState('');
  const [expTulai, setExpTulai] = useState('');
  const [expRerhi, setExpRerhi] = useState('');
  const [expLoading, setExpLoading] = useState('');
  const [customExpenses, setCustomExpenses] = useState<Array<{ label: string; amount: string }>>([]);
  const [notes, setNotes] = useState('');

  /* ── line items ── */
  const [lines, setLines] = useState<SaleLine[]>([blankLine()]);

  /* ─────────────────── load ─────────────────── */
  const loadData = async () => {
    try {
      const [itemsData, customersData, suppliersData, salesData] = await Promise.all([
        api.get<ItemBase[]>('/items'),
        api.get<Customer[]>('/parties/customers'),
        api.get<Supplier[]>('/parties/suppliers'),
        api.get<RecentSaleRecord[]>('/sales'),
      ]);
      setAllItems(itemsData);
      setCustomers(customersData);
      setSuppliers(suppliersData);
      setRecentSales(salesData);
      if (customersData.length > 0 && !customerId) setCustomerId(customersData[0].id);
    } catch (err) { console.error(err); }
  };

  useEffect(() => { loadData(); }, []);

  /* ─────────────────── fetch commission stock for a supplier ─────────────────── */
  const fetchCommissionStock = async (supplierId: number) => {
    if (!supplierId || commissionStock[supplierId] !== undefined) return; // already cached
    setCommissionLoading((prev) => ({ ...prev, [supplierId]: true }));
    try {
      const data = await api.get<CommissionStockItem[]>(`/inventory/consignment-stock?supplierId=${supplierId}`);
      setCommissionStock((prev) => ({ ...prev, [supplierId]: data }));
    } catch (err) {
      console.error('Failed to fetch commission stock:', err);
      setCommissionStock((prev) => ({ ...prev, [supplierId]: [] }));
    } finally {
      setCommissionLoading((prev) => ({ ...prev, [supplierId]: false }));
    }
  };

  /* ─────────────────── customer creation ─────────────────── */
  const handleCreateCustomer = async () => {
    if (!newCustName.trim()) return;
    setCreatingCust(true);
    try {
      const code = `CUST-${newCustName.toUpperCase().replace(/\s+/g, '-').slice(0, 8)}-${Date.now().toString().slice(-4)}`;
      const created = await api.post<{ id: number; name: string }>('/parties/customers', {
        code,
        name: newCustName.trim(),
        phone: newCustPhone.trim() || '0000-0000000',
        address: newCustAddress.trim() || '',
        openingBalance: newCustBalance || '0.00',
        openingAdvance: newCustAdvance || '0.00',
      });
      await loadData();
      setCustomerId(created.id);
      setCustomerMode('existing');
      setNewCustName(''); setNewCustPhone(''); setNewCustAddress(''); setNewCustBalance('0.00'); setNewCustAdvance('0.00');
      setStatusMsg({ type: 'success', text: `گاہک "${created.name}" شامل کر کے منتخب کر لیا گیا۔` });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'گاہک شامل کرنے میں ناکامی' });
    } finally { setCreatingCust(false); }
  };

  /* ─────────────────── line helpers ─────────────────── */
  const addLine = () => setLines((prev) => [...prev, blankLine()]);
  const removeLine = (idx: number) => {
    if (lines.length > 1) setLines((prev) => prev.filter((_, i) => i !== idx));
  };
  const updateLine = (idx: number, patch: Partial<SaleLine>) =>
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  /* Bags / Gross / Tare -> auto Net Weight (KG) */
  const handleBagsChange = (idx: number, val: string) => {
    const line = lines[idx];
    const bagsNum = parseFloat(val) || 0;
    const grossNum = parseFloat(line.grossWeight) || 0;
    const patch: Partial<SaleLine> = { bags: val, tareWeight: val };
    if (line.grossWeight !== '' && grossNum > 0) {
      patch.enteredQuantity = Math.max(0, grossNum - bagsNum).toFixed(3).replace(/\.?0+$/, '');
    }
    updateLine(idx, patch);
  };

  const handleGrossChange = (idx: number, val: string) => {
    const line = lines[idx];
    const grossNum = parseFloat(val) || 0;
    const tareNum = parseFloat(line.tareWeight) || 0;
    const patch: Partial<SaleLine> = { grossWeight: val };
    if (val !== '') {
      patch.enteredQuantity = Math.max(0, grossNum - tareNum).toFixed(3).replace(/\.?0+$/, '');
    }
    updateLine(idx, patch);
  };

  const handleTareChange = (idx: number, val: string) => {
    const line = lines[idx];
    const grossNum = parseFloat(line.grossWeight) || 0;
    const tareNum = parseFloat(val) || 0;
    const patch: Partial<SaleLine> = { tareWeight: val };
    if (line.grossWeight !== '' && grossNum > 0) {
      patch.enteredQuantity = Math.max(0, grossNum - tareNum).toFixed(3).replace(/\.?0+$/, '');
    }
    updateLine(idx, patch);
  };

  /* pick item from dropdown */
  const selectItem = (idx: number, item: ItemBase | CommissionStockItem) => {
    updateLine(idx, {
      itemName: item.name,
      selectedItemId: item.id,
      unitId: item.baseUnit.id,
      unitName: item.baseUnit.name,
    });
    setOpenDropdown(null);
  };

  /* when ownership type changes on a line */
  const handleOwnershipChange = (idx: number, value: 'OWN' | 'CONSIGNMENT') => {
    // reset item selection when switching type so the wrong pool isn't used
    updateLine(idx, {
      ownershipType: value,
      supplierId: 0,
      itemName: '',
      selectedItemId: 0,
      unitId: 0,
      unitName: '',
    });
  };

  /* when supplier changes on a Commission line */
  const handleSupplierChange = (idx: number, supplierId: number) => {
    // reset item — must re-pick from the new supplier's pool
    updateLine(idx, {
      supplierId,
      itemName: '',
      selectedItemId: 0,
      unitId: 0,
      unitName: '',
    });
    if (supplierId) fetchCommissionStock(supplierId);
  };

  /* unit change */
  const handleUnitChange = (idx: number, unitId: number) => {
    const line = lines[idx];
    // find item from the right pool
    const pool = line.ownershipType === 'CONSIGNMENT' && line.supplierId
      ? (commissionStock[line.supplierId] ?? [])
      : allItems;
    const item = pool.find((i) => i.id === line.selectedItemId);
    if (!item) return;
    let unitName = item.baseUnit.name;
    if (unitId !== item.baseUnit.id) {
      const conv = item.conversions.find((c) => c.unitId === unitId);
      if (conv) unitName = conv.unit.name;
    }
    updateLine(idx, { unitId, unitName });
  };

  /* unit multiplier helper (e.g. 40 for MANN, 50 for BAG, 1 for KG) */
  const getLineUnitMultiplier = (line: SaleLine): number => {
    if (!line.selectedItemId) return 1;
    const pool = line.ownershipType === 'CONSIGNMENT' && line.supplierId
      ? (commissionStock[line.supplierId] ?? [])
      : allItems;
    const item = pool.find((i) => i.id === line.selectedItemId);
    if (!item || !line.unitId || line.unitId === item.baseUnit.id) return 1;
    const conv = item.conversions.find((c) => c.unitId === line.unitId);
    return conv ? (parseFloat(conv.multiplierToBase) || 1) : 1;
  };

  /* ─────────────────── totals ─────────────────── */
  const subtotal = lines.reduce((acc, l) => {
    const mult = getLineUnitMultiplier(l);
    const weightKg = parseFloat(l.enteredQuantity) || 0;
    const unitQty = mult > 1 ? weightKg / mult : weightKg;
    const rate = parseFloat(l.ratePerEnteredUnit) || 0;
    const disc = parseFloat(l.discountAmount) || 0;
    const lineExtra = parseFloat(l.extraChargesAmount) || 0;
    return acc + unitQty * rate - disc + lineExtra;
  }, 0);
  const bardanaNum = parseFloat(expBardana) || 0;
  const commissionExpNum = parseFloat(expCommission) || 0;
  const tulaiNum = parseFloat(expTulai) || 0;
  const rerhiNum = parseFloat(expRerhi) || 0;
  const loadingExpNum = parseFloat(expLoading) || 0;
  const customExpensesTotal = customExpenses.reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
  const totalBillExpenses = bardanaNum + commissionExpNum + tulaiNum + rerhiNum + loadingExpNum + customExpensesTotal;
  const totalBagsCount = lines.reduce((acc, l) => acc + (parseFloat(l.bags) || 0), 0);
  const grandTotal = subtotal + totalBillExpenses;

  /* ─────────────────── submit ─────────────────── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLoading(true);
    try {
      let effectiveCustomerId = customerId;
      if (customerMode === 'new') {
        if (!newCustName.trim()) throw new Error('گاہک کا پورا نام درج کریں۔');
        const code = `CUST-${newCustName.toUpperCase().replace(/\s+/g, '-').slice(0, 8)}-${Date.now().toString().slice(-4)}`;
        const created = await api.post<{ id: number; name: string }>('/parties/customers', {
          code,
          name: newCustName.trim(),
          phone: newCustPhone.trim() || '0000-0000000',
          address: newCustAddress.trim() || '',
          openingBalance: newCustBalance || '0.00',
          openingAdvance: newCustAdvance || '0.00',
        });
        effectiveCustomerId = created.id;
        setCustomerId(created.id);
        setCustomerMode('existing');
        setNewCustName(''); setNewCustPhone(''); setNewCustAddress(''); setNewCustBalance('0.00'); setNewCustAdvance('0.00');
      }
      if (!effectiveCustomerId) throw new Error('براہ کرم گاہک منتخب یا نیا شامل کریں۔');

      const notesArr: string[] = [];
      if (notes.trim()) notesArr.push(notes.trim());
      let totalLineExtra = 0;
      lines.forEach((l) => {
        if ((parseFloat(l.bags) || 0) > 0 || (parseFloat(l.grossWeight) || 0) > 0) {
          notesArr.push(
            `${l.itemName || 'جنس'}: ${l.bags || '0'} بوریاں | کل وزن ${l.grossWeight || l.enteredQuantity} کلوگرام - کاٹ ${l.tareWeight || '0'} کلوگرام = صافی وزن ${l.enteredQuantity} کلوگرام`
          );
        }
        const amt = parseFloat(l.extraChargesAmount) || 0;
        if (amt > 0) {
          totalLineExtra += amt;
          const desc = l.extraChargesNote.trim() ? l.extraChargesNote.trim() : 'اضافی اخراجات';
          notesArr.push(`${l.itemName || 'جنس'} اضافی: Rs.${amt.toFixed(2)} (${desc})`);
        }
      });
      if (bardanaNum > 0) notesArr.push(`Bardana: Rs.${bardanaNum.toFixed(2)}`);
      if (commissionExpNum > 0) notesArr.push(`Commission: Rs.${commissionExpNum.toFixed(2)}`);
      if (tulaiNum > 0) notesArr.push(`Tulai: Rs.${tulaiNum.toFixed(2)}`);
      if (rerhiNum > 0) notesArr.push(`Rerhi Kiraya: Rs.${rerhiNum.toFixed(2)}`);
      if (loadingExpNum > 0) notesArr.push(`Loading: Rs.${loadingExpNum.toFixed(2)}`);
      customExpenses.forEach((ce) => {
        const amt = parseFloat(ce.amount) || 0;
        if (amt > 0) {
          notesArr.push(`Extra (${ce.label.trim() || 'دیگر اخراجات'}): Rs.${amt.toFixed(2)}`);
        }
      });
      const totalExtraCharges = totalLineExtra + totalBillExpenses;
      const finalNotes = notesArr.join(' | ') || undefined;

      const res = await api.post<any>('/sales', {
        customerId: effectiveCustomerId,
        invoiceDate,
        paymentMethod,
        paidAmount: paymentMethod === 'PARTIAL'
          ? paidAmount
          : paymentMethod === 'CASH' || paymentMethod === 'BANK'
            ? grandTotal.toFixed(2)
            : '0.00',
        extraCharges: totalExtraCharges.toFixed(2),
        notes: finalNotes,
        items: lines.map((l) => {
          const mult = getLineUnitMultiplier(l);
          const weightKg = parseFloat(l.enteredQuantity) || 0;
          const unitQty = mult > 1 ? weightKg / mult : weightKg;
          return {
            itemId: Number(l.selectedItemId),
            ownershipType: l.ownershipType,
            supplierId: l.ownershipType === 'CONSIGNMENT' ? Number(l.supplierId) : undefined,
            enteredQuantity: unitQty.toFixed(6),
            unitId: Number(l.unitId),
            bags: l.bags && parseFloat(l.bags) > 0 ? l.bags : '0',
            ratePerEnteredUnit: l.ratePerEnteredUnit,
            discountAmount: l.discountAmount || '0.00',
          };
        }),
      });

      setStatusMsg({ type: 'success', text: `فروخت بل ${res.invoiceNumber} کامیابی سے محفوظ ہو گیا!`, invoiceNumber: res.invoiceNumber });
      setSelectedInvoiceForModal(res);
      setIsInvoiceModalOpen(true);
      setLines([blankLine()]);
      setExpBardana(''); setExpCommission(''); setExpTulai(''); setExpRerhi(''); setExpLoading('');
      setCustomExpenses([]); setNotes('');
      setPaidAmount('0.00'); setPaymentMethod('CREDIT');
      // clear commission cache so fresh stock is fetched next time
      setCommissionStock({});
      await loadData();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'فروخت بل محفوظ کرنے میں ناکامی' });
    } finally { setLoading(false); }
  };

  /* ─────────────────── delete ─────────────────── */
  const handleDeleteSale = (id: number, invoiceNum: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'فروخت بل منسوخ اور حذف کریں',
      message: `کیا آپ فروخت بل "${invoiceNum}" منسوخ اور حذف کرنا چاہتے ہیں؟\n\nاس سے کٹا ہوا تمام اسٹاک واپس بحال ہو جائے گا اور گاہک کا کھاتہ درست ہو جائے گا۔`,
      confirmLabel: 'جی ہاں، بل حذف کریں',
      isDestructive: true,
      onConfirm: async () => {
        // Optimistic UI update: instantly remove from table
        const backup = [...recentSales];
        setRecentSales((prev) => prev.filter((s) => s.id !== id));
        try {
          const res = await api.delete<{ message: string }>(`/sales/${id}`);
          setStatusMsg({ type: 'success', text: res.message || `بل ${invoiceNum} حذف کر دیا گیا۔` });
          setCommissionStock({});
          loadData();
        } catch (err) {
          setRecentSales(backup); // Rollback on error
          setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'بل حذف کرنے میں ناکامی' });
        }
      },
    });
  };

  /* ─────────────────── search filter for history ─────────────────── */
  const filteredSales = useMemo(() => {
    if (!historySearch.trim()) return recentSales;
    const q = historySearch.toLowerCase().trim();
    return recentSales.filter((s) => {
      const invMatch = (s.invoiceNumber || '').toLowerCase().includes(q);
      const custMatch =
        (s.customer?.name || '').toLowerCase().includes(q) ||
        (s.customer?.phone || '').includes(q);
      const payMatch = (s.paymentMethod || '').toLowerCase().includes(q);
      const notesMatch = (s.notes || '').toLowerCase().includes(q);
      const dateMatch = (s.invoiceDate || '').includes(q);
      const itemsMatch = s.items?.some(
        (it) =>
          (it.item?.name || '').toLowerCase().includes(q) ||
          (it.item?.code || '').toLowerCase().includes(q)
      );
      return invMatch || custMatch || payMatch || notesMatch || dateMatch || itemsMatch;
    });
  }, [recentSales, historySearch]);

  const selectedCustomer = customers.find((c) => c.id === Number(customerId));

  /* ══════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════ */
  return (
    <div className="page-wrapper" onClick={() => setOpenDropdown(null)}>

      {/* ── Page Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            <Receipt className="w-5 h-5 text-brand-400" />
            فروخت کاؤنٹر
          </h1>
          <p className="page-subtitle">فروخت کا بل بنائیں • اپنا مال اور کمیشن</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => loadData()} className="btn-secondary" type="button">
            <RefreshCw className="w-3.5 h-3.5" />تازہ کریں
          </button>
          <button type="button" onClick={() => setShowHistory((v) => !v)} className="btn-secondary">
            <History className="w-3.5 h-3.5" />
            سابقہ بل ({recentSales.length})
            {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {statusMsg?.invoiceNumber && (
            <button onClick={() => window.print()} className="btn-secondary" type="button">
              <Printer className="w-3.5 h-3.5 text-brand-400" />
              پرنٹ #{statusMsg.invoiceNumber}
            </button>
          )}
        </div>
      </div>

      {/* ── Status ── */}
      {statusMsg && (
        <div className={statusMsg.type === 'success' ? 'alert-success' : 'alert-error'}>
          {statusMsg.type === 'success'
            ? <CheckCircle className="w-4 h-4 flex-shrink-0" />
            : <ShieldAlert className="w-4 h-4 flex-shrink-0" />}
          <span>{statusMsg.text}</span>
          <button onClick={() => setStatusMsg(null)} className="mr-auto p-0.5 rounded hover:bg-black/10">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ══════════════════════════════════════════
          SALES HISTORY (OPENS DIRECTLY UNDER BUTTON)
      ══════════════════════════════════════════ */}
      {showHistory && (
        <div className="card animate-fade-in overflow-hidden">
          <div className="card-header flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-brand-400" />
              <h3 className="section-title">فروخت کا ریکارڈ</h3>
              <span className="text-xs text-gray-400 font-medium">
                ({filteredSales.length}{filteredSales.length !== recentSales.length ? ` از ${recentSales.length}` : ''} ریکارڈ)
              </span>
            </div>

            {/* Search Input */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="بل نمبر، گاہک، جنس یا فون تلاش کریں..."
                  className="form-input pr-8 pl-7 py-1 text-xs w-64 focus:ring-1 focus:ring-brand-500"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded cursor-pointer"
                    title="تلاش صاف کریں"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {recentSales.length === 0 ? (
            <p className="text-sm text-gray-400 italic py-10 text-center">ابھی کوئی فروخت درج نہیں ہوئی۔</p>
          ) : filteredSales.length === 0 ? (
            <div className="py-12 text-center text-gray-400 text-xs italic">
              کوئی فروخت بل "{historySearch}" سے نہیں ملا۔
            </div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto">
              <table className="table-base">
                <thead className="table-head sticky top-0 z-10 bg-gray-50 shadow-xs">
                  <tr>
                    <th className="table-th w-8"></th>
                    <th className="table-th">بل نمبر</th>
                    <th className="table-th">گاہک</th>
                    <th className="table-th">تاریخ</th>
                    <th className="table-th">قسم</th>
                    <th className="table-th text-left">کل رقم</th>
                    <th className="table-th text-left">وصول</th>
                    <th className="table-th text-left">بقایا</th>
                    <th className="table-th text-center w-20">عمل</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSales.map((s) => {
                    const isExpanded = expandedSale === s.id;
                    return (
                      <React.Fragment key={s.id}>
                        <tr className="table-row cursor-pointer hover:bg-brand-600/5"
                          onClick={() => setExpandedSale(isExpanded ? null : s.id)}>
                          <td className="table-td text-center">
                            {isExpanded
                              ? <ChevronUp className="w-3.5 h-3.5 text-gray-400 mx-auto" />
                              : <ChevronDown className="w-3.5 h-3.5 text-gray-400 mx-auto" />}
                          </td>
                          <td className="table-td font-mono font-bold text-brand-400 text-[11px]">{s.invoiceNumber}</td>
                          <td className="table-td text-gray-800 font-medium text-sm">
                            {s.customer?.name || '—'}
                            {s.customer?.phone && <span className="block text-[10px] text-gray-400" dir="ltr">{s.customer.phone}</span>}
                          </td>
                          <td className="table-td text-gray-500 text-xs">
                            {new Date(s.invoiceDate).toLocaleDateString('ur-PK', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </td>
                          <td className="table-td">
                            <span className={PAYMENT_META[s.paymentMethod as PaymentMethod]?.badge ?? 'badge-gray'}>
                              {PAYMENT_META[s.paymentMethod as PaymentMethod]?.label ?? s.paymentMethod}
                            </span>
                          </td>
                          <td className="table-td text-left font-mono font-bold text-gray-900">
                            Rs. {parseFloat(s.netInvoiceAmount).toFixed(2)}
                          </td>
                          <td className="table-td text-left font-mono text-green-600 font-semibold">
                            Rs. {parseFloat(s.paidAmount || '0').toFixed(2)}
                          </td>
                          <td className="table-td text-left font-mono font-bold">
                            <span className={parseFloat(s.remainingBalance || '0') > 0 ? 'text-rose-500' : 'text-green-600'}>
                              Rs. {parseFloat(s.remainingBalance || '0').toFixed(2)}
                            </span>
                          </td>
                          <td className="table-td text-center">
                            <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={async () => {
                                  const full = await api.get<any>(`/sales`);
                                  const inv = Array.isArray(full) ? full.find((x: any) => x.id === s.id) : null;
                                  setSelectedInvoiceForModal(inv || s);
                                  setIsInvoiceModalOpen(true);
                                }}
                                className="btn-ghost" title="بل دیکھیں">
                                <Eye className="w-3.5 h-3.5 text-gray-500 hover:text-brand-400" />
                              </button>
                              <button onClick={() => handleDeleteSale(s.id, s.invoiceNumber)}
                                disabled={loading} className="btn-ghost disabled:opacity-30" title="فروخت بل حذف کریں">
                                <Trash2 className="w-3.5 h-3.5 text-gray-400 hover:text-rose-400" />
                              </button>
                            </div>
                          </td>
                        </tr>

                      {/* Expanded detail */}
                      {isExpanded && (
                        <tr className="bg-brand-500/[0.03] border-t border-brand-500/10">
                          <td />
                          <td colSpan={8} className="py-4 px-6">
                            {s.notes && (
                              <p className="text-xs text-gray-500 mb-3 italic">📝 {s.notes}</p>
                            )}
                            <div className="overflow-x-auto rounded-xl border border-gray-200 mb-3">
                              <table className="w-full text-right text-xs">
                                <thead className="bg-gray-100 text-gray-500 font-semibold border-b border-gray-200">
                                  <tr>
                                    <th className="px-3 py-2">#</th>
                                    <th className="px-3 py-2">جنس</th>
                                      <th className="px-3 py-2">قسم</th>
                                      <th className="px-3 py-2 text-left">مقدار</th>
                                      <th className="px-3 py-2">اکائی</th>
                                      <th className="px-3 py-2 text-center">تعداد</th>
                                      <th className="px-3 py-2 text-left">نرخ</th>
                                      <th className="px-3 py-2 text-left">رعایت</th>
                                      <th className="px-3 py-2 text-left">صافی رقم</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100">
                                    {(s.items || []).map((it, i) => (
                                      <tr key={it.id || i} className="hover:bg-gray-50">
                                        <td className="px-3 py-2 text-gray-400">{i + 1}</td>
                                        <td className="px-3 py-2 font-semibold text-gray-800">{it.item?.name ?? '—'}</td>
                                        <td className="px-3 py-2">
                                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${it.ownershipType === 'CONSIGNMENT' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                                            {it.ownershipType === 'CONSIGNMENT' ? 'کمیشن' : 'اپنا مال'}
                                          </span>
                                        </td>
                                        <td className="px-3 py-2 text-left font-mono">{it.enteredQuantity}</td>
                                        <td className="px-3 py-2 text-gray-500">{it.enteredUnitName}</td>
                                        <td className="px-3 py-2 text-center font-mono text-amber-700 font-semibold">
                                          {parseFloat(it.bags || '0') > 0 ? parseFloat(it.bags || '0') : '—'}
                                        </td>
                                      <td className="px-3 py-2 text-left font-mono">Rs. {parseFloat(it.ratePerEnteredUnit || '0').toFixed(2)}</td>
                                      <td className="px-3 py-2 text-left font-mono text-rose-400">
                                        {parseFloat(it.discountAmount || '0') > 0 ? `Rs. ${parseFloat(it.discountAmount).toFixed(2)}` : '—'}
                                      </td>
                                      <td className="px-3 py-2 text-left font-mono font-bold text-gray-800">
                                        Rs. {parseFloat(it.netAmount || '0').toFixed(2)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div className="flex justify-end">
                              <div className="text-xs space-y-1 w-56">
                                {s.notes && s.notes.includes('Extra Charges:') && (() => {
                                  const m = s.notes.match(/Extra Charges: Rs\.([\d.]+)(?:\s*\(([^)]+)\))?/);
                                  if (!m) return null;
                                  return (
                                    <div className="flex justify-between text-amber-600">
                                      <span>اضافی اخراجات{m[2] ? ` (${m[2]})` : ''}:</span>
                                      <span className="font-mono">+ Rs. {parseFloat(m[1]).toFixed(2)}</span>
                                    </div>
                                  );
                                })()}
                                <div className="flex justify-between font-black text-gray-900 border-t border-gray-200 pt-1">
                                  <span>کل صافی رقم:</span>
                                  <span className="font-mono">Rs. {parseFloat(s.netInvoiceAmount).toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-green-600 font-semibold">
                                  <span>وصول شدہ:</span>
                                  <span className="font-mono">Rs. {parseFloat(s.paidAmount || '0').toFixed(2)}</span>
                                </div>
                                <div className={`flex justify-between font-bold border-t border-gray-200 pt-1 ${parseFloat(s.remainingBalance || '0') > 0 ? 'text-rose-500' : 'text-green-600'}`}>
                                  <span>بقایا:</span>
                                  <span className="font-mono">Rs. {parseFloat(s.remainingBalance || '0').toFixed(2)}</span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          SALE FORM
      ══════════════════════════════════════════ */}
      <form onSubmit={handleSubmit} className="card p-5 space-y-5" onClick={(e) => e.stopPropagation()}>

        {/* form header */}
        <div className="flex items-center gap-2 pb-3 border-b border-gray-200">
          <Receipt className="w-4 h-4 text-brand-400" />
          <h3 className="section-title">نیا فروخت بل</h3>
          <div className="mr-auto flex items-center gap-3">
            <span className="text-xs text-gray-400">کل میزان:</span>
            <span className="font-mono font-bold text-brand-400 text-sm bg-brand-600/10 border border-brand-600/20 px-3 py-1 rounded-lg">
              Rs. {grandTotal.toFixed(2)}
            </span>
          </div>
        </div>

        {/* ── Customer ── */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-3">
            <User className="w-4 h-4 text-brand-400" />
            <span className="text-xs font-bold text-gray-700">گاہک</span>
            <div className="mr-auto flex items-center gap-1 bg-gray-200 rounded-lg p-0.5">
              <button type="button" onClick={() => setCustomerMode('existing')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${customerMode === 'existing' ? 'bg-white text-brand-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                موجودہ گاہک
              </button>
              <button type="button" onClick={() => setCustomerMode('new')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition flex items-center gap-1 ${customerMode === 'new' ? 'bg-white text-brand-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                <UserPlus className="w-3 h-3" />نیا گاہک
              </button>
            </div>
          </div>

          {customerMode === 'existing' ? (
            <div className="space-y-2.5">
              <div className="flex items-end gap-4">
                <div className="flex-1 max-w-xs">
                  <label className="form-label">گاہک منتخب کریں</label>
                  <select required value={customerId} onChange={(e) => setCustomerId(Number(e.target.value))} className="form-select">
                    <option value={0} disabled>— گاہک منتخب کریں —</option>
                    {customers.map((c) => {
                      const bal = parseFloat(c.currentBalance || '0');
                      const tag = bal < 0 ? ` (ایڈوانس: Rs. ${Math.abs(bal).toFixed(0)})` : bal > 0 ? ` (بقایا: Rs. ${bal.toFixed(0)})` : '';
                      return <option key={c.id} value={c.id}>{c.name}{tag}</option>;
                    })}
                  </select>
                </div>
                {selectedCustomer && (() => {
                  const bal = parseFloat(selectedCustomer.currentBalance || '0');
                  const advance = Math.max(0, -bal);
                  const receivable = Math.max(0, bal);
                  return (
                    <div className="flex flex-col text-xs pb-1">
                      {advance > 0 ? (
                        <>
                          <span className="text-emerald-700 font-semibold">ایڈوانس موجود ہے</span>
                          <span className="font-mono font-bold text-sm text-emerald-600">
                            Rs. {advance.toFixed(2)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-gray-400">بقایا کھاتہ</span>
                          <span className={`font-mono font-bold text-sm ${receivable > 0 ? 'text-rose-500' : 'text-green-600'}`}>
                            Rs. {receivable.toFixed(2)}
                          </span>
                        </>
                      )}
                      {selectedCustomer.phone && <span className="text-gray-400 text-[10px]" dir="ltr">{selectedCustomer.phone}</span>}
                    </div>
                  );
                })()}
              </div>
              {selectedCustomer && parseFloat(selectedCustomer.currentBalance || '0') < 0 && grandTotal > 0 && (() => {
                const advance = Math.abs(parseFloat(selectedCustomer.currentBalance || '0'));
                const paidNow = paymentMethod === 'CASH' || paymentMethod === 'BANK'
                  ? grandTotal
                  : paymentMethod === 'PARTIAL'
                    ? (parseFloat(paidAmount) || 0)
                    : 0;
                const remainingFromBill = grandTotal - paidNow;
                const postBalance = -advance + remainingFromBill;
                const adjustedFromAdv = Math.min(advance, Math.max(0, remainingFromBill));
                return (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-[11px] text-emerald-900 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>پچھلا ایڈوانس: <strong className="font-mono">Rs. {advance.toFixed(2)}</strong></span>
                    <span>ایڈوانس سے کٹوتی: <strong className="font-mono text-emerald-700">Rs. {adjustedFromAdv.toFixed(2)}</strong></span>
                    <span>
                      {postBalance < 0
                        ? <>بل کے بعد باقی ایڈوانس: <strong className="font-mono text-emerald-700">Rs. {Math.abs(postBalance).toFixed(2)}</strong></>
                        : postBalance > 0
                        ? <>بل کے بعد باقی قابلِ وصول: <strong className="font-mono text-rose-600">Rs. {postBalance.toFixed(2)}</strong></>
                        : <>بل کے بعد کھاتہ: <strong className="font-mono">Rs. 0.00 (برابر)</strong></>}
                    </span>
                  </div>
                );
              })()}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div>
                  <label className="form-label">پورا نام *</label>
                  <input type="text" value={newCustName} onChange={(e) => setNewCustName(e.target.value)} placeholder="گاہک کا نام" className="form-input" />
                </div>
                <div>
                  <label className="form-label">فون نمبر</label>
                  <input type="text" value={newCustPhone} onChange={(e) => setNewCustPhone(e.target.value)} placeholder="03xx-xxxxxxx" dir="ltr" className="form-input" />
                </div>
                <div>
                  <label className="form-label">پتہ</label>
                  <input type="text" value={newCustAddress} onChange={(e) => setNewCustAddress(e.target.value)} placeholder="شہر / علاقہ" className="form-input" />
                </div>
                <div>
                  <label className="form-label">سابقہ بقایا / لینا (اختیاری)</label>
                  <DecimalInput value={newCustBalance} onChange={(e) => setNewCustBalance(e.target.value)} placeholder="0.00" className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label text-emerald-700">ایڈوانس / پیشگی (اختیاری)</label>
                  <DecimalInput value={newCustAdvance} onChange={(e) => setNewCustAdvance(e.target.value)} placeholder="0.00" className="form-input font-mono border-emerald-300" />
                </div>
              </div>
              <button type="button" onClick={handleCreateCustomer} disabled={!newCustName.trim() || creatingCust} className="btn-primary">
                <UserPlus className="w-3.5 h-3.5" />
                {creatingCust ? 'بن رہا ہے…' : 'نیا گاہک بنائیں اور منتخب کریں'}
              </button>
            </div>
          )}
        </div>

        {/* ── Invoice Header ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="form-label">فروخت کی تاریخ</label>
            <input type="date" required value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="form-input" />
          </div>
          <div>
            <label className="form-label">ادائیگی کی قسم</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="form-select">
              <option value="CREDIT">ادھار فروخت (بعد میں وصولی)</option>
              <option value="CASH">نقد فروخت (فوری وصولی)</option>
              <option value="BANK">بینک ٹرانسفر</option>
              <option value="PARTIAL">جزوی ادائیگی (نقد + ادھار)</option>
            </select>
          </div>
          {paymentMethod === 'PARTIAL' && (
            <div>
              <label className="form-label">وصول شدہ رقم (روپے)</label>
              <DecimalInput value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="form-input font-mono" placeholder="0.00" />
            </div>
          )}
          <div>
            <label className="form-label">تفصیل / نوٹ (اختیاری)</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ریمارکس لکھیں…" className="form-input" />
          </div>
        </div>

        {/* ── Info banner ── */}
        <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700">
          <Package className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            <strong>اپنا مال:</strong> کوئی بھی دستیاب جنس منتخب کریں۔ &nbsp;|&nbsp;
            <strong>کمیشن:</strong> پہلے سپلائر منتخب کریں — صرف اسی سپلائر کا جمع شدہ امانت مال فہرست میں نظر آئے گا۔
          </span>
        </div>

        {/* ══ Line Items ══ */}
        <div className="space-y-3">
          {lines.map((line, idx) => {
            const isCommission = line.ownershipType === 'CONSIGNMENT';

            /* ── item pool for this line ── */
            let itemPool: (ItemBase | CommissionStockItem)[] = [];
            let poolLoading = false;
            let noStockWarning = false;

            if (isCommission) {
              if (line.supplierId) {
                poolLoading = !!commissionLoading[line.supplierId];
                itemPool = commissionStock[line.supplierId] ?? [];
                noStockWarning = !poolLoading && commissionStock[line.supplierId] !== undefined && itemPool.length === 0;
              }
            } else {
              // Bug #3 Fix: Own Stock tab should ONLY show own-stock items (not pure commission/consignment items)
              itemPool = allItems.filter((i: any) => {
                const catName = (i.category?.name || '').toLowerCase();
                const hasOwnStock = parseFloat(i.ownStockRemaining || '0') > 0;
                return hasOwnStock || (!catName.includes('consign') && !catName.includes('commis'));
              });
            }

            /* filter by typed text */
            const filteredPool = line.itemName
              ? itemPool.filter((i) => i.name.toLowerCase().includes(line.itemName.toLowerCase()))
              : itemPool;

            /* find the currently selected item from pool */
            const selectedItem = line.selectedItemId
              ? itemPool.find((i) => i.id === line.selectedItemId) ?? null
              : null;

            /* commission stock shows qty + bags in base unit */
            const commissionQty = isCommission && selectedItem
              ? (selectedItem as CommissionStockItem).totalRemainingBaseQty
              : null;
            const commissionBags = isCommission && selectedItem
              ? (selectedItem as CommissionStockItem).totalRemainingBags
              : null;

            const unitMultiplier = getLineUnitMultiplier(line);
            const rawWeightKg = parseFloat(line.enteredQuantity) || 0;
            const convertedUnitQty = unitMultiplier > 1 ? rawWeightKg / unitMultiplier : rawWeightKg;
            const lineTotal =
              convertedUnitQty * (parseFloat(line.ratePerEnteredUnit) || 0) -
              (parseFloat(line.discountAmount) || 0) +
              (parseFloat(line.extraChargesAmount) || 0);

            return (
              <div key={idx} className={`border rounded-xl p-3 space-y-3 relative ${isCommission ? 'bg-amber-50/60 border-amber-200' : 'bg-gray-50 border-gray-200'}`}>

                {/* ─ row header ─ */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold text-gray-500 bg-gray-200 rounded px-1.5 py-0.5">
                    جنس #{idx + 1}
                  </span>

                  {/* Ownership type toggle */}
                  <div className="flex items-center gap-1 bg-gray-200 rounded-lg p-0.5">
                    <button type="button"
                      onClick={() => handleOwnershipChange(idx, 'OWN')}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${!isCommission ? 'bg-white text-brand-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                      اپنا مال
                    </button>
                    <button type="button"
                      onClick={() => handleOwnershipChange(idx, 'CONSIGNMENT')}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${isCommission ? 'bg-amber-500 text-white shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                      کمیشن
                    </button>
                  </div>

                  {/* Supplier picker — shown only for Commission lines */}
                  {isCommission && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={line.supplierId || ''}
                        onChange={(e) => handleSupplierChange(idx, Number(e.target.value))}
                        className="form-select w-44 py-1 text-xs"
                        required={isCommission}
                      >
                        <option value="">— سپلائر منتخب کریں —</option>
                        {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                      {poolLoading && (
                        <span className="text-[10px] text-amber-600 animate-pulse">اسٹاک لوڈ ہو رہا ہے…</span>
                      )}
                    </div>
                  )}

                  {/* no stock warning */}
                  {noStockWarning && (
                    <span className="flex items-center gap-1 text-[10px] text-rose-500 font-semibold">
                      <AlertCircle className="w-3 h-3" />
                      اس سپلائر کا کمیشن اسٹاک موجود نہیں
                    </span>
                  )}

                  <div className="mr-auto flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-brand-400">Rs. {lineTotal.toFixed(2)}</span>
                    <button type="button" onClick={() => removeLine(idx)} disabled={lines.length === 1}
                      className="p-1 rounded hover:bg-rose-500/10 text-gray-400 hover:text-rose-400 disabled:opacity-20 transition">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* ─ main fields ─ */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">

                  {/* Item search with autocomplete */}
                  <div className="col-span-2 relative">
                    <label className="form-label">
                      {isCommission ? 'کمیشن جنس' : 'جنس / پروڈکٹ'}
                      {isCommission && !line.supplierId && (
                        <span className="mr-1 text-amber-500 font-normal">(پہلے سپلائر منتخب کریں)</span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      value={line.itemName}
                      disabled={isCommission && !line.supplierId}
                      onChange={(e) => {
                        updateLine(idx, { itemName: e.target.value, selectedItemId: 0, unitId: 0, unitName: '' });
                        setOpenDropdown(idx);
                      }}
                      onFocus={() => setOpenDropdown(idx)}
                      placeholder={isCommission && !line.supplierId ? 'پہلے سپلائر منتخب کریں…' : 'جنس تلاش کرنے کے لیے لکھیں…'}
                      className={`form-input ${line.selectedItemId ? 'border-green-400 ring-1 ring-green-400/30' : ''} ${isCommission && !line.supplierId ? 'opacity-50 cursor-not-allowed' : ''}`}
                      autoComplete="off"
                    />

                    {/* dropdown */}
                    {openDropdown === idx && (!isCommission || line.supplierId > 0) && (
                      <div
                        className="absolute z-30 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-56 overflow-y-auto"
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        {poolLoading ? (
                          <p className="p-3 text-xs text-amber-500 italic">سپلائر کا اسٹاک لوڈ ہو رہا ہے…</p>
                        ) : filteredPool.length === 0 ? (
                          <p className="p-3 text-xs text-gray-400 italic">
                            {isCommission ? 'اس سپلائر کا کوئی کمیشن اسٹاک موجود نہیں۔' : 'کوئی ملتی جلتی جنس نہیں ملی۔'}
                          </p>
                        ) : (
                          filteredPool.slice(0, 25).map((item) => {
                            const qty = isCommission
                              ? (item as CommissionStockItem).totalRemainingBaseQty
                              : (item as ItemBase).ownStockRemaining;
                            const bagsQty = isCommission
                              ? (item as CommissionStockItem).totalRemainingBags
                              : (item as ItemBase).ownBagsRemaining;
                            return (
                              <button key={item.id} type="button"
                                className="w-full text-right px-3 py-2 text-xs hover:bg-brand-600/10 flex items-center justify-between gap-2 border-b border-gray-50 last:border-0"
                                onClick={() => selectItem(idx, item)}>
                                <span className="font-semibold text-gray-800">{item.name}</span>
                                <span className="text-gray-400 font-mono text-[10px] shrink-0 flex items-center gap-1">
                                  {qty !== undefined && (
                                    <span className={`font-bold ${parseFloat(qty) <= 0 ? 'text-rose-500' : 'text-green-600'}`}>
                                      {parseFloat(qty).toFixed(1)} {item.baseUnit.name} دستیاب
                                    </span>
                                  )}
                                  {bagsQty !== undefined && parseFloat(bagsQty) > 0 && (
                                    <span className="font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1 rounded">
                                      {parseFloat(bagsQty)} تعداد
                                    </span>
                                  )}
                                  {qty === undefined && item.baseUnit.name}
                                  {item.conversions.length > 0 && (
                                    <span className="text-gray-300 mr-1">
                                      / {item.conversions.map((c) => c.unit.name).join(' / ')}
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}

                    {/* selected item qty info */}
                    {isCommission && commissionQty && line.selectedItemId > 0 && (
                      <span className="text-[10px] text-green-600 font-semibold mt-0.5 block">
                        دستیاب کمیشن اسٹاک: {parseFloat(commissionQty).toFixed(2)} {selectedItem?.baseUnit.name}
                        {commissionBags && parseFloat(commissionBags) > 0 && (
                          <span className="text-amber-700 font-bold mr-2">• باقی تعداد: {parseFloat(commissionBags)}</span>
                        )}
                      </span>
                    )}
                    {!isCommission && line.selectedItemId > 0 && selectedItem && (
                      <span className={`text-[10px] font-semibold mt-0.5 block ${
                        parseFloat((selectedItem as ItemBase).ownStockRemaining || '0') <= 0 ? 'text-rose-500' : 'text-green-600'
                      }`}>
                        دستیاب اپنا مال: {parseFloat((selectedItem as ItemBase).ownStockRemaining || '0').toFixed(2)} {selectedItem.baseUnit.name}
                        {parseFloat((selectedItem as ItemBase).ownBagsRemaining || '0') > 0 && (
                          <span className="text-amber-700 font-bold mr-2">• باقی تعداد: {parseFloat((selectedItem as ItemBase).ownBagsRemaining || '0')}</span>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Unit */}
                  <div>
                    <label className="form-label">اکائی</label>
                    {selectedItem && selectedItem.conversions.length > 0 ? (
                      <select value={line.unitId} onChange={(e) => handleUnitChange(idx, Number(e.target.value))} className="form-select">
                        <option value={selectedItem.baseUnit.id}>{selectedItem.baseUnit.name} (بنیادی)</option>
                        {selectedItem.conversions.map((c) => (
                          <option key={c.unitId} value={c.unitId}>
                            {c.unit.name} ({parseFloat(c.multiplierToBase)} کلوگرام)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input type="text" value={line.unitName || '—'} readOnly
                        className="form-input bg-gray-50 text-gray-500 cursor-not-allowed" />
                    )}
                  </div>

                  {/* Bags (Tadad) */}
                  <div>
                    <label className="form-label">تعداد (بوریاں)</label>
                    <DecimalInput min="0"
                      value={line.bags}
                      onChange={(e) => handleBagsChange(idx, e.target.value)}
                      className="form-input font-mono" placeholder="0" />
                  </div>

                  {/* Gross Weight (KG) */}
                  <div>
                    <label className="form-label">کل وزن ({selectedItem?.baseUnit.name || 'کلوگرام'})</label>
                    <DecimalInput min="0"
                      value={line.grossWeight}
                      onChange={(e) => handleGrossChange(idx, e.target.value)}
                      className="form-input font-mono" placeholder="0.00" />
                  </div>

                  {/* Tare / Kaat (KG) */}
                  <div>
                    <label className="form-label">کاٹ / باردانہ (کلوگرام)</label>
                    <DecimalInput min="0"
                      value={line.tareWeight}
                      onChange={(e) => handleTareChange(idx, e.target.value)}
                      className="form-input font-mono text-rose-600" placeholder="0" />
                  </div>
                </div>

                {/* ─ Net Weight, Rate, Discount, Line Extra ─ */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
                  {/* Net Weight (KG) */}
                  <div className="col-span-2 md:col-span-1">
                    <label className="form-label text-brand-700 font-bold">
                      {unitMultiplier > 1
                        ? `صافی وزن (${selectedItem?.baseUnit.name || 'کلوگرام'}) *`
                        : `صافی مقدار (${selectedItem?.baseUnit.name || 'کلوگرام'}) *`}
                    </label>
                    <DecimalInput required min="0.001"
                      value={line.enteredQuantity}
                      onChange={(e) => updateLine(idx, { enteredQuantity: e.target.value })}
                      className="form-input font-mono font-bold border-brand-300 bg-white" placeholder="0.000" />
                  </div>

                  {/* Rate */}
                  <div>
                    <label className="form-label">
                      نرخ (روپے{line.unitName ? ` / ${line.unitName}` : ''}) *
                    </label>
                    <DecimalInput required min="0"
                      value={line.ratePerEnteredUnit}
                      onChange={(e) => updateLine(idx, { ratePerEnteredUnit: e.target.value })}
                      className="form-input font-mono font-bold" placeholder="0.00" />
                  </div>

                  {/* Discount */}
                  <div>
                    <label className="form-label">رعایت (روپے)</label>
                    <DecimalInput min="0"
                      value={line.discountAmount}
                      onChange={(e) => updateLine(idx, { discountAmount: e.target.value })}
                      className="form-input font-mono text-sm" placeholder="0.00" />
                  </div>

                  {/* Line Extra */}
                  <div>
                    <label className="form-label">اضافی خرچ (روپے)</label>
                    <DecimalInput min="0"
                      value={line.extraChargesAmount}
                      onChange={(e) => updateLine(idx, { extraChargesAmount: e.target.value })}
                      className="form-input font-mono text-sm" placeholder="0.00" />
                  </div>

                  {/* Line Extra Note */}
                  <div className="col-span-2">
                    <label className="form-label">اضافی خرچ کی تفصیل</label>
                    <input type="text"
                      value={line.extraChargesNote}
                      onChange={(e) => updateLine(idx, { extraChargesNote: e.target.value })}
                      className="form-input text-sm" placeholder="اختیاری تفصیل…" />
                  </div>
                </div>

                {/* Live conversion & line calculation hint */}
                <div className="flex items-center justify-between text-xs text-gray-500 pt-0.5 flex-wrap gap-2">
                  <div>
                    {unitMultiplier > 1 && rawWeightKg > 0 && (
                      <span className="font-semibold text-brand-600">
                        = {convertedUnitQty.toFixed(4)} {line.unitName} ({rawWeightKg} {selectedItem?.baseUnit.name || 'KG'} ÷ {unitMultiplier})
                      </span>
                    )}
                  </div>
                  <div>
                    جنس کی کل رقم = {unitMultiplier > 1 ? `${convertedUnitQty.toFixed(4)} ${line.unitName}` : 'مقدار'} × نرخ − رعایت + اضافی =&nbsp;
                    <span className="font-mono font-bold text-gray-800">Rs. {lineTotal.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            );
          })}

          <button type="button" onClick={addLine} className="btn-secondary w-fit">
            <Plus className="w-3.5 h-3.5" />مزید جنس شامل کریں
          </button>
        </div>

        {/* ── Bill Expenses (Mandi Standard + Manual) ── */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs font-bold text-gray-700">
              بل کے اخراجات / اضافی چارجز
            </p>
            <div className="flex items-center gap-2">
              {totalBillExpenses > 0 && (
                <span className="text-xs font-mono font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
                  کل اخراجات: + Rs. {totalBillExpenses.toFixed(2)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setCustomExpenses((prev) => [...prev, { label: '', amount: '' }])}
                className="btn-secondary py-1 px-2.5 text-xs"
              >
                <Plus className="w-3 h-3" /> دیگر خرچ شامل کریں
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div>
              <label className="form-label">باردانہ</label>
              <DecimalInput min="0" value={expBardana}
                onChange={(e) => setExpBardana(e.target.value)} className="form-input font-mono" placeholder="0" />
            </div>
            <div>
              <label className="form-label">کمیشن</label>
              <DecimalInput min="0" value={expCommission}
                onChange={(e) => setExpCommission(e.target.value)} className="form-input font-mono" placeholder="0" />
            </div>
            <div>
              <label className="form-label">تلائی</label>
              <DecimalInput min="0" value={expTulai}
                onChange={(e) => setExpTulai(e.target.value)} className="form-input font-mono" placeholder="0" />
            </div>
            <div>
              <label className="form-label">ریڑھی کرایہ</label>
              <DecimalInput min="0" value={expRerhi}
                onChange={(e) => setExpRerhi(e.target.value)} className="form-input font-mono" placeholder="0" />
            </div>
            <div>
              <label className="form-label">لوڈنگ</label>
              <DecimalInput min="0" value={expLoading}
                onChange={(e) => setExpLoading(e.target.value)} className="form-input font-mono" placeholder="0" />
            </div>
          </div>

          {/* Custom / Manual Expenses */}
          {customExpenses.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-gray-200">
              <p className="text-[11px] font-semibold text-gray-500">دیگر / دستی اخراجات</p>
              {customExpenses.map((ce, cIdx) => (
                <div key={cIdx} className="flex items-center gap-2 max-w-lg">
                  <input
                    type="text"
                    value={ce.label}
                    onChange={(e) =>
                      setCustomExpenses((prev) =>
                        prev.map((item, i) => (i === cIdx ? { ...item, label: e.target.value } : item))
                      )
                    }
                    className="form-input text-xs flex-1"
                    placeholder="خرچ کا نام (مثلاً منشیانہ، مزدوری، صدقہ…)"
                  />
                  <DecimalInput
                    min="0"
                    value={ce.amount}
                    onChange={(e) =>
                      setCustomExpenses((prev) =>
                        prev.map((item, i) => (i === cIdx ? { ...item, amount: e.target.value } : item))
                      )
                    }
                    className="form-input font-mono text-xs w-36"
                    placeholder="رقم (روپے)"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomExpenses((prev) => prev.filter((_, i) => i !== cIdx))}
                    className="p-1.5 rounded hover:bg-rose-500/10 text-gray-400 hover:text-rose-500 transition"
                    title="خرچ ختم کریں"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Totals Summary ── */}
        <div className="flex justify-end">
          <div className="w-80 space-y-1.5 text-sm border-t-2 border-gray-200 pt-3">
            {totalBagsCount > 0 && (
              <div className="flex justify-between text-gray-500 text-xs">
                <span>کل تعداد (بوریاں):</span>
                <span className="font-mono font-bold">{totalBagsCount}</span>
              </div>
            )}
            <div className="flex justify-between text-gray-600">
              <span>اجناس کا کل:</span>
              <span className="font-mono">Rs. {subtotal.toFixed(2)}</span>
            </div>
            {bardanaNum > 0 && (
              <div className="flex justify-between text-amber-600 text-xs">
                <span>+ باردانہ:</span>
                <span className="font-mono">Rs. {bardanaNum.toFixed(2)}</span>
              </div>
            )}
            {commissionExpNum > 0 && (
              <div className="flex justify-between text-amber-600 text-xs">
                <span>+ کمیشن:</span>
                <span className="font-mono">Rs. {commissionExpNum.toFixed(2)}</span>
              </div>
            )}
            {tulaiNum > 0 && (
              <div className="flex justify-between text-amber-600 text-xs">
                <span>+ تلائی:</span>
                <span className="font-mono">Rs. {tulaiNum.toFixed(2)}</span>
              </div>
            )}
            {rerhiNum > 0 && (
              <div className="flex justify-between text-amber-600 text-xs">
                <span>+ ریڑھی کرایہ:</span>
                <span className="font-mono">Rs. {rerhiNum.toFixed(2)}</span>
              </div>
            )}
            {loadingExpNum > 0 && (
              <div className="flex justify-between text-amber-600 text-xs">
                <span>+ لوڈنگ:</span>
                <span className="font-mono">Rs. {loadingExpNum.toFixed(2)}</span>
              </div>
            )}
            {customExpenses.map((ce, cIdx) => {
              const amt = parseFloat(ce.amount) || 0;
              if (amt <= 0) return null;
              return (
                <div key={cIdx} className="flex justify-between text-amber-600 text-xs">
                  <span>+ {ce.label.trim() || 'دیگر اخراجات'}:</span>
                  <span className="font-mono">Rs. {amt.toFixed(2)}</span>
                </div>
              );
            })}
            <div className="flex justify-between font-black text-gray-900 border-t border-gray-300 pt-2 text-base">
              <span>کل میزان:</span>
              <span className="font-mono text-brand-500">Rs. {grandTotal.toFixed(2)}</span>
            </div>
            {paymentMethod === 'PARTIAL' && (
              <>
                <div className="flex justify-between text-green-600 font-semibold">
                  <span>ابھی وصول شدہ:</span>
                  <span className="font-mono">Rs. {(parseFloat(paidAmount) || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-rose-500 font-semibold">
                  <span>باقی (ادھار):</span>
                  <span className="font-mono">Rs. {(grandTotal - (parseFloat(paidAmount) || 0)).toFixed(2)}</span>
                </div>
              </>
            )}
            {(paymentMethod === 'CASH' || paymentMethod === 'BANK') && (
              <div className="flex justify-between text-green-600 font-semibold">
                <span>مکمل وصول شدہ:</span>
                <span className="font-mono">Rs. {grandTotal.toFixed(2)}</span>
              </div>
            )}
            {paymentMethod === 'CREDIT' && (
              <div className="flex justify-between text-rose-500 font-semibold">
                <span>ادھار کھاتہ میں شامل:</span>
                <span className="font-mono">Rs. {grandTotal.toFixed(2)}</span>
              </div>
            )}
            {selectedCustomer && parseFloat(selectedCustomer.currentBalance || '0') < 0 && (paymentMethod === 'CREDIT' || paymentMethod === 'PARTIAL') && (() => {
              const adv = Math.abs(parseFloat(selectedCustomer.currentBalance || '0'));
              const billDue = paymentMethod === 'CREDIT' ? grandTotal : Math.max(0, grandTotal - (parseFloat(paidAmount) || 0));
              const cut = Math.min(adv, billDue);
              const netAfter = billDue - cut;
              const remAdv = adv - cut;
              return (
                <div className="mt-1 pt-1.5 border-t border-emerald-200 space-y-1 text-xs">
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>ایڈوانس کٹوتی (خودکار):</span>
                    <span className="font-mono">- Rs. {cut.toFixed(2)}</span>
                  </div>
                  {netAfter > 0 ? (
                    <div className="flex justify-between text-rose-600 font-bold">
                      <span>باقی وصول طلب:</span>
                      <span className="font-mono">Rs. {netAfter.toFixed(2)}</span>
                    </div>
                  ) : (
                    <div className="flex justify-between text-emerald-600 font-bold">
                      <span>باقی ایڈوانس:</span>
                      <span className="font-mono">Rs. {remAdv.toFixed(2)}</span>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>

        {/* ── Submit ── */}
        <div className="flex items-center justify-between pt-1 border-t border-gray-100">
          <span className={`${PAYMENT_META[paymentMethod].badge} flex items-center gap-1`}>
            {PAYMENT_META[paymentMethod].icon}
            {PAYMENT_META[paymentMethod].label}
          </span>
          <button
            type="submit"
            disabled={loading || !customerId || lines.some((l) => !l.selectedItemId)}
            className="btn-primary px-6 py-2.5"
          >
            <Receipt className="w-4 h-4" />
            {loading ? 'بل محفوظ ہو رہا ہے…' : 'فروخت بل محفوظ کریں'}
          </button>
        </div>
      </form>

      <InvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        type="sale"
        invoice={selectedInvoiceForModal}
      />

      {/* Confirmation Modal — avoids native window.confirm Electron input freeze */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
