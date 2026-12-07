import React, { useEffect, useState, useMemo } from 'react';
import { Users, Truck, Plus, CheckCircle, Phone, MapPin, Edit2, Trash2, X, User, RefreshCw, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { saveCachedResponse } from '../api/offlineStore.js';
import { ConfirmModal, type ConfirmDialogState } from '../components/common/ConfirmModal.js';
import { DecimalInput } from '../components/common/DecimalInput.js';

interface Customer {
  id: number;
  code: string;
  name: string;
  phone: string;
  address?: string;
  openingBalance: string;
  currentBalance: string;
}

interface Supplier {
  id: number;
  code: string;
  name: string;
  phone: string;
  address?: string;
  currentBalanceOwn: string;
  currentBalanceConsignment: string;
}

export const PartiesPage: React.FC<{ type: 'customers' | 'suppliers' }> = ({ type }) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [openingAdvance, setOpeningAdvance] = useState('0.00');
  const [editReceivable, setEditReceivable] = useState('0.00');
  const [editAdvance, setEditAdvance] = useState('0.00');
  const [editPayableOwn, setEditPayableOwn] = useState('0.00');
  const [editAdvanceOwn, setEditAdvanceOwn] = useState('0.00');
  const [editPayableCons, setEditPayableCons] = useState('0.00');
  const [editAdvanceCons, setEditAdvanceCons] = useState('0.00');

  const isCustomer = type === 'customers';
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const loadData = async () => {
    try {
      if (isCustomer) {
        setCustomers(await api.get<Customer[]>('/parties/customers'));
      } else {
        setSuppliers(await api.get<Supplier[]>('/parties/suppliers'));
      }
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    void loadData();
    resetForm();
  }, [type]);

  useEffect(() => {
    const refresh = () => {
      void loadData();
    };
    window.addEventListener('erp_api_mode_changed', refresh);
    window.addEventListener('erp_offline_flushed', refresh);
    return () => {
      window.removeEventListener('erp_api_mode_changed', refresh);
      window.removeEventListener('erp_offline_flushed', refresh);
    };
  }, [type]);

  const resetForm = () => {
    setEditingId(null);
    setName(''); setPhone(''); setAddress('');
    setOpeningBalance('0.00'); setOpeningAdvance('0.00');
    setEditReceivable('0.00'); setEditAdvance('0.00');
    setEditPayableOwn('0.00'); setEditAdvanceOwn('0.00');
    setEditPayableCons('0.00'); setEditAdvanceCons('0.00');
    setCode(`${isCustomer ? 'CUST' : 'SUPP'}-${Date.now().toString().slice(-4)}`);
  };

  const handleEdit = (party: Customer | Supplier) => {
    setEditingId(party.id);
    setCode(party.code);
    setName(party.name);
    setPhone(party.phone);
    setAddress(party.address || '');
    if (isCustomer) {
      const c = party as Customer;
      const bal = parseFloat(c.currentBalance || '0');
      setEditReceivable(bal > 0 ? bal.toFixed(2) : '0.00');
      setEditAdvance(bal < 0 ? Math.abs(bal).toFixed(2) : '0.00');
    } else {
      const s = party as Supplier;
      const balOwn = parseFloat(s.currentBalanceOwn || '0');
      const balCons = parseFloat(s.currentBalanceConsignment || '0');
      setEditPayableOwn(balOwn > 0 ? balOwn.toFixed(2) : '0.00');
      setEditAdvanceOwn(balOwn < 0 ? Math.abs(balOwn).toFixed(2) : '0.00');
      setEditPayableCons(balCons > 0 ? balCons.toFixed(2) : '0.00');
      setEditAdvanceCons(balCons < 0 ? Math.abs(balCons).toFixed(2) : '0.00');
    }
    setIsModalOpen(true);
  };

  const handleSyncBalances = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'بیلنس برابر کریں',
      message: 'کیا آپ تمام گاہکوں اور بیوپاریوں کا بقایا اصل بلوں کے مطابق دوبارہ شمار کرنا چاہتے ہیں؟',
      confirmLabel: 'جی ہاں، برابر کریں',
      isDestructive: false,
      onConfirm: async () => {
        setLoading(true);
        setStatusMsg(null);
        try {
          const res = await api.post<{ success: boolean; message: string; offlineQueued?: boolean }>('/parties/recalculate', {});
          setStatusMsg(
            res.offlineQueued
              ? 'بیلنس برابر کرنے کی درخواست محفوظ ہو گئی — آن لائن ہوتے ہی مکمل ہو جائے گی!'
              : res.message || 'بیلنس برابر کر دیا گیا!'
          );
          await loadData();
        } catch (err: unknown) {
          setStatusMsg(err instanceof Error ? err.message : 'بیلنس برابر کرنے میں ناکامی ہوئی');
        } finally {
          setLoading(false);
        }
      },
    });
  };

  const handleDelete = (party: Customer | Supplier) => {
    setConfirmDialog({
      isOpen: true,
      title: isCustomer ? 'گاہک حذف کریں' : 'بیوپاری حذف کریں',
      message: isCustomer
        ? `کیا آپ گاہک "${party.name}" کو حذف کرنا چاہتے ہیں؟`
        : `کیا آپ بیوپاری "${party.name}" کو حذف کرنا چاہتے ہیں؟`,
      confirmLabel: 'جی ہاں، حذف کریں',
      isDestructive: true,
      onConfirm: async () => {
        // Optimistic UI update
        const nextCustomers = isCustomer ? customers.filter((c) => c.id !== party.id) : customers;
        const nextSuppliers = !isCustomer ? suppliers.filter((s) => s.id !== party.id) : suppliers;
        if (isCustomer) {
          setCustomers(nextCustomers);
        } else {
          setSuppliers(nextSuppliers);
        }
        try {
          const res = await api.delete<{ message?: string; deactivated?: boolean; offlineQueued?: boolean }>(`/parties/${type}/${party.id}`);
          if (res?.offlineQueued) {
            void saveCachedResponse(
              isCustomer ? '/parties/customers' : '/parties/suppliers',
              isCustomer ? nextCustomers : nextSuppliers
            );
            setStatusMsg(`${isCustomer ? 'گاہک' : 'بیوپاری'} آف لائن حذف ہو گیا — آن لائن ہوتے ہی کلاؤڈ سے اپڈیٹ ہو جائے گا!`);
          } else {
            setStatusMsg(res.message || 'ریکارڈ حذف ہو گیا!');
            void loadData();
          }
        } catch (err: unknown) {
          setStatusMsg(err instanceof Error ? err.message : 'حذف کرنے میں ناکامی ہوئی');
          void loadData();
        }
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg(null);
    try {
      let offlineCreated: (Customer | Supplier) & { offlineQueued?: boolean } | null = null;
      let offlineEdited: Customer | Supplier | null = null;

      if (editingId) {
        if (isCustomer) {
          const netCurrent = ((parseFloat(editReceivable || '0') || 0) - (parseFloat(editAdvance || '0') || 0)).toFixed(4);
          const updated = await api.put<Customer & { offlineQueued?: boolean }>(`/parties/customers/${editingId}`, {
            name,
            phone,
            address,
            currentBalance: netCurrent,
          });
          if (updated?.offlineQueued) {
            const existing = customers.find((c) => c.id === editingId);
            offlineEdited = {
              id: editingId,
              code: existing?.code || code,
              name,
              phone,
              address,
              openingBalance: existing?.openingBalance || netCurrent,
              currentBalance: netCurrent,
            };
          }
        } else {
          const netOwn = ((parseFloat(editPayableOwn || '0') || 0) - (parseFloat(editAdvanceOwn || '0') || 0)).toFixed(4);
          const netCons = ((parseFloat(editPayableCons || '0') || 0) - (parseFloat(editAdvanceCons || '0') || 0)).toFixed(4);
          const updated = await api.put<Supplier & { offlineQueued?: boolean }>(`/parties/suppliers/${editingId}`, {
            name,
            phone,
            address,
            currentBalanceOwn: netOwn,
            currentBalanceConsignment: netCons,
          });
          if (updated?.offlineQueued) {
            const existing = suppliers.find((s) => s.id === editingId);
            offlineEdited = {
              id: editingId,
              code: existing?.code || code,
              name,
              phone,
              address,
              currentBalanceOwn: netOwn,
              currentBalanceConsignment: netCons,
            };
          }
        }
        setStatusMsg(
          offlineEdited
            ? `${isCustomer ? 'گاہک' : 'بیوپاری'} کی تبدیلی آف لائن محفوظ ہو گئی — آن لائن ہوتے ہی کلاؤڈ پر اپلوڈ ہو جائے گی!`
            : `${isCustomer ? 'گاہک' : 'بیوپاری'} کی تفصیل کامیابی سے تبدیل کر دی گئی!`
        );
      } else {
        if (isCustomer) {
          const created = await api.post<Customer & { offlineQueued?: boolean }>('/parties/customers', {
            code,
            name,
            phone,
            address,
            openingBalance: openingBalance || '0.00',
            openingAdvance: openingAdvance || '0.00',
          });
          if (created?.offlineQueued) {
            const net = ((parseFloat(openingBalance || '0') || 0) - (parseFloat(openingAdvance || '0') || 0)).toFixed(4);
            offlineCreated = {
              id: created.id,
              code,
              name,
              phone,
              address,
              openingBalance: net,
              currentBalance: net,
              offlineQueued: true,
            };
          }
        } else {
          const created = await api.post<Supplier & { offlineQueued?: boolean }>('/parties/suppliers', {
            code,
            name,
            phone,
            address,
            openingBalanceOwn: openingBalance || '0.00',
            openingAdvanceOwn: openingAdvance || '0.00',
            openingBalanceConsignment: '0.00',
          });
          if (created?.offlineQueued) {
            const netOwn = ((parseFloat(openingBalance || '0') || 0) - (parseFloat(openingAdvance || '0') || 0)).toFixed(4);
            offlineCreated = {
              id: created.id,
              code,
              name,
              phone,
              address,
              currentBalanceOwn: netOwn,
              currentBalanceConsignment: '0.00',
              offlineQueued: true,
            };
          }
        }
        setStatusMsg(
          offlineCreated
            ? `${isCustomer ? 'گاہک' : 'بیوپاری'} آف لائن محفوظ ہو گیا — انٹرنیٹ آتے ہی کلاؤڈ پر اپلوڈ ہو جائے گا!`
            : `${isCustomer ? 'گاہک' : 'بیوپاری'} کامیابی سے رجسٹر ہو گیا!`
        );
      }
      setIsModalOpen(false);
      resetForm();
      if (offlineCreated) {
        if (isCustomer) {
          const next = [offlineCreated as Customer, ...customers];
          setCustomers(next);
          void saveCachedResponse('/parties/customers', next);
        } else {
          const next = [offlineCreated as Supplier, ...suppliers];
          setSuppliers(next);
          void saveCachedResponse('/parties/suppliers', next);
        }
      } else if (offlineEdited) {
        if (isCustomer) {
          const next = customers.map((c) => (c.id === (offlineEdited as Customer).id ? (offlineEdited as Customer) : c));
          setCustomers(next);
          void saveCachedResponse('/parties/customers', next);
        } else {
          const next = suppliers.map((s) => (s.id === (offlineEdited as Supplier).id ? (offlineEdited as Supplier) : s));
          setSuppliers(next);
          void saveCachedResponse('/parties/suppliers', next);
        }
      } else {
        await loadData();
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'محفوظ کرنے میں ناکامی ہوئی');
    } finally { setLoading(false); }
  };

  const data: (Customer | Supplier)[] = isCustomer ? customers : suppliers;

  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return data;
    const q = searchQuery.toLowerCase().trim();
    return data.filter((p) => {
      const nameMatch = (p.name || '').toLowerCase().includes(q);
      const codeMatch = (p.code || '').toLowerCase().includes(q);
      const phoneMatch = (p.phone || '').includes(q);
      const addrMatch = (p.address || '').toLowerCase().includes(q);
      return nameMatch || codeMatch || phoneMatch || addrMatch;
    });
  }, [data, searchQuery]);

  return (
    <div className="page-wrapper">
      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            {isCustomer
              ? <><Users className="w-5 h-5 text-brand-400" /> گاہک (خریداری پارٹیاں)</>
              : <><Truck className="w-5 h-5 text-sky-400" /> بیوپاری / سپلائر</>}
          </h1>
          <p className="page-subtitle">
            {isCustomer
              ? 'گاہکوں کا کھاتہ • بل اور نقد وصولی کی تفصیل'
              : 'ذاتی مال اور کمیشن (امانت) کی ادائیگی کا کھاتہ'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSyncBalances}
            disabled={loading}
            className="btn-secondary text-amber-700 bg-amber-50 border-amber-200 hover:bg-amber-100 flex items-center gap-1.5"
            type="button"
            title="موجودہ بلوں کی بنیاد پر تمام بیلنس دوبارہ شمار کریں"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            بیلنس برابر کریں
          </button>
          <button onClick={() => loadData()} className="btn-secondary" type="button">
            <RefreshCw className="w-3.5 h-3.5" />تازہ کریں
          </button>
          <button onClick={() => { resetForm(); setIsModalOpen(true); }} className="btn-primary">
            <Plus className="w-4 h-4" />
            {isCustomer ? 'نیا گاہک شامل کریں' : 'نیا بیوپاری شامل کریں'}
          </button>
        </div>
      </div>

      {/* ── Status ── */}
      {statusMsg && (
        <div className="alert-success">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* ── KPI strip ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {isCustomer ? (
          <>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">کل گاہک</span>
              <div className="text-2xl font-bold text-brand-400 mt-1">{customers.length}</div>
            </div>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">کل قابلِ وصول</span>
              <div className="text-lg font-bold font-mono text-rose-500 mt-1" dir="ltr">
                Rs. {customers.reduce((a, c) => a + Math.max(0, parseFloat(c.currentBalance || '0')), 0).toFixed(2)}
              </div>
            </div>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">گاہکوں کا ایڈوانس</span>
              <div className="text-lg font-bold font-mono text-emerald-600 mt-1" dir="ltr">
                Rs. {customers.reduce((a, c) => a + Math.max(0, -parseFloat(c.currentBalance || '0')), 0).toFixed(2)}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">کل بیوپاری</span>
              <div className="text-2xl font-bold text-sky-400 mt-1">{suppliers.length}</div>
            </div>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">ذاتی مال کا بقایا</span>
              <div className="text-lg font-bold font-mono text-sky-400 mt-1" dir="ltr">
                Rs. {suppliers.reduce((a, s) => a + Math.max(0, parseFloat(s.currentBalanceOwn || '0')), 0).toFixed(2)}
              </div>
            </div>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">کمیشن (امانت) بقایا</span>
              <div className="text-lg font-bold font-mono text-amber-400 mt-1" dir="ltr">
                Rs. {suppliers.reduce((a, s) => a + Math.max(0, parseFloat(s.currentBalanceConsignment || '0')), 0).toFixed(2)}
              </div>
            </div>
            <div className="card p-4">
              <span className="text-[11px] text-gray-400 font-semibold">بیوپاریوں کا ایڈوانس</span>
              <div className="text-lg font-bold font-mono text-emerald-600 mt-1" dir="ltr">
                Rs. {suppliers.reduce((a, s) => a + Math.max(0, -parseFloat(s.currentBalanceOwn || '0')) + Math.max(0, -parseFloat(s.currentBalanceConsignment || '0')), 0).toFixed(2)}
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Directory Table ── */}
      <div className="card overflow-hidden">
        <div className="card-header flex-wrap gap-2">
          <div className="flex items-center gap-2">
            {isCustomer ? <Users className="w-4 h-4 text-brand-400" /> : <Truck className="w-4 h-4 text-sky-400" />}
            <h3 className="section-title">{isCustomer ? 'گاہکوں کی فہرست' : 'بیوپاریوں کی فہرست'}</h3>
            <span className="text-xs text-gray-400 font-medium">
              ({filteredData.length}{filteredData.length !== data.length ? ` از ${data.length}` : ''} پارٹیاں)
            </span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`${isCustomer ? 'گاہک' : 'بیوپاری'} کا نام، فون یا کوڈ تلاش کریں…`}
              className="form-input pr-8 pl-7 py-1 text-xs w-60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded cursor-pointer"
                title="تلاش صاف کریں"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="max-h-[560px] overflow-y-auto">
          <table className="table-base">
            <thead className="table-head sticky top-0 z-10 bg-gray-50 shadow-xs">
              <tr>
                <th className="table-th">کوڈ</th>
                <th className="table-th">نام</th>
                <th className="table-th">فون نمبر</th>
                <th className="table-th">پتہ</th>
                {isCustomer ? (
                  <>
                    <th className="table-th text-left">قابلِ وصول بقایا</th>
                    <th className="table-th text-left text-emerald-700">ایڈوانس</th>
                  </>
                ) : (
                  <>
                    <th className="table-th text-left text-sky-400">ذاتی مال بقایا</th>
                    <th className="table-th text-left text-amber-400">کمیشن بقایا</th>
                    <th className="table-th text-left text-emerald-700">ایڈوانس</th>
                  </>
                )}
                <th className="table-th text-center w-24">عمل</th>
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr>
                  <td colSpan={isCustomer ? 7 : 8} className="table-td text-center text-gray-400 italic py-10">
                    ابھی تک کوئی {isCustomer ? 'گاہک' : 'بیوپاری'} درج نہیں ہے۔ شامل کرنے کے لیے اوپر بٹن دبائیں۔
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={isCustomer ? 7 : 8} className="table-td text-center text-gray-400 italic py-10">
                    "{searchQuery}" سے مطابقت رکھنے والی کوئی پارٹی نہیں ملی۔
                  </td>
                </tr>
              ) : isCustomer ? (
                (filteredData as Customer[]).map((c) => {
                  const bal = parseFloat(c.currentBalance || '0');
                  const receivable = Math.max(0, bal);
                  const advance = Math.max(0, -bal);
                  return (
                  <tr key={c.id} className="table-row">
                    <td className="table-td font-mono font-bold text-brand-400 text-[11px]" dir="ltr">{c.code}</td>
                    <td className="table-td font-medium text-gray-900">{c.name}</td>
                    <td className="table-td text-gray-500">
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-gray-400" />
                        <span dir="ltr">{c.phone}</span>
                      </div>
                    </td>
                    <td className="table-td text-gray-400 text-[11px]">{c.address || '—'}</td>
                    <td className={`table-td text-left font-mono font-bold ${receivable > 0 ? 'text-rose-600' : 'text-gray-900'}`} dir="ltr">
                      Rs. {receivable.toFixed(2)}
                    </td>
                    <td className="table-td text-left font-mono font-bold">
                      {advance > 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200" dir="ltr">
                          Rs. {advance.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-gray-400" dir="ltr">Rs. 0.00</span>
                      )}
                    </td>
                    <td className="table-td text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => handleEdit(c)} className="btn-ghost" title="ترمیم کریں">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(c)} className="btn-ghost" title="حذف کریں">
                          <Trash2 className="w-3.5 h-3.5 hover:text-rose-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              ) : (
                (filteredData as Supplier[]).map((s) => {
                  const balOwn = parseFloat(s.currentBalanceOwn || '0');
                  const balCons = parseFloat(s.currentBalanceConsignment || '0');
                  const payableOwn = Math.max(0, balOwn);
                  const payableCons = Math.max(0, balCons);
                  const advance = Math.max(0, -balOwn) + Math.max(0, -balCons);
                  return (
                  <tr key={s.id} className="table-row">
                    <td className="table-td font-mono font-bold text-sky-400 text-[11px]" dir="ltr">{s.code}</td>
                    <td className="table-td font-medium text-gray-900">{s.name}</td>
                    <td className="table-td text-gray-500">
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-gray-400" />
                        <span dir="ltr">{s.phone}</span>
                      </div>
                    </td>
                    <td className="table-td text-gray-400 text-[11px]">{s.address || '—'}</td>
                    <td className="table-td text-left font-mono font-bold text-sky-400" dir="ltr">Rs. {payableOwn.toFixed(2)}</td>
                    <td className="table-td text-left font-mono font-bold text-amber-400" dir="ltr">Rs. {payableCons.toFixed(2)}</td>
                    <td className="table-td text-left font-mono font-bold">
                      {advance > 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200" dir="ltr">
                          Rs. {advance.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-gray-400" dir="ltr">Rs. 0.00</span>
                      )}
                    </td>
                    <td className="table-td text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => handleEdit(s)} className="btn-ghost" title="ترمیم کریں">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => handleDelete(s)} className="btn-ghost" title="حذف کریں">
                          <Trash2 className="w-3.5 h-3.5 hover:text-rose-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Add / Edit Modal ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-100/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md card overflow-hidden animate-fade-in">
            {/* Modal Header */}
            <div className="card-header bg-gray-50">
              <div className="flex items-center gap-2">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${isCustomer ? 'bg-brand-600' : 'bg-sky-600'}`}>
                  <User className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    {editingId
                      ? isCustomer ? 'گاہک میں ترمیم کریں' : 'بیوپاری میں ترمیم کریں'
                      : isCustomer ? 'نیا گاہک شامل کریں' : 'نیا بیوپاری شامل کریں'}
                  </h3>
                  <p className="text-[10px] text-gray-400">
                    {editingId ? 'پارٹی کی تفصیلات تبدیل کریں' : 'فہرست میں نئی پارٹی شامل کریں'}
                  </p>
                </div>
              </div>
              <button onClick={() => { setIsModalOpen(false); resetForm(); }} className="btn-ghost">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">پارٹی کوڈ</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    disabled={!!editingId}
                    dir="ltr"
                    className="form-input font-mono disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="form-label">پورا نام</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="form-input" />
                </div>
              </div>

              <div>
                <label className="form-label">فون نمبر</label>
                <input type="text" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300-1234567" dir="ltr" className="form-input" />
              </div>

              <div>
                <label className="form-label">پتہ (اختیاری)</label>
                <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="شہر، علاقہ" className="form-input" />
              </div>

              {!editingId ? (
                <div className="space-y-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="form-label">
                        {isCustomer ? 'ابتدائی بقایا / لینا (اختیاری)' : 'ابتدائی بقایا / دینا (اختیاری)'}
                      </label>
                      <DecimalInput
                        value={openingBalance}
                        onChange={(e) => setOpeningBalance(e.target.value)}
                        placeholder="0.00"
                        className="form-input font-mono bg-white"
                      />
                      <p className="text-[10px] text-gray-400 mt-1">
                        {isCustomer ? 'اگر گاہک نے ہمارے دینے ہوں' : 'اگر ہم نے بیوپاری کے دینے ہوں'}
                      </p>
                    </div>
                    <div>
                      <label className="form-label text-emerald-700 font-semibold">
                        ایڈوانس رقم (اختیاری)
                      </label>
                      <DecimalInput
                        value={openingAdvance}
                        onChange={(e) => setOpeningAdvance(e.target.value)}
                        placeholder="0.00"
                        className="form-input font-mono bg-white border-emerald-300 focus:border-emerald-500"
                      />
                      <p className="text-[10px] text-emerald-700 mt-1">
                        {isCustomer ? 'اگر گاہک کے پیسے ہمارے پاس ایڈوانس ہوں' : 'اگر ہمارے پیسے بیوپاری کے پاس ایڈوانس ہوں'}
                      </p>
                    </div>
                  </div>
                  {(() => {
                    const op = parseFloat(openingBalance || '0') || 0;
                    const adv = parseFloat(openingAdvance || '0') || 0;
                    const net = op - adv;
                    if (op === 0 && adv === 0) return null;
                    return (
                      <div className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border ${net < 0 ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
                        {net < 0
                          ? `خالص ایڈوانس: Rs. ${Math.abs(net).toFixed(2)}`
                          : net > 0
                          ? `خالص ${isCustomer ? 'قابلِ وصول' : 'واجب الادا'}: Rs. ${net.toFixed(2)}`
                          : 'خالص بیلنس: Rs. 0.00'}
                      </div>
                    );
                  })()}
                </div>
              ) : isCustomer ? (
                <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="form-label text-amber-900 font-bold">موجودہ بقایا / لینا (روپے)</label>
                      <DecimalInput
                        value={editReceivable}
                        onChange={(e) => setEditReceivable(e.target.value)}
                        className="form-input font-mono font-bold text-rose-700 bg-white"
                      />
                    </div>
                    <div>
                      <label className="form-label text-emerald-800 font-bold">موجودہ ایڈوانس (روپے)</label>
                      <DecimalInput
                        value={editAdvance}
                        onChange={(e) => setEditAdvance(e.target.value)}
                        className="form-input font-mono font-bold text-emerald-700 bg-white border-emerald-300"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-800">
                    گاہک کا بقایا یا ایڈوانس تبدیل کریں (صفر کرنے کے لیے 0.00 لکھیں)۔
                  </p>
                </div>
              ) : (
                <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="form-label text-amber-900 font-bold">ذاتی مال بقایا / دینا</label>
                      <DecimalInput
                        value={editPayableOwn}
                        onChange={(e) => setEditPayableOwn(e.target.value)}
                        className="form-input font-mono font-bold text-sky-700 bg-white"
                      />
                    </div>
                    <div>
                      <label className="form-label text-emerald-800 font-bold">ذاتی مال ایڈوانس</label>
                      <DecimalInput
                        value={editAdvanceOwn}
                        onChange={(e) => setEditAdvanceOwn(e.target.value)}
                        className="form-input font-mono font-bold text-emerald-700 bg-white border-emerald-300"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="form-label text-amber-900 font-bold">کمیشن بقایا / دینا</label>
                      <DecimalInput
                        value={editPayableCons}
                        onChange={(e) => setEditPayableCons(e.target.value)}
                        className="form-input font-mono font-bold text-amber-700 bg-white"
                      />
                    </div>
                    <div>
                      <label className="form-label text-emerald-800 font-bold">کمیشن ایڈوانس</label>
                      <DecimalInput
                        value={editAdvanceCons}
                        onChange={(e) => setEditAdvanceCons(e.target.value)}
                        className="form-input font-mono font-bold text-emerald-700 bg-white border-emerald-300"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => { setIsModalOpen(false); resetForm(); }} className="btn-secondary flex-1">
                  منسوخ کریں
                </button>
                <button type="submit" disabled={loading} className={`btn-primary flex-1 justify-center ${isCustomer ? '' : 'bg-sky-600 hover:bg-sky-500'}`}>
                  {loading
                    ? 'محفوظ ہو رہا ہے…'
                    : editingId
                    ? 'تبدیل کریں'
                    : isCustomer
                    ? 'گاہک شامل کریں'
                    : 'بیوپاری شامل کریں'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal — avoids native window.confirm Electron input freeze */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
