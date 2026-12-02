import React, { useEffect, useState } from 'react';
import { Warehouse, Boxes, Search, RefreshCw, Layers, TrendingUp, Package, Trash2, CheckCircle, AlertCircle } from 'lucide-react';
import { api } from '../api/client.js';
import { ConfirmModal, type ConfirmDialogState } from '../components/common/ConfirmModal.js';

interface InventorySummaryItem {
  itemId: number;
  itemCode: string;
  itemName: string;
  categoryName: string;
  baseUnit: string;
  totalPhysicalBaseQty: string;
  ownStockBaseQty: string;
  consignmentStockBaseQty: string;
  totalPhysicalBags?: string;
  ownStockBags?: string;
  consignmentStockBags?: string;
  ownStockValuation: string;
  activeBatchCount: number;
  supplierConsignmentBreakdown: Array<{ supplierId: string; supplierName: string; baseQty: string; bagsQty?: string }>;
}

interface StockBatch {
  id: number;
  batchNumber: string;
  ownershipType: 'OWN' | 'CONSIGNMENT';
  sourceType: string;
  receivedDate: string;
  initialBaseQty: string;
  remainingBaseQty: string;
  baseUnitName: string;
  initialBags?: string;
  remainingBags?: string;
  unitCost: string;
  status: string;
  item: { name: string; code: string };
  supplier?: { name: string; code: string };
}

