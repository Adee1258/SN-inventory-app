import React, { useEffect, useState, useMemo } from 'react';
import {
  ShoppingCart,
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
  Building2,
  RefreshCw,
  History,
  Banknote,
  CreditCard,
  ArrowLeftRight,
  Layers,
  Search,
} from 'lucide-react';
import { api } from '../api/client.js';
import { InvoiceModal } from '../components/invoices/InvoiceModal.js';
import { ConfirmModal, type ConfirmDialogState } from '../components/common/ConfirmModal.js';
import { DecimalInput } from '../components/common/DecimalInput.js';

/* ─── Types ─── */
interface Item {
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
  totalStockRemaining?: string;
  ownBagsRemaining?: string;
  totalBagsRemaining?: string;
}

interface Unit {
  id: number;
  name: string;
  code: string;
  symbol: string;
  isBaseUnit: boolean;
}

interface Category {
  id: number;
  name: string;
}

interface Supplier {
  id: number;
  name: string;
  code: string;
  phone?: string;
  address?: string;
  currentBalanceOwn: string;
  currentBalanceConsignment: string;
}

interface PurchaseRecord {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  paymentMethod: string;
  netLandedAmount: string;
  paidAmount?: string;
  remainingBalance?: string;
  notes?: string;
  supplier?: { name: string; phone?: string };
  items?: Array<{
    id: number;
    enteredQuantity: string;
    enteredUnitName: string;
    bags?: string;
    ratePerEnteredUnit: string;
    grossAmount: string;
    discountAmount: string;
    netLandedAmount: string;
    freightAllocated?: string;
    loadingAllocated?: string;
    item?: { name: string; code: string };
  }>;
}

/* ─── Line item in the purchase form ─── */
interface PurchaseLine {
  itemName: string;
  selectedItemId: number;
  bags: string;
  grossWeight: string;
  tareWeight: string;
  enteredQuantity: string;
  unitId: number;
  unitName: string;
  ratePerEnteredUnit: string;
  discountAmount: string;
  extraChargesAmount: string;
  extraChargesNote: string;
}

const blankLine = (defaultUnitId = 0, defaultUnitName = ''): PurchaseLine => ({
  itemName: '',
  selectedItemId: 0,
  bags: '',
  grossWeight: '',
  tareWeight: '',
  enteredQuantity: '',
  unitId: defaultUnitId,
  unitName: defaultUnitName,
  ratePerEnteredUnit: '',
  discountAmount: '0',
  extraChargesAmount: '0',
  extraChargesNote: '',
});

type PaymentMethod = 'CREDIT' | 'CASH' | 'BANK' | 'PARTIAL';

const PAYMENT_META: Record<PaymentMethod, { label: string; icon: React.ReactNode; badge: string }> = {
  CREDIT: { label: 'ادھار خریداری', icon: <CreditCard className="w-3.5 h-3.5" />, badge: 'badge-blue' },
  CASH: { label: 'نقد خریداری', icon: <Banknote className="w-3.5 h-3.5" />, badge: 'badge-green' },
  BANK: { label: 'بینک ٹرانسفر', icon: <ArrowLeftRight className="w-3.5 h-3.5" />, badge: 'badge-gray' },
  PARTIAL: { label: 'جزوی ادائیگی', icon: <Layers className="w-3.5 h-3.5" />, badge: 'badge-amber' },
};

/* ══════════════════════════════════════════
   Component
══════════════════════════════════════════ */
export const PurchasePage: React.FC = () => {
  /* ── master data ── */
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseHistory, setPurchaseHistory] = useState<PurchaseRecord[]>([]);

  /* ── UI state ── */
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string; invoiceNumber?: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [expandedRecord, setExpandedRecord] = useState<number | null>(null);
  const [selectedInvoiceForModal, setSelectedInvoiceForModal] = useState<any | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);

  /* ── supplier section ── */
  const [supplierMode, setSupplierMode] = useState<'existing' | 'new'>('existing');
  const [supplierId, setSupplierId] = useState<number>(0);
  const [newSuppName, setNewSuppName] = useState('');
  const [newSuppPhone, setNewSuppPhone] = useState('');
  const [newSuppAddress, setNewSuppAddress] = useState('');
  const [newSuppBalance, setNewSuppBalance] = useState('0.00');
  const [newSuppAdvance, setNewSuppAdvance] = useState('0.00');
  const [creatingSupp, setCreatingSupp] = useState(false);

  /* ── invoice header ── */
  const [invoiceNumber, setInvoiceNumber] = useState(`PUR-${Date.now().toString().slice(-6)}`);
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
  const [lines, setLines] = useState<PurchaseLine[]>([blankLine()]);

  /* ─────────────────── load ─────────────────── */
  const loadData = async () => {
    try {
      const [itemsData, unitsData, catsData, suppliersData, purchasesData] = await Promise.all([
        api.get<Item[]>('/items'),
        api.get<Unit[]>('/items/units'),
        api.get<Category[]>('/items/categories'),
        api.get<Supplier[]>('/parties/suppliers'),
        api.get<PurchaseRecord[]>('/purchases'),
      ]);
      setAllItems(itemsData);
      setUnits(unitsData);
      setCategories(catsData);
      setSuppliers(suppliersData);
      setPurchaseHistory(purchasesData);
      if (suppliersData.length > 0 && !supplierId) setSupplierId(suppliersData[0].id);

      const baseUnit = unitsData.find((u) => u.isBaseUnit) ?? unitsData[0];
      setLines((prev) =>
        prev.map((l) => ({
          ...l,
          unitId: l.unitId || (baseUnit?.id ?? 0),
          unitName: l.unitName || (baseUnit?.name ?? 'KG'),
        }))
      );
    } catch (err) { console.error(err); }
  };

  useEffect(() => { loadData(); }, []);

  /* ─────────────────── supplier creation ─────────────────── */
  const handleCreateSupplier = async () => {
    if (!newSuppName.trim()) return;
    setCreatingSupp(true);
    try {
      const code = `SUPP-${newSuppName.toUpperCase().replace(/\s+/g, '-').slice(0, 8)}-${Date.now().toString().slice(-4)}`;
      const created = await api.post<{ id: number; name: string }>('/parties/suppliers', {
        code,
        name: newSuppName.trim(),
        phone: newSuppPhone.trim() || '0000-0000000',
        address: newSuppAddress.trim() || '',
        openingBalanceOwn: newSuppBalance || '0.00',
        openingAdvanceOwn: newSuppAdvance || '0.00',
        openingBalanceConsignment: '0.00',
      });
      await loadData();
      setSupplierId(created.id);
      setSupplierMode('existing');
      setNewSuppName(''); setNewSuppPhone(''); setNewSuppAddress(''); setNewSuppBalance('0.00'); setNewSuppAdvance('0.00');
      setStatusMsg({ type: 'success', text: `سپلائر "${created.name}" شامل کر کے منتخب کر لیا گیا۔` });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'سپلائر شامل کرنے میں ناکامی' });
    } finally { setCreatingSupp(false); }
  };

  /* ─────────────────── line helpers ─────────────────── */
  const addLine = () => {
    const baseUnit = units.find((u) => u.isBaseUnit) ?? units[0];
    setLines((prev) => [...prev, blankLine(baseUnit?.id ?? 0, baseUnit?.name ?? 'KG')]);
  };

  const removeLine = (idx: number) => {
    if (lines.length > 1) setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateLine = (idx: number, patch: Partial<PurchaseLine>) =>
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  /* Bags / Gross / Tare -> auto Net Weight (KG) */
  const handleBagsChange = (idx: number, val: string) => {
    const line = lines[idx];
    const bagsNum = parseFloat(val) || 0;
    const grossNum = parseFloat(line.grossWeight) || 0;
    const patch: Partial<PurchaseLine> = { bags: val, tareWeight: val };
    if (line.grossWeight !== '' && grossNum > 0) {
      patch.enteredQuantity = Math.max(0, grossNum - bagsNum).toFixed(3).replace(/\.?0+$/, '');
    }
    updateLine(idx, patch);
  };

  const handleGrossChange = (idx: number, val: string) => {
    const line = lines[idx];
    const grossNum = parseFloat(val) || 0;
    const tareNum = parseFloat(line.tareWeight) || 0;
    const patch: Partial<PurchaseLine> = { grossWeight: val };
    if (val !== '') {
      patch.enteredQuantity = Math.max(0, grossNum - tareNum).toFixed(3).replace(/\.?0+$/, '');
    }
    updateLine(idx, patch);
  };

  const handleTareChange = (idx: number, val: string) => {
    const line = lines[idx];
    const grossNum = parseFloat(line.grossWeight) || 0;
    const tareNum = parseFloat(val) || 0;
    const patch: Partial<PurchaseLine> = { tareWeight: val };
    if (line.grossWeight !== '' && grossNum > 0) {
      patch.enteredQuantity = Math.max(0, grossNum - tareNum).toFixed(3).replace(/\.?0+$/, '');
    }
    updateLine(idx, patch);
  };

  const selectItem = (idx: number, item: Item) => {
    updateLine(idx, {
      itemName: item.name,
      selectedItemId: item.id,
      unitId: item.baseUnit.id,
      unitName: item.baseUnit.name,
    });
    setOpenDropdown(null);
  };

  const handleUnitChange = (idx: number, unitId: number) => {
    const line = lines[idx];
    const u = units.find((x) => x.id === unitId);
    let unitName = u?.name || '';
    if (line.selectedItemId > 0) {
      const item = allItems.find((i) => i.id === line.selectedItemId);
      if (item) {
        if (unitId === item.baseUnit.id) unitName = item.baseUnit.name;
        else {
          const conv = item.conversions?.find((c) => c.unitId === unitId);
          if (conv) unitName = conv.unit.name;
        }
      }
    }
    updateLine(idx, { unitId, unitName });
  };

  /* unit multiplier helper (e.g. 40 for MANN, 50 for BAG, 1 for KG) */
  const getLineUnitMultiplier = (line: PurchaseLine): number => {
    if (!line.unitId) return 1;
    if (line.selectedItemId > 0) {
      const item = allItems.find((i) => i.id === line.selectedItemId);
      if (item) {
        if (line.unitId === item.baseUnit.id) return 1;
        const conv = item.conversions?.find((c) => c.unitId === line.unitId);
        if (conv) return parseFloat(conv.multiplierToBase) || 1;
      }
    }
    const u = units.find((x) => x.id === line.unitId);
    if (u) {
      if (u.isBaseUnit) return 1;
      const code = u.code.toUpperCase();
      if (code === 'MANN') return 40;
      if (code === 'BAG') return 50;
    }
    for (const it of allItems) {
      const conv = it.conversions?.find((c) => c.unitId === line.unitId);
      if (conv) return parseFloat(conv.multiplierToBase) || 1;
    }
    return 1;
  };

  /* ─────────────────── totals ─────────────────── */
  const subtotal = lines.reduce((acc, l) => {
    const mult = getLineUnitMultiplier(l);
    const weightKg = parseFloat(l.enteredQuantity) || 0;
    const unitQty = mult > 1 ? weightKg / mult : weightKg;
    return (
      acc +
      unitQty * (parseFloat(l.ratePerEnteredUnit) || 0) -
      (parseFloat(l.discountAmount) || 0) +
      (parseFloat(l.extraChargesAmount) || 0)
    );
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

  /* ── Resolve item (Existing vs New on-the-fly) ── */
  const resolveItem = async (l: PurchaseLine): Promise<{ itemId: number; unitId: number }> => {
    const name = l.itemName.trim();
    if (!name) throw new Error('ہر سطر میں جنس کا نام لکھنا ضروری ہے۔');

    // 1. Agar dropdown se select kiya tha
    if (l.selectedItemId > 0) {
      const item = allItems.find((it) => it.id === l.selectedItemId);
      const chosenUnitId = l.unitId || (item?.baseUnit.id ?? units[0]?.id ?? 1);

      // Agar user ne non-base unit (jaise Mann) select ki hai jo item ke conversions mein nahi hai to auto-add karo
      if (item && chosenUnitId !== item.baseUnit.id) {
        const hasConv = item.conversions?.some((c) => c.unitId === chosenUnitId);
        if (!hasConv) {
          let multiplier = '40.000000';
          for (const it of allItems) {
            const conv = it.conversions?.find((c) => c.unitId === chosenUnitId);
            if (conv) {
              multiplier = conv.multiplierToBase;
              break;
            }
          }
          await api.put(`/items/${item.id}`, {
            conversions: [{ unitId: chosenUnitId, multiplierToBase: multiplier }],
          });
        }
      }

      return { itemId: l.selectedItemId, unitId: chosenUnitId };
    }

    // 2. Agar naam manually likha hai lekin allItems mein exact match karta hai
    const existing = allItems.find((it) => it.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) {
      const chosenUnitId = l.unitId || existing.baseUnit.id;
      if (chosenUnitId !== existing.baseUnit.id) {
        const hasConv = existing.conversions?.some((c) => c.unitId === chosenUnitId);
        if (!hasConv) {
          let multiplier = '40.000000';
          for (const it of allItems) {
            const conv = it.conversions?.find((c) => c.unitId === chosenUnitId);
            if (conv) {
              multiplier = conv.multiplierToBase;
              break;
            }
          }
          await api.put(`/items/${existing.id}`, {
            conversions: [{ unitId: chosenUnitId, multiplierToBase: multiplier }],
          });
        }
      }
      return { itemId: existing.id, unitId: chosenUnitId };
    }

    // 3. Naya Item create karo on-the-fly
    // Bug #1 Fix: Don't auto-select "Consignment Items" as default — pick first non-consignment category
    const defaultCategoryId = (
      categories.find(c => !c.name.toLowerCase().includes('consign') && !c.name.toLowerCase().includes('commis'))
      ?? categories[0]
    )?.id;
    if (!defaultCategoryId) throw new Error('سرور پر کوئی جنس کی قسم (کیٹیگری) موجود نہیں ہے۔');

    const kgUnit = units.find((u) => u.isBaseUnit);
    const trueBaseUnitId = kgUnit?.id || units[0]?.id;
    if (!trueBaseUnitId) throw new Error('سرور پر کوئی اکائی (یونٹ) موجود نہیں ہے۔');

    const selectedUnitId = l.unitId || trueBaseUnitId;
    const isNonBaseUnit = selectedUnitId !== trueBaseUnitId;

    let conversions: Array<{ unitId: number; multiplierToBase: string }> = [];
    if (isNonBaseUnit) {
      let multiplier = '40.000000'; // Default Mann = 40 KG
      for (const it of allItems) {
        const conv = it.conversions?.find((c) => c.unitId === selectedUnitId);
        if (conv) {
          multiplier = conv.multiplierToBase;
          break;
        }
      }
      conversions = [{ unitId: selectedUnitId, multiplierToBase: multiplier }];
    }

    const code = `PUR-${name.toUpperCase().replace(/\s+/g, '-').slice(0, 10)}-${Date.now().toString().slice(-4)}`;
    const created = await api.post<{ id: number }>('/items', {
      code,
      name,
      categoryId: defaultCategoryId,
      baseUnitId: trueBaseUnitId, // HAMESHA KG
      minStockLevel: '0.000000',
      conversions: conversions.length > 0 ? conversions : undefined,
    });

    return { itemId: created.id, unitId: selectedUnitId };
  };

  /* ─────────────────── submit ─────────────────── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setLoading(true);
    try {
      let effectiveSupplierId = supplierId;
      if (supplierMode === 'new') {
        if (!newSuppName.trim()) throw new Error('سپلائر کا پورا نام درج کریں۔');
        const code = `SUPP-${newSuppName.toUpperCase().replace(/\s+/g, '-').slice(0, 8)}-${Date.now().toString().slice(-4)}`;
        const created = await api.post<{ id: number; name: string }>('/parties/suppliers', {
          code,
          name: newSuppName.trim(),
          phone: newSuppPhone.trim() || '0000-0000000',
          address: newSuppAddress.trim() || '',
          openingBalanceOwn: newSuppBalance || '0.00',
          openingAdvanceOwn: newSuppAdvance || '0.00',
          openingBalanceConsignment: '0.00',
        });
        effectiveSupplierId = created.id;
        setSupplierId(created.id);
        setSupplierMode('existing');
        setNewSuppName(''); setNewSuppPhone(''); setNewSuppAddress(''); setNewSuppBalance('0.00'); setNewSuppAdvance('0.00');
      }
      if (!effectiveSupplierId) throw new Error('براہ کرم سپلائر منتخب یا نیا شامل کریں۔');

      // Line items validation
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (!l.itemName.trim()) {
          setStatusMsg({ type: 'error', text: `جنس نمبر ${i + 1}: جنس کا نام لکھنا ضروری ہے۔` });
          setLoading(false);
          return;
        }
        const qty = parseFloat(l.enteredQuantity);
        if (!(qty > 0)) {
          setStatusMsg({ type: 'error', text: `جنس نمبر ${i + 1} (${l.itemName}): مقدار صفر سے زیادہ ہونی چاہیے۔` });
          setLoading(false);
          return;
        }
        const rate = parseFloat(l.ratePerEnteredUnit);
        if (!(rate > 0)) {
          setStatusMsg({ type: 'error', text: `جنس نمبر ${i + 1} (${l.itemName}): خریداری نرخ صفر سے زیادہ ہونا چاہیے۔` });
          setLoading(false);
          return;
        }
      }

      const notesArr: string[] = [];
      if (notes.trim()) notesArr.push(notes.trim());
      // line-level bags/tare & extra charges descriptions
      lines.forEach((l, i) => {
        if ((parseFloat(l.bags) || 0) > 0 || (parseFloat(l.grossWeight) || 0) > 0) {
          notesArr.push(
            `${l.itemName || `جنس ${i + 1}`}: ${l.bags || '0'} بوریاں | کل وزن ${l.grossWeight || l.enteredQuantity} کلوگرام - کاٹ ${l.tareWeight || '0'} کلوگرام = صافی وزن ${l.enteredQuantity} کلوگرام`
          );
        }
        const amt = parseFloat(l.extraChargesAmount) || 0;
        if (amt > 0) {
          const desc = l.extraChargesNote.trim() ? l.extraChargesNote.trim() : 'اضافی اخراجات';
          notesArr.push(`جنس ${i + 1} (${l.itemName}) – ${desc}: Rs.${amt.toFixed(2)}`);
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
      const finalNotes = notesArr.join(' | ') || undefined;

      // Calculate total gross across lines to allocate header expenses
      let totalGross = 0;
      lines.forEach((l) => {
        const mult = getLineUnitMultiplier(l);
        const weightKg = parseFloat(l.enteredQuantity) || 0;
        const unitQty = mult > 1 ? weightKg / mult : weightKg;
        const rate = parseFloat(l.ratePerEnteredUnit) || 0;
        totalGross += unitQty * rate;
      });

      // Resolve items and prepare lines for backend
      const resolvedLines = await Promise.all(
        lines.map(async (l) => {
          const { itemId, unitId } = await resolveItem(l);
          const mult = getLineUnitMultiplier(l);
          const weightKg = parseFloat(l.enteredQuantity) || 0;
          const unitQty = mult > 1 ? weightKg / mult : weightKg;
          const lineGross = unitQty * (parseFloat(l.ratePerEnteredUnit) || 0);
          const lineExtra = parseFloat(l.extraChargesAmount) || 0;

          // Proportional share of header expenses if entered
          let allocatedHeaderExtra = 0;
          if (totalBillExpenses > 0 && totalGross > 0) {
            allocatedHeaderExtra = (lineGross / totalGross) * totalBillExpenses;
          } else if (totalBillExpenses > 0 && lines.length > 0) {
            allocatedHeaderExtra = totalBillExpenses / lines.length;
          }

          const totalLineFreight = lineExtra + allocatedHeaderExtra;

          return {
            itemId,
            enteredQuantity: unitQty.toFixed(6),
            unitId,
            bags: l.bags && parseFloat(l.bags) > 0 ? l.bags : '0',
            ratePerEnteredUnit: l.ratePerEnteredUnit,
            discountAmount: l.discountAmount || '0.00',
            freightAllocation: totalLineFreight > 0 ? totalLineFreight.toFixed(4) : '0.0000',
            loadingAllocation: '0.0000',
          };
        })
      );

      const res = await api.post<any>('/purchases', {
        supplierId: Number(effectiveSupplierId),
        invoiceNumber,
        invoiceDate,
        paymentMethod,
        paidAmount:
          paymentMethod === 'PARTIAL'
            ? paidAmount
            : paymentMethod === 'CASH' || paymentMethod === 'BANK'
              ? grandTotal.toFixed(2)
              : '0.00',
        notes: finalNotes,
        items: resolvedLines,
      });

      setStatusMsg({
        type: 'success',
        text: `خریداری بل ${res.invoiceNumber ?? invoiceNumber} کامیابی سے محفوظ ہو گیا! (${resolvedLines.length} اجناس)`,
        invoiceNumber: res.invoiceNumber ?? invoiceNumber,
      });
      setSelectedInvoiceForModal(res);
      setIsInvoiceModalOpen(true);
      const baseUnit = units.find((u) => u.isBaseUnit) ?? units[0];
      setLines([blankLine(baseUnit?.id ?? 0, baseUnit?.name ?? 'KG')]);
      setExpBardana(''); setExpCommission(''); setExpTulai(''); setExpRerhi(''); setExpLoading('');
      setCustomExpenses([]); setNotes('');
      setPaidAmount('0.00'); setPaymentMethod('CREDIT');
      setInvoiceNumber(`PUR-${Date.now().toString().slice(-6)}`);
      await loadData();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'خریداری بل محفوظ کرنے میں ناکامی' });
    } finally { setLoading(false); }
  };

  /* ─────────────────── delete ─────────────────── */
  const handleDeletePurchase = (id: number, invoiceNum: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'خریداری بل حذف کریں',
      message: `کیا آپ خریداری بل "${invoiceNum}" حذف کرنا چاہتے ہیں؟\n\nاس سے اسٹاک بیچز واپس ہو جائیں گے اور سپلائر کا کھاتہ بحال ہو جائے گا۔`,
      confirmLabel: 'جی ہاں، بل حذف کریں',
      isDestructive: true,
      onConfirm: async () => {
        // Optimistic UI update: instantly remove from table
        const backup = [...purchaseHistory];
        setPurchaseHistory((prev) => prev.filter((p) => p.id !== id));
        try {
          const res = await api.delete<{ message: string; data?: { message: string } }>(`/purchases/${id}`);
          setStatusMsg({ type: 'success', text: res.message || res.data?.message || `بل ${invoiceNum} حذف کر دیا گیا۔` });
          loadData();
        } catch (err) {
          setPurchaseHistory(backup); // Rollback on error
          setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'بل حذف کرنے میں ناکامی' });
        }
      },
    });
  };

  /* ─────────────────── search filter for history ─────────────────── */
  const filteredPurchases = useMemo(() => {
    if (!historySearch.trim()) return purchaseHistory;
    const q = historySearch.toLowerCase().trim();
    return purchaseHistory.filter((p) => {
      const invMatch = (p.invoiceNumber || '').toLowerCase().includes(q);
      const suppMatch =
        (p.supplier?.name || '').toLowerCase().includes(q) ||
        (p.supplier?.phone || '').includes(q);
      const payMatch = (p.paymentMethod || '').toLowerCase().includes(q);
      const notesMatch = (p.notes || '').toLowerCase().includes(q);
      const dateMatch = (p.invoiceDate || '').includes(q);
      const itemsMatch = p.items?.some(
        (it) =>
          (it.item?.name || '').toLowerCase().includes(q) ||
          (it.item?.code || '').toLowerCase().includes(q)
      );
      return invMatch || suppMatch || payMatch || notesMatch || dateMatch || itemsMatch;
    });
  }, [purchaseHistory, historySearch]);

  const selectedSupplier = suppliers.find((s) => s.id === Number(supplierId));

  /* ══════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════ */
  return (
    <div className="page-wrapper" onClick={() => setOpenDropdown(null)}>

      {/* ── Page Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            <ShoppingCart className="w-5 h-5 text-brand-400" />
            خریداری کاؤنٹر
          </h1>
          <p className="page-subtitle">خریداری کا بل بنائیں • سپلائر کھاتہ خودکار اپڈیٹ ہوگا</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => loadData()} className="btn-secondary" type="button">
            <RefreshCw className="w-3.5 h-3.5" />تازہ کریں
          </button>
          <button type="button" onClick={() => setShowHistory((v) => !v)} className="btn-secondary">
            <History className="w-3.5 h-3.5" />
            سابقہ بل ({purchaseHistory.length})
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
          PURCHASE HISTORY (OPENS DIRECTLY UNDER BUTTON)
      ══════════════════════════════════════════ */}
      {showHistory && (
        <div id="purchase-history-section" className="card animate-fade-in overflow-hidden">
          <div className="card-header flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-sky-400" />
              <h3 className="section-title">خریداری کا ریکارڈ</h3>
              <span className="text-xs text-gray-400 font-medium">
                ({filteredPurchases.length}{filteredPurchases.length !== purchaseHistory.length ? ` از ${purchaseHistory.length}` : ''} ریکارڈ)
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
                  placeholder="بل نمبر، سپلائر، جنس یا فون تلاش کریں..."
                  className="form-input pr-8 pl-7 py-1 text-xs w-64 focus:ring-1 focus:ring-sky-500"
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

          {purchaseHistory.length === 0 ? (
            <p className="text-sm text-gray-400 italic py-10 text-center">ابھی تک کوئی خریداری درج نہیں ہوئی۔</p>
          ) : filteredPurchases.length === 0 ? (
            <div className="py-12 text-center text-gray-400 text-xs italic">
              کوئی خریداری بل "{historySearch}" سے نہیں ملا۔
            </div>
          ) : (
            <div className="max-h-[560px] overflow-y-auto">
              <table className="table-base">
                <thead className="table-head sticky top-0 z-10 bg-gray-50 shadow-xs">
                  <tr>
                    <th className="table-th w-8"></th>
                    <th className="table-th">بل نمبر</th>
                    <th className="table-th">سپلائر</th>
                    <th className="table-th">تاریخ</th>
                    <th className="table-th">قسم ادائیگی</th>
                    <th className="table-th text-left">کل رقم</th>
                    <th className="table-th text-left">ادا شدہ</th>
                    <th className="table-th text-left">بقایا</th>
                    <th className="table-th text-center w-20">عمل</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPurchases.map((p) => {
                  const isExpanded = expandedRecord === p.id;
                  return (
                    <React.Fragment key={p.id}>
                      <tr className="table-row cursor-pointer hover:bg-sky-500/5"
                        onClick={() => setExpandedRecord(isExpanded ? null : p.id)}>
                        <td className="table-td text-center">
                          {isExpanded
                            ? <ChevronUp className="w-3.5 h-3.5 text-gray-400 mx-auto" />
                            : <ChevronDown className="w-3.5 h-3.5 text-gray-400 mx-auto" />}
                        </td>
                        <td className="table-td font-mono font-bold text-sky-400 text-[11px]">{p.invoiceNumber}</td>
                        <td className="table-td text-gray-800 font-medium text-sm">
                          {p.supplier?.name || '—'}
                          {p.supplier?.phone && <span className="block text-[10px] text-gray-400" dir="ltr">{p.supplier.phone}</span>}
                        </td>
                        <td className="table-td text-gray-500 text-xs">
                          {new Date(p.invoiceDate).toLocaleDateString('ur-PK', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="table-td">
                          <span className={PAYMENT_META[p.paymentMethod as PaymentMethod]?.badge ?? 'badge-gray'}>
                            {PAYMENT_META[p.paymentMethod as PaymentMethod]?.label ?? p.paymentMethod}
                          </span>
                        </td>
                        <td className="table-td text-left font-mono font-bold text-gray-900">
                          Rs. {parseFloat(p.netLandedAmount).toFixed(2)}
                        </td>
                        <td className="table-td text-left font-mono text-green-600 font-semibold">
                          Rs. {parseFloat(p.paidAmount || '0').toFixed(2)}
                        </td>
                        <td className="table-td text-left font-mono font-bold">
                          <span className={parseFloat(p.remainingBalance || '0') > 0 ? 'text-rose-500' : 'text-green-600'}>
                            Rs. {parseFloat(p.remainingBalance || '0').toFixed(2)}
                          </span>
                        </td>
                        <td className="table-td text-center">
                          <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={async () => {
                                const full = await api.get<any>(`/purchases/${p.id}`);
                                setSelectedInvoiceForModal(full);
                                setIsInvoiceModalOpen(true);
                              }}
                              className="btn-ghost" title="بل دیکھیں">
                              <Eye className="w-3.5 h-3.5 text-gray-500 hover:text-sky-400" />
                            </button>
                            <button onClick={() => handleDeletePurchase(p.id, p.invoiceNumber)}
                              disabled={loading} className="btn-ghost disabled:opacity-30" title="خریداری بل حذف کریں">
                              <Trash2 className="w-3.5 h-3.5 text-gray-400 hover:text-rose-400" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Expanded detail */}
                      {isExpanded && (
                        <tr className="bg-sky-500/[0.03] border-t border-sky-500/10">
                          <td />
                          <td colSpan={8} className="py-4 px-6">
                            {p.notes && (
                              <p className="text-xs text-gray-500 mb-3 italic">📝 {p.notes}</p>
                            )}
                            <div className="overflow-x-auto rounded-xl border border-gray-200 mb-3">
                              <table className="w-full text-right text-xs">
                                <thead className="bg-gray-100 text-gray-500 font-semibold border-b border-gray-200">
                                  <tr>
                                    <th className="px-3 py-2">#</th>
                                      <th className="px-3 py-2">جنس</th>
                                      <th className="px-3 py-2 text-left">مقدار</th>
                                      <th className="px-3 py-2">اکائی</th>
                                      <th className="px-3 py-2 text-center">تعداد</th>
                                      <th className="px-3 py-2 text-left">نرخ</th>
                                      <th className="px-3 py-2 text-left">رعایت</th>
                                      <th className="px-3 py-2 text-left">اضافی</th>
                                      <th className="px-3 py-2 text-left">صافی رقم</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100">
                                    {(!p.items || p.items.length === 0) ? (
                                      <tr>
                                        <td colSpan={9} className="px-3 py-4 text-center text-gray-400 italic">
                                          اس خریداری بل میں کوئی جنس درج نہیں ہے۔
                                        </td>
                                      </tr>
                                    ) : (
                                      p.items.map((it, i) => (
                                        <tr key={it.id || i} className="hover:bg-gray-50">
                                          <td className="px-3 py-2 text-gray-400">{i + 1}</td>
                                          <td className="px-3 py-2 font-semibold text-gray-800">{it.item?.name ?? '—'}</td>
                                          <td className="px-3 py-2 text-left font-mono">{it.enteredQuantity}</td>
                                          <td className="px-3 py-2 text-gray-500">{it.enteredUnitName}</td>
                                          <td className="px-3 py-2 text-center font-mono text-amber-700 font-semibold">
                                            {parseFloat(it.bags || '0') > 0 ? parseFloat(it.bags || '0') : '—'}
                                          </td>
                                        <td className="px-3 py-2 text-left font-mono">Rs. {parseFloat(it.ratePerEnteredUnit || '0').toFixed(2)}</td>
                                        <td className="px-3 py-2 text-left font-mono text-rose-400">
                                          {parseFloat(it.discountAmount || '0') > 0 ? `Rs. ${parseFloat(it.discountAmount).toFixed(2)}` : '—'}
                                        </td>
                                        <td className="px-3 py-2 text-left font-mono text-amber-600">
                                          {parseFloat(it.freightAllocated || '0') > 0
                                            ? `Rs. ${parseFloat(it.freightAllocated!).toFixed(2)}`
                                            : '—'}
                                        </td>
                                        <td className="px-3 py-2 text-left font-mono font-bold text-gray-800">
                                          Rs. {parseFloat(it.netLandedAmount || '0').toFixed(2)}
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                            <div className="flex justify-end">
                              <div className="text-xs space-y-1 w-56">
                                {p.notes && p.notes.includes('Extra Charges:') && (() => {
                                  const m = p.notes.match(/Extra Charges: Rs\.([\d.]+)(?:\s*\(([^)]+)\))?/);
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
                                  <span className="font-mono">Rs. {parseFloat(p.netLandedAmount).toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-green-600 font-semibold">
                                  <span>ادا شدہ:</span>
                                  <span className="font-mono">Rs. {parseFloat(p.paidAmount || '0').toFixed(2)}</span>
                                </div>
                                <div className={`flex justify-between font-bold border-t border-gray-200 pt-1 ${parseFloat(p.remainingBalance || '0') > 0 ? 'text-rose-500' : 'text-green-600'}`}>
                                  <span>بقایا (واجب الادا):</span>
                                  <span className="font-mono">Rs. {parseFloat(p.remainingBalance || '0').toFixed(2)}</span>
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
          PURCHASE FORM
      ══════════════════════════════════════════ */}
      <form onSubmit={handleSubmit} className="card p-5 space-y-5" onClick={(e) => e.stopPropagation()}>

        {/* form header */}
        <div className="flex items-center gap-2 pb-3 border-b border-gray-200">
          <ShoppingCart className="w-4 h-4 text-brand-400" />
          <h3 className="section-title">نیا خریداری بل</h3>
          <div className="mr-auto flex items-center gap-3">
            <span className="text-xs text-gray-400">کل میزان:</span>
            <span className="font-mono font-bold text-sky-400 text-sm bg-sky-500/10 border border-sky-500/20 px-3 py-1 rounded-lg">
              Rs. {grandTotal.toFixed(2)}
            </span>
          </div>
        </div>

        {/* ── Supplier ── */}
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Building2 className="w-4 h-4 text-brand-400" />
            <span className="text-xs font-bold text-gray-700">سپلائر / بیوپاری</span>
            <div className="mr-auto flex items-center gap-1 bg-gray-200 rounded-lg p-0.5">
              <button type="button" onClick={() => setSupplierMode('existing')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition ${supplierMode === 'existing' ? 'bg-white text-brand-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                موجودہ سپلائر
              </button>
              <button type="button" onClick={() => setSupplierMode('new')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition flex items-center gap-1 ${supplierMode === 'new' ? 'bg-white text-brand-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                <UserPlus className="w-3 h-3" />نیا سپلائر
              </button>
            </div>
          </div>

          {supplierMode === 'existing' ? (
            <div className="space-y-2.5">
              <div className="flex items-end gap-4">
                <div className="flex-1 max-w-xs">
                  <label className="form-label">سپلائر منتخب کریں</label>
                  <select required value={supplierId} onChange={(e) => setSupplierId(Number(e.target.value))} className="form-select">
                    <option value={0} disabled>— سپلائر منتخب کریں —</option>
                    {suppliers.map((s) => {
                      const bal = parseFloat(s.currentBalanceOwn || '0');
                      const tag = bal < 0 ? ` (ایڈوانس: Rs. ${Math.abs(bal).toFixed(0)})` : bal > 0 ? ` (واجب: Rs. ${bal.toFixed(0)})` : '';
                      return <option key={s.id} value={s.id}>{s.name} ({s.code}){tag}</option>;
                    })}
                  </select>
                </div>
                {selectedSupplier && (() => {
                  const balOwn = parseFloat(selectedSupplier.currentBalanceOwn || '0');
                  const advance = Math.max(0, -balOwn);
                  const payable = Math.max(0, balOwn);
                  return (
                    <div className="flex flex-col text-xs pb-1">
                      {advance > 0 ? (
                        <>
                          <span className="text-emerald-700 font-semibold">بیوپاری کے پاس ایڈوانس</span>
                          <span className="font-mono font-bold text-sm text-emerald-600">
                            Rs. {advance.toFixed(2)}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-gray-400">واجب الادا رقم</span>
                          <span className={`font-mono font-bold text-sm ${payable > 0 ? 'text-rose-500' : 'text-green-600'}`}>
                            Rs. {payable.toFixed(2)}
                          </span>
                        </>
                      )}
                      {selectedSupplier.phone && <span className="text-gray-400 text-[10px]" dir="ltr">{selectedSupplier.phone}</span>}
                    </div>
                  );
                })()}
              </div>
              {selectedSupplier && parseFloat(selectedSupplier.currentBalanceOwn || '0') < 0 && grandTotal > 0 && (() => {
                const advance = Math.abs(parseFloat(selectedSupplier.currentBalanceOwn || '0'));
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
                    <span>ایڈوانس سے ایڈجسٹ: <strong className="font-mono text-emerald-700">Rs. {adjustedFromAdv.toFixed(2)}</strong></span>
                    <span>
                      {postBalance < 0
                        ? <>بل کے بعد باقی ایڈوانس: <strong className="font-mono text-emerald-700">Rs. {Math.abs(postBalance).toFixed(2)}</strong></>
                        : postBalance > 0
                        ? <>بل کے بعد باقی واجب الادا: <strong className="font-mono text-rose-600">Rs. {postBalance.toFixed(2)}</strong></>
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
                  <input type="text" value={newSuppName} onChange={(e) => setNewSuppName(e.target.value)} placeholder="سپلائر کا نام" className="form-input" />
                </div>
                <div>
                  <label className="form-label">فون نمبر</label>
                  <input type="text" value={newSuppPhone} onChange={(e) => setNewSuppPhone(e.target.value)} placeholder="03xx-xxxxxxx" dir="ltr" className="form-input" />
                </div>
                <div>
                  <label className="form-label">پتہ</label>
                  <input type="text" value={newSuppAddress} onChange={(e) => setNewSuppAddress(e.target.value)} placeholder="شہر / علاقہ" className="form-input" />
                </div>
                <div>
                  <label className="form-label">ابتدائی بقایا / دینا (اختیاری)</label>
                  <DecimalInput value={newSuppBalance} onChange={(e) => setNewSuppBalance(e.target.value)} placeholder="0.00" className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label text-emerald-700">ایڈوانس / پیشگی (اختیاری)</label>
                  <DecimalInput value={newSuppAdvance} onChange={(e) => setNewSuppAdvance(e.target.value)} placeholder="0.00" className="form-input font-mono border-emerald-300" />
                </div>
              </div>
              <button type="button" onClick={handleCreateSupplier} disabled={!newSuppName.trim() || creatingSupp} className="btn-primary">
                <UserPlus className="w-3.5 h-3.5" />
                {creatingSupp ? 'شامل ہو رہا ہے…' : 'سپلائر بنائیں اور منتخب کریں'}
              </button>
            </div>
          )}
        </div>

        {/* ── Invoice Header ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="form-label">بل نمبر</label>
            <input type="text" required value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className="form-input font-mono" />
          </div>
          <div>
            <label className="form-label">خریداری کی تاریخ</label>
            <input type="date" required value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="form-input" />
          </div>
          <div>
            <label className="form-label">ادائیگی کا طریقہ</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="form-select">
              <option value="CREDIT">مکمل ادھار (بعد میں ادائیگی)</option>
              <option value="CASH">نقد (فوری ادائیگی)</option>
              <option value="BANK">بینک ٹرانسفر / چیک</option>
              <option value="PARTIAL">جزوی ادائیگی</option>
            </select>
          </div>
          {paymentMethod === 'PARTIAL' ? (
            <div>
              <label className="form-label">ادا شدہ رقم (روپے)</label>
              <DecimalInput value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="form-input font-mono" placeholder="0.00" />
            </div>
          ) : (
            <div>
              <label className="form-label">نوٹ / تفصیل (اختیاری)</label>
              <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ریمارکس لکھیں…" className="form-input" />
            </div>
          )}
        </div>
        {paymentMethod === 'PARTIAL' && (
          <div className="max-w-sm">
            <label className="form-label">نوٹ / تفصیل (اختیاری)</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ریمارکس لکھیں…" className="form-input" />
          </div>
        )}

        {/* ══ Line Items ══ */}
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-700">
                خریداری کا مال (اجناس کی تفصیل)
              </span>
              <span className="text-xs font-mono bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-bold">
                {lines.length} جنس
              </span>
            </div>
            <button
              type="button"
              onClick={addLine}
              className="btn-secondary py-1 px-3 text-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-brand-500" />
              مزید جنس شامل کریں
            </button>
          </div>

          {lines.map((line, idx) => {
            // Bug #4 Fix: Purchase should ONLY show own-stock items — exclude pure commission/consignment items
            const ownStockItems = allItems.filter((i: any) => {
              const catName = (i.category?.name || '').toLowerCase();
              const hasOwnStock = parseFloat(i.ownStockRemaining || '0') > 0;
              return hasOwnStock || (!catName.includes('consign') && !catName.includes('commis'));
            });
            const filteredPool = line.itemName
              ? ownStockItems.filter((i) => i.name.toLowerCase().includes(line.itemName.toLowerCase()))
              : ownStockItems;

            const selectedItem = line.selectedItemId
              ? ownStockItems.find((i) => i.id === line.selectedItemId) ?? null
              : null;

            const unitMultiplier = getLineUnitMultiplier(line);
            const rawWeightKg = parseFloat(line.enteredQuantity) || 0;
            const convertedUnitQty = unitMultiplier > 1 ? rawWeightKg / unitMultiplier : rawWeightKg;
            const lineTotal =
              convertedUnitQty * (parseFloat(line.ratePerEnteredUnit) || 0) -
              (parseFloat(line.discountAmount) || 0) +
              (parseFloat(line.extraChargesAmount) || 0);

            return (
              <div key={idx} className="border border-gray-200 rounded-xl p-3 space-y-3 relative bg-gray-50">

                {/* ─ row header ─ */}
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-gray-500 bg-gray-200 rounded px-2 py-0.5">
                    جنس #{idx + 1}
                  </span>
                  {line.selectedItemId > 0 && selectedItem ? (
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                      موجودہ جنس (اسٹاک: {parseFloat((selectedItem as Item).ownStockRemaining || '0').toFixed(1)} {selectedItem.baseUnit.name}
                      {parseFloat((selectedItem as Item).ownBagsRemaining || '0') > 0 ? ` • ${parseFloat((selectedItem as Item).ownBagsRemaining || '0')} تعداد` : ''})
                    </span>
                  ) : line.itemName.trim() ? (
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 flex items-center gap-1">
                      <Plus className="w-3 h-3 text-amber-600" />
                      نئی جنس (خودکار بنے گی)
                    </span>
                  ) : null}
                  <div className="mr-auto flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-sky-600">Rs. {lineTotal.toFixed(2)}</span>
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      disabled={lines.length === 1}
                      className="p-1 rounded hover:bg-rose-50 text-gray-400 hover:text-rose-500 disabled:opacity-20 transition"
                      title="قطار حذف کریں"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* ─ main fields ─ */}
                <div className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">

                  {/* Item search with autocomplete */}
                  <div className="col-span-2 relative">
                    <label className="form-label">جنس کا نام *</label>
                    <input
                      type="text"
                      required
                      value={line.itemName}
                      onChange={(e) => {
                        updateLine(idx, { itemName: e.target.value, selectedItemId: 0 });
                        setOpenDropdown(idx);
                      }}
                      onFocus={() => setOpenDropdown(idx)}
                      placeholder="جنس کا نام لکھیں یا منتخب کریں…"
                      className={`form-input ${line.selectedItemId ? 'border-green-400 ring-1 ring-green-400/30' : line.itemName ? 'border-amber-400' : ''}`}
                      autoComplete="off"
                    />

                    {/* dropdown */}
                    {openDropdown === idx && (
                      <div
                        className="absolute z-30 top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl max-h-60 overflow-y-auto"
                        onMouseDown={(e) => e.preventDefault()}
                      >
                        {filteredPool.slice(0, 25).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="w-full text-right px-3 py-2 text-xs hover:bg-brand-600/10 flex items-center justify-between gap-2 border-b border-gray-50 last:border-0"
                            onClick={() => selectItem(idx, item)}
                          >
                            <span className="font-semibold text-gray-800">{item.name}</span>
                            <span className="text-gray-400 font-mono text-[10px] shrink-0 flex items-center gap-1">
                              {item.ownStockRemaining !== undefined && (
                                <span className="text-sky-600 font-bold">
                                  {parseFloat(item.ownStockRemaining).toFixed(1)} {item.baseUnit.name}
                                  {parseFloat(item.ownBagsRemaining || '0') > 0 ? ` • ${parseFloat(item.ownBagsRemaining || '0')} تعداد` : ''}
                                </span>
                              )}
                              {item.ownStockRemaining === undefined && item.baseUnit.name}
                              {item.conversions.length > 0 && (
                                <span className="text-gray-400 mr-1">
                                  / {item.conversions.map((c) => c.unit.name).join(' / ')}
                                </span>
                              )}
                            </span>
                          </button>
                        ))}

                        {/* Manual / Naya Item create button in dropdown */}
                        {line.itemName.trim() && (
                          <div className="p-2 border-t border-gray-100 bg-sky-50/50">
                            <button
                              type="button"
                              className="w-full text-right px-2.5 py-1.5 text-xs text-sky-700 font-bold hover:bg-sky-100/60 rounded flex items-center gap-1.5"
                              onClick={() => {
                                const baseUnit = units.find((u) => u.isBaseUnit) ?? units[0];
                                updateLine(idx, {
                                  selectedItemId: 0,
                                  unitId: line.unitId || (baseUnit?.id ?? 0),
                                  unitName: line.unitName || (baseUnit?.name ?? 'KG'),
                                });
                                setOpenDropdown(null);
                              }}
                            >
                              <Plus className="w-3.5 h-3.5 text-sky-600" />
                              نئی جنس بنائیں: <span className="underline">"{line.itemName}"</span>
                            </button>
                          </div>
                        )}

                        {filteredPool.length === 0 && !line.itemName.trim() && (
                          <p className="p-3 text-xs text-gray-400 italic">کوئی ملتی جلتی جنس نہیں ملی۔</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Unit */}
                  <div>
                    <label className="form-label">اکائی *</label>
                    {line.selectedItemId > 0 && selectedItem ? (
                      <select
                        value={line.unitId || selectedItem.baseUnit.id}
                        onChange={(e) => handleUnitChange(idx, Number(e.target.value))}
                        className="form-select"
                      >
                        <option value={selectedItem.baseUnit.id}>{selectedItem.baseUnit.name} (بنیادی)</option>
                        {selectedItem.conversions?.map((c) => (
                          <option key={c.unitId} value={c.unitId}>
                            {c.unit.name} ({parseFloat(c.multiplierToBase)} کلوگرام)
                          </option>
                        ))}
                        {units
                          .filter((u) => u.id !== selectedItem.baseUnit.id && !selectedItem.conversions?.some((c) => c.unitId === u.id))
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} (خودکار تبدیلی)
                            </option>
                          ))}
                      </select>
                    ) : (
                      <select
                        value={line.unitId || (units.find((u) => u.isBaseUnit)?.id ?? 0)}
                        onChange={(e) => handleUnitChange(idx, Number(e.target.value))}
                        className="form-select"
                      >
                        <option value={0} disabled>— اکائی منتخب کریں —</option>
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} {u.isBaseUnit ? '(بنیادی کلوگرام)' : ''}
                          </option>
                        ))}
                      </select>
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
                    <DecimalInput
                      required
                      min="0.001"
                      value={line.enteredQuantity}
                      onChange={(e) => updateLine(idx, { enteredQuantity: e.target.value })}
                      className="form-input font-mono font-bold border-brand-300 bg-white"
                      placeholder="0.000"
                    />
                  </div>

                  {/* Rate */}
                  <div>
                    <label className="form-label">
                      نرخ (روپے / {line.unitName || units.find((u) => u.id === line.unitId)?.symbol || 'اکائی'}) *
                    </label>
                    <DecimalInput
                      required
                      min="0.0001"
                      value={line.ratePerEnteredUnit}
                      onChange={(e) => updateLine(idx, { ratePerEnteredUnit: e.target.value })}
                      className="form-input font-mono font-bold"
                      placeholder="0.00"
                    />
                  </div>

                  {/* Discount */}
                  <div>
                    <label className="form-label">رعایت (روپے)</label>
                    <DecimalInput
                      min="0"
                      value={line.discountAmount}
                      onChange={(e) => updateLine(idx, { discountAmount: e.target.value })}
                      className="form-input font-mono text-sm"
                      placeholder="0.00"
                    />
                  </div>

                  {/* Line Extra */}
                  <div>
                    <label className="form-label">اضافی خرچ (روپے)</label>
                    <DecimalInput
                      min="0"
                      value={line.extraChargesAmount}
                      onChange={(e) => updateLine(idx, { extraChargesAmount: e.target.value })}
                      className="form-input font-mono text-sm"
                      placeholder="0.00"
                    />
                  </div>

                  {/* Line Extra Note */}
                  <div className="col-span-2">
                    <label className="form-label">اضافی خرچ کی تفصیل</label>
                    <input
                      type="text"
                      value={line.extraChargesNote}
                      onChange={(e) => updateLine(idx, { extraChargesNote: e.target.value })}
                      className="form-input text-sm"
                      placeholder="اختیاری تفصیل…"
                    />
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

          <button
            type="button"
            onClick={addLine}
            className="w-full py-3 border-2 border-dashed border-gray-300 hover:border-brand-500 rounded-xl text-sm font-semibold text-gray-600 hover:text-brand-600 hover:bg-brand-50/50 transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4 text-brand-500" />
            مزید جنس شامل کریں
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
              <span>ذیلی کل ({lines.length} اجناس):</span>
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
              <span className="font-mono text-sky-500">Rs. {grandTotal.toFixed(2)}</span>
            </div>
            {paymentMethod === 'PARTIAL' && (
              <>
                <div className="flex justify-between text-green-600 font-semibold">
                  <span>ابھی ادا شدہ:</span>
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
                <span>مکمل ادا شدہ:</span>
                <span className="font-mono">Rs. {grandTotal.toFixed(2)}</span>
              </div>
            )}
            {paymentMethod === 'CREDIT' && (
              <div className="flex justify-between text-rose-500 font-semibold">
                <span>سپلائر کھاتہ میں شامل:</span>
                <span className="font-mono">Rs. {grandTotal.toFixed(2)}</span>
              </div>
            )}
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
            disabled={
              loading ||
              (supplierMode === 'existing' && !supplierId) ||
              (supplierMode === 'new' && !newSuppName.trim()) ||
              lines.some(
                (l) =>
                  !l.itemName.trim() ||
                  !(parseFloat(l.enteredQuantity) > 0) ||
                  !(parseFloat(l.ratePerEnteredUnit) > 0)
              )
            }
            className="btn-primary px-6 py-2.5"
          >
            <ShoppingCart className="w-4 h-4" />
            {loading ? 'بل محفوظ ہو رہا ہے…' : `خریداری بل محفوظ کریں (${lines.length} اجناس)`}
          </button>
        </div>
      </form>

      <InvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        type="purchase"
        invoice={selectedInvoiceForModal}
      />

      {/* Confirmation Modal — avoids native window.confirm Electron input freeze */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