export const InventoryPage: React.FC = () => {
  const [summary, setSummary] = useState<InventorySummaryItem[]>([]);
  const [batches, setBatches] = useState<StockBatch[]>([]);
  const [activeTab, setActiveTab] = useState<'summary' | 'batches'>('summary');
  const [searchTerm, setSearchTerm] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState<'ALL' | 'OWN' | 'CONSIGNMENT'>('ALL');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sumData, batchData] = await Promise.all([
        api.get<InventorySummaryItem[]>('/inventory/summary'),
        api.get<StockBatch[]>('/inventory/batches'),
      ]);
      setSummary(sumData);
      setBatches(batchData);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteItem = (id: number, name: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'جنس حذف کریں',
      message: `کیا آپ غیر استعمال شدہ جنس "${name}" کو حذف کرنا چاہتے ہیں؟\n\nیہ اسٹاک اور فروخت کی فہرست سے مکمل طور پر ہٹا دی جائے گی۔`,
      confirmLabel: 'جی ہاں، حذف کریں',
      isDestructive: true,
      onConfirm: async () => {
        // Optimistic UI update: instantly remove from view
        const backup = [...summary];
        setSummary((prev) => prev.filter((i) => i.itemId !== id));
        setStatusMsg(null);
        try {
          await api.delete(`/items/${id}`);
          setStatusMsg({ type: 'success', text: `جنس "${name}" کامیابی سے حذف کر دی گئی۔` });
          loadData();
        } catch (err: unknown) {
          setSummary(backup); // Rollback on error
          setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'جنس حذف کرنے میں ناکامی ہوئی' });
        }
      },
    });
  };

  const handleCleanupOrphans = () => {
    setConfirmDialog({
      isOpen: true,
      title: 'غیر استعمال شدہ اجناس صاف کریں',
      message: 'کیا تمام غیر استعمال شدہ اجناس صاف کر دی جائیں؟\n\nیہ وہ تمام تجرباتی اجناس مستقل طور پر حذف کر دے گا جن کا اسٹاک صفر ہے اور کوئی لین دین موجود نہیں۔',
      confirmLabel: 'جی ہاں، صاف کریں',
      isDestructive: false,
      onConfirm: async () => {
        setLoading(true);
        setStatusMsg(null);
        try {
          const res = await api.post<{ success: boolean; deletedCount: number; message: string }>('/items/cleanup-orphans', {});
          setStatusMsg({ type: 'success', text: res.message });
          await loadData();
        } catch (err: unknown) {
          setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'صفائی میں ناکامی ہوئی' });
        } finally {
          setLoading(false);
        }
      },
    });
  };

  useEffect(() => { loadData(); }, []);

  const filteredSummary = summary.filter((s) =>
    s.itemName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.itemCode.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredBatches = batches.filter((b) => {
    if (ownershipFilter !== 'ALL' && b.ownershipType !== ownershipFilter) return false;
    if (searchTerm) {
      const t = searchTerm.toLowerCase();
      return (
        b.batchNumber.toLowerCase().includes(t) ||
        b.item?.name.toLowerCase().includes(t) ||
        b.supplier?.name.toLowerCase().includes(t)
      );
    }
    return true;
  });

  /* ── Summary stats ── */
  const totalOwn = summary.reduce((a, s) => a + parseFloat(s.ownStockBaseQty || '0'), 0);
  const totalConsignment = summary.reduce((a, s) => a + parseFloat(s.consignmentStockBaseQty || '0'), 0);
  const totalOwnBags = summary.reduce((a, s) => a + parseFloat(s.ownStockBags || '0'), 0);
  const totalConsignmentBags = summary.reduce((a, s) => a + parseFloat(s.consignmentStockBags || '0'), 0);
  const totalValuation = summary.reduce((a, s) => a + parseFloat(s.ownStockValuation || '0'), 0);

  return (
    <div className="page-wrapper">
      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            <Warehouse className="w-5 h-5 text-brand-400" />
            موجودہ اسٹاک اور بیچز کا ریکارڈ
          </h1>
          <p className="page-subtitle">
            موجودہ اسٹاک کی تفصیل • ذاتی مال اور کمیشن (امانت) مال
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCleanupOrphans}
            disabled={loading}
            className="btn-secondary text-rose-600 hover:text-rose-700 hover:bg-rose-50"
            title="صفر اسٹاک اور بغیر لین دین والی فالتو اجناس حذف کریں"
          >
            <Trash2 className="w-3.5 h-3.5" />
            فالتو اجناس ہٹائیں
          </button>
          <button onClick={loadData} className="btn-secondary">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            اسٹاک تازہ کریں
          </button>
        </div>
      </div>

      {/* ── Status Msg ── */}
      {statusMsg && (
        <div className={statusMsg.type === 'success' ? 'alert-success' : 'alert-error'}>
          {statusMsg.type === 'success' ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* ── KPI strip ── */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center flex-shrink-0">
            <Boxes className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-[11px] text-gray-400 font-semibold">ذاتی مال (اپنا اسٹاک)</span>
            <div className="font-bold text-base text-brand-400">
              <span className="font-mono" dir="ltr">{totalOwn.toFixed(2)}</span> کلوگرام
            </div>
            {totalOwnBags > 0 && (
              <div className="text-[11px] text-gray-500 font-mono">تعداد: {totalOwnBags}</div>
            )}
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-600 flex items-center justify-center flex-shrink-0">
            <Layers className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-[11px] text-gray-400 font-semibold">کمیشن مال (امانت)</span>
            <div className="font-bold text-base text-amber-400">
              <span className="font-mono" dir="ltr">{totalConsignment.toFixed(2)}</span> کلوگرام
            </div>
            {totalConsignmentBags > 0 && (
              <div className="text-[11px] text-gray-500 font-mono">تعداد: {totalConsignmentBags}</div>
            )}
          </div>
        </div>
        <div className="card p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-600 flex items-center justify-center flex-shrink-0">
            <TrendingUp className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-[11px] text-gray-400 font-semibold">اسٹاک کی کل مالیت</span>
            <div className="font-mono font-bold text-base text-sky-400" dir="ltr">Rs. {totalValuation.toFixed(2)}</div>
          </div>
        </div>
      </div>

      {/* ── Tabs + Filters ── */}
      <div className="card p-3 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="tab-bar">
          <button
            onClick={() => setActiveTab('summary')}
            className={`tab-btn ${activeTab === 'summary' ? 'tab-btn-active' : 'tab-btn-inactive'}`}
          >
            <Boxes className="w-3.5 h-3.5 inline ml-1.5" />
            اسٹاک خلاصہ
          </button>
          <button
            onClick={() => setActiveTab('batches')}
            className={`tab-btn ${activeTab === 'batches' ? 'tab-btn-active' : 'tab-btn-inactive'}`}
          >
            <Package className="w-3.5 h-3.5 inline ml-1.5" />
            اسٹاک بیچز
          </button>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          {activeTab === 'batches' && (
            <select
              value={ownershipFilter}
              onChange={(e) => setOwnershipFilter(e.target.value as any)}
              className="form-select w-44 py-1.5 text-xs"
            >
              <option value="ALL">تمام اقسام</option>
              <option value="OWN">ذاتی مال</option>
              <option value="CONSIGNMENT">کمیشن مال</option>
            </select>
          )}
          <div className="relative flex-1 md:w-64">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute right-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="جنس یا بیچ نمبر تلاش کریں…"
              className="form-input pr-9 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      {/* ── Summary Tab ── */}
      {activeTab === 'summary' && (
        <div className="card overflow-hidden">
          <table className="table-base">
            <thead className="table-head">
              <tr>
                <th className="table-th">جنس کا نام</th>
                <th className="table-th">قسم</th>
                <th className="table-th text-left">کل وزن</th>
                <th className="table-th text-left text-brand-400">ذاتی مال</th>
                <th className="table-th text-left text-brand-400">مالیت</th>
                <th className="table-th text-amber-400 text-left">کمیشن مال</th>
                <th className="table-th text-center">تعداد (کل / اپنا / کمیشن)</th>
                <th className="table-th text-center">بیچز</th>
                <th className="table-th text-center w-16">عمل</th>
              </tr>
            </thead>
            <tbody>
              {filteredSummary.length === 0 ? (
                <tr><td colSpan={9} className="table-td text-center text-gray-400 italic py-8">اسٹاک کا کوئی ریکارڈ موجود نہیں ہے۔</td></tr>
              ) : filteredSummary.map((item) => {
                const totBags = parseFloat(item.totalPhysicalBags || '0');
                const ownBags = parseFloat(item.ownStockBags || '0');
                const consBags = parseFloat(item.consignmentStockBags || '0');
                return (
                <tr key={item.itemId} className="table-row">
                  <td className="table-td">
                    <div className="font-medium text-gray-800">{item.itemName}</div>
                    <span className="text-[10px] text-gray-400 font-mono" dir="ltr">{item.itemCode}</span>
                  </td>
                  <td className="table-td">
                    <span className="badge-gray">{item.categoryName || 'جنس'}</span>
                  </td>
                  <td className="table-td text-left font-mono font-bold text-gray-900">
                    {item.totalPhysicalBaseQty}
                    <span className="text-[10px] text-gray-400 mr-1">{item.baseUnit}</span>
                  </td>
                  <td className="table-td text-left font-mono font-bold text-brand-400">
                    {item.ownStockBaseQty}
                    <span className="text-[10px] text-gray-400 mr-1">{item.baseUnit}</span>
                  </td>
                  <td className="table-td text-left font-mono font-bold text-brand-400" dir="ltr">
                    Rs. {item.ownStockValuation}
                  </td>
                  <td className="table-td text-left font-mono font-bold text-amber-400">
                    {item.consignmentStockBaseQty}
                    <span className="text-[10px] text-gray-400 mr-1">{item.baseUnit}</span>
                  </td>
                  <td className="table-td text-center font-mono text-xs">
                    {totBags > 0 ? (
                      <div className="inline-flex items-center gap-1 bg-gray-50 border border-gray-200 rounded px-2 py-0.5">
                        <strong className="text-gray-900">{totBags}</strong>
                        <span className="text-gray-300">|</span>
                        <span className="text-brand-600">{ownBags}</span>
                        <span className="text-gray-300">/</span>
                        <span className="text-amber-600">{consBags}</span>
                      </div>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                  <td className="table-td text-center">
                    <span className="badge-blue">{item.activeBatchCount}</span>
                  </td>
                  <td className="table-td text-center">
                    {parseFloat(item.totalPhysicalBaseQty) === 0 && item.activeBatchCount === 0 ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.itemId, item.itemName)}
                        className="p-1 rounded text-gray-400 hover:text-rose-500 hover:bg-rose-50 transition"
                        title={`غیر استعمال شدہ جنس "${item.itemName}" حذف کریں`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-gray-300 text-xs">—</span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Batches Tab ── */}
      {activeTab === 'batches' && (
        <div className="card overflow-hidden">
          <table className="table-base">
            <thead className="table-head">
              <tr>
                <th className="table-th">بیچ نمبر</th>
                <th className="table-th">جنس</th>
                <th className="table-th">ملکیت</th>
                <th className="table-th">بیوپاری / سپلائر</th>
                <th className="table-th">تاریخ وصولی</th>
                <th className="table-th text-left">ابتدائی مقدار</th>
                <th className="table-th text-left">باقی مقدار</th>
                <th className="table-th text-center">تعداد (آیا / باقی)</th>
                <th className="table-th text-left">فی اکائی لاگت</th>
                <th className="table-th text-center">حالت</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.length === 0 ? (
                <tr><td colSpan={10} className="table-td text-center text-gray-400 italic py-8">کوئی بیچ موجود نہیں ہے۔</td></tr>
              ) : filteredBatches.map((b) => {
                const initBags = parseFloat(b.initialBags || '0');
                const remBags = parseFloat(b.remainingBags || '0');
                return (
                <tr key={b.id} className="table-row">
                  <td className="table-td font-mono font-bold text-brand-400 text-[11px]" dir="ltr">{b.batchNumber}</td>
                  <td className="table-td text-gray-800 font-medium">{b.item?.name}</td>
                  <td className="table-td">
                    <span className={b.ownershipType === 'OWN' ? 'badge-green' : 'badge-amber'}>
                      {b.ownershipType === 'OWN' ? 'ذاتی مال' : 'کمیشن مال'}
                    </span>
                  </td>
                  <td className="table-td text-gray-500 text-[11px]">
                    {b.supplier ? `${b.supplier.name} (${b.supplier.code})` : '—'}
                  </td>
                  <td className="table-td text-gray-400 text-[11px]" dir="ltr">
                    {new Date(b.receivedDate).toLocaleDateString('en-PK')}
                  </td>
                  <td className="table-td text-left font-mono text-gray-700">
                    {b.initialBaseQty} <span className="text-gray-400 text-[10px]">{b.baseUnitName}</span>
                  </td>
                  <td className="table-td text-left font-mono font-bold text-gray-900">
                    {b.remainingBaseQty} <span className="text-gray-400 text-[10px]">{b.baseUnitName}</span>
                  </td>
                  <td className="table-td text-center font-mono text-xs">
                    {initBags > 0 ? (
                      <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-800 rounded px-2 py-0.5 font-semibold">
                        {remBags} / {initBags}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                  <td className="table-td text-left font-mono text-sky-400" dir="ltr">
                    {b.ownershipType === 'OWN' ? `Rs. ${b.unitCost}` : '—'}
                  </td>
                  <td className="table-td text-center">
                    <span className="inline-flex items-center gap-1 badge-green">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
                      {b.status === 'EXHAUSTED' ? 'ختم' : b.status === 'ACTIVE' || !b.status ? 'فعال' : b.status}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Modal — avoids native window.confirm Electron input freeze */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
