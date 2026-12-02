import React from 'react';
import { Printer, Download, X, Building2, Calendar, Phone, MapPin } from 'lucide-react';
import { exportToCsv, printDocument } from '../../utils/exportUtils.js';

export interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'sale' | 'purchase' | 'commission';
  invoice: {
    id: number;
    invoiceNumber: string;
    invoiceDate: string;
    paymentMethod?: string;
    commissionPercentage?: string;
    grossAmount?: string;
    discountAmount?: string;
    netInvoiceAmount?: string;
    netLandedAmount?: string;
    paidAmount?: string;
    remainingBalance?: string;
    notes?: string;
    extraCharges?: Array<{ label: string; amount: string }>;
    customer?: { name: string; phone?: string; address?: string; code?: string };
    supplier?: { name: string; phone?: string; address?: string; code?: string };
    items?: Array<{
      id: number;
      enteredQuantity: string;
      enteredUnitName?: string;
      baseQuantity?: string;
      baseUnitName?: string;
      bags?: string;
      ratePerEnteredUnit?: string;
      discountAmount?: string;
      netAmount?: string;
      landedCost?: string;
      ownershipType?: string;
      notes?: string;
      item?: { name: string; code: string };
    }>;
  } | null;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ isOpen, onClose, type, invoice }) => {
  if (!isOpen || !invoice) return null;

  const isSale = type === 'sale';
  const isCommission = type === 'commission';
  const party = isSale ? invoice.customer : invoice.supplier;
  const netTotal = isSale ? invoice.netInvoiceAmount : invoice.netLandedAmount;

  const handleDownloadCsv = () => {
    if (isCommission) {
      const headers = ['نمبر شمار', 'جنس کا نام', 'تعداد (بوریاں)', 'اکائی', 'مقدار', 'وزن (کلوگرام)', 'معاہدہ نرخ (روپے)', 'تخمینی رقم (روپے)'];
      const rows = (invoice.items || []).map((it, idx) => [
        idx + 1,
        it.item?.name || 'جنس',
        parseFloat(it.bags || '0') > 0 ? parseFloat(it.bags || '0') : '0',
        it.enteredUnitName || 'KG',
        it.enteredQuantity,
        it.baseQuantity || it.enteredQuantity,
        it.ratePerEnteredUnit && parseFloat(it.ratePerEnteredUnit) > 0 ? it.ratePerEnteredUnit : '0.00',
        it.netAmount || '0.00',
      ]);
      rows.push([]);
      if (invoice.commissionPercentage) {
        rows.push(['', '', '', '', '', '', 'کمیشن شرح:', `${invoice.commissionPercentage}%`]);
      }
      if (invoice.extraCharges && invoice.extraCharges.length > 0) {
        invoice.extraCharges.forEach((ec) => {
          rows.push(['', '', '', '', '', '', `${ec.label}:`, ec.amount]);
        });
      }
      rows.push(['', '', '', '', '', '', 'تخمینی کل میزان:', netTotal || '0.00']);
      exportToCsv(`${invoice.invoiceNumber}_Commission_Receipt`, headers, rows);
      return;
    }

    const headers = ['نمبر شمار', 'جنس کا نام', 'ملکیت', 'تعداد (بوریاں)', 'مقدار', 'اکائی', 'نرخ (روپے)', 'رعایت (روپے)', 'کل رقم (روپے)'];
    const rows = (invoice.items || []).map((it, idx) => [
      idx + 1,
      it.item?.name || 'جنس',
      it.ownershipType === 'CONSIGNMENT' ? 'کمیشن' : 'اپنا مال',
      parseFloat(it.bags || '0') > 0 ? parseFloat(it.bags || '0') : '0',
      it.enteredQuantity,
      it.enteredUnitName || 'KG',
      it.ratePerEnteredUnit || '0.00',
      it.discountAmount || '0.00',
      it.netAmount || it.landedCost || '0.00',
    ]);

    rows.push([]);
    rows.push(['', '', '', '', '', '', '', 'کل قابلِ ادائیگی:', netTotal || '0.00']);
    rows.push(['', '', '', '', '', '', '', 'وصول / ادا شدہ:', invoice.paidAmount || '0.00']);
    rows.push(['', '', '', '', '', '', '', 'باقی رقم:', invoice.remainingBalance || '0.00']);

    exportToCsv(`${invoice.invoiceNumber}_Bill`, headers, rows);
  };

  const paymentMethodUrdu = (m?: string) => {
    switch (m) {
      case 'CASH': return 'نقد';
      case 'BANK': return 'بینک ٹرانسفر';
      case 'CREDIT': return 'ادھار';
      case 'PARTIAL': return 'جزوی ادائیگی';
      default: return m || '—';
    }
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0 print:overflow-visible">
      <div className="w-full max-w-3xl bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden my-6 print:shadow-none print:border-none print:rounded-none print:my-0 print:max-w-full">
        {/* Top Control Bar (Hidden on print) */}
        <div className="p-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              {invoice.invoiceNumber}
            </span>
            <span className="text-xs text-gray-500 font-medium">
              {isSale
                ? 'گاہک کا فروخت بل'
                : isCommission
                  ? 'کمیشن / امانت مال رسید'
                  : 'سپلائر خریداری بل'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-800 text-xs font-medium border border-gray-300 transition"
              title="ایکسل سی ایس وی ڈاؤن لوڈ کریں"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>ایکسل ڈاؤن لوڈ</span>
            </button>

            <button
              onClick={printDocument}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md transition"
              title="پرنٹ یا پی ڈی ایف محفوظ کریں"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>پرنٹ / پی ڈی ایف</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-200 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container */}
        <div id="invoice-print-area" dir="rtl" className="p-8 bg-white text-slate-900 text-xs font-sans print:p-2 print:m-0">
          {/* Header */}
          <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between">
            <div>
              <h1 className="text-xl font-black text-slate-900">ایس این انوینٹری و غلہ منڈی سسٹم</h1>
              <p className="text-xs text-slate-600 font-medium">ہول سیل غلہ منڈی • سرخ مرچ، ہلدی، دھنیا اور مصالحہ جات</p>
              <p className="text-[11px] text-slate-600 mt-0.5">دکان نمبر 24-B، خوابِ بہار بلاک، نیو گلشن منڈی، ملتان۔</p>
              <p className="text-[11px] text-slate-700 font-semibold">فون: 03336124693 شاہد نواب | 03045014860 عباس شاہد</p>
            </div>
            <div className="text-left">
              <span className="inline-block px-3 py-1 bg-slate-900 text-white font-bold text-xs rounded">
                {isSale
                  ? 'فروخت بل'
                  : isCommission
                    ? 'امانت رسید'
                    : 'خریداری بل'}
              </span>
              <p className="mt-1 font-mono font-bold text-sm text-slate-900">{invoice.invoiceNumber}</p>
              <p className="text-gray-400 text-[11px]">تاریخ: {new Date(invoice.invoiceDate).toLocaleDateString('ur-PK')}</p>
            </div>
          </div>

          {/* Party & Terms Info */}
          <div className="grid grid-cols-2 gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200 mb-5">
            <div>
              <span className="text-[10px] font-bold text-gray-500">
                {isSale
                  ? 'نامِ گاہک:'
                  : isCommission
                    ? 'وصول از سپلائر / بیوپاری:'
                    : 'خرید از سپلائر:'}
              </span>
              <h3 className="text-sm font-bold text-slate-900 mt-0.5">{party?.name || 'نقد گاہک / پارٹی'}</h3>
              {party?.phone && <p className="text-slate-600 text-[11px]">فون: <span dir="ltr">{party.phone}</span></p>}
              {party?.address && <p className="text-slate-600 text-[11px]">پتہ: {party.address}</p>}
            </div>
            <div className="text-left">
              <span className="text-[10px] font-bold text-gray-500">
                {isCommission ? 'کمیشن کی تفصیل:' : 'ادائیگی کی تفصیل:'}
              </span>
              {isCommission ? (
                <p className="text-xs font-bold text-emerald-800 mt-0.5">
                  کمیشن کی شرح: {invoice.commissionPercentage || '—'}%
                </p>
              ) : (
                <p className="text-xs font-bold text-slate-800 mt-0.5">طریقہ ادائیگی: {paymentMethodUrdu(invoice.paymentMethod)}</p>
              )}
              {invoice.notes && <p className="text-[11px] text-gray-500 italic mt-1">نوٹ: {invoice.notes}</p>}
            </div>
          </div>

          {/* Line Items Table */}
          <table className="w-full text-right border-collapse mb-5">
            <thead>
              <tr className="border-b-2 border-slate-900 bg-slate-100 text-slate-700 font-bold text-[11px]">
                <th className="py-2 px-2 text-center w-8">#</th>
                <th className="py-2 px-2">جنس کا نام</th>
                <th className="py-2 px-2 text-center">تعداد</th>
                <th className="py-2 px-2 text-center">اکائی</th>
                <th className="py-2 px-2 text-left">وزن / مقدار</th>
                <th className="py-2 px-2 text-left">{isCommission ? 'معاہدہ نرخ' : 'نرخ'}</th>
                {!isCommission && <th className="py-2 px-2 text-left">رعایت</th>}
                <th className="py-2 px-2 text-left">{isCommission ? 'تخمینی رقم' : 'کل رقم'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {(invoice.items || []).map((it, idx) => (
                <tr key={it.id || idx}>
                  <td className="py-2 px-2 text-center font-mono text-gray-400">{idx + 1}</td>
                  <td className="py-2 px-2 font-bold text-slate-900">
                    <div>
                      {it.item?.name || 'جنس'}
                      {(it.ownershipType === 'CONSIGNMENT' || isCommission) && (
                        <span className="mr-1.5 text-[9px] font-semibold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                          کمیشن
                        </span>
                      )}
                    </div>
                    {it.notes && <div className="text-[10px] font-normal text-slate-500 mt-0.5">{it.notes}</div>}
                  </td>
                  <td className="py-2 px-2 text-center font-mono font-semibold text-slate-700">
                    {parseFloat(it.bags || '0') > 0 ? parseFloat(it.bags || '0') : '—'}
                  </td>
                  <td className="py-2 px-2 text-center text-slate-600">{it.enteredUnitName || 'KG'}</td>
                  <td className="py-2 px-2 text-left font-mono font-medium">
                    <div>{parseFloat(it.enteredQuantity || '0').toFixed(3).replace(/\.?0+$/, '') || '0'}</div>
                    {it.baseQuantity && it.enteredUnitName && it.baseUnitName && it.enteredUnitName !== it.baseUnitName && (
                      <div className="text-[10px] text-slate-500">
                        ({parseFloat(it.baseQuantity).toFixed(2)} {it.baseUnitName})
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-2 text-left font-mono font-medium">
                    {isCommission && !(parseFloat(it.ratePerEnteredUnit || '0') > 0)
                      ? '—'
                      : parseFloat(it.ratePerEnteredUnit || '0').toFixed(2)}
                  </td>
                  {!isCommission && (
                    <td className="py-2 px-2 text-left font-mono text-gray-400">{it.discountAmount || '0.00'}</td>
                  )}
                  <td className="py-2 px-2 text-left font-mono font-bold text-slate-900">
                    {isCommission && !(parseFloat(it.netAmount || '0') > 0)
                      ? '—'
                      : parseFloat(it.netAmount || it.landedCost || '0').toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals Summary */}
          <div className="flex justify-end mb-8">
            <div className="w-72 space-y-1.5 border-t-2 border-slate-900 pt-2 text-xs">
              {(() => {
                const itemsSum = (invoice.items || []).reduce(
                  (acc, it) => acc + (parseFloat(it.netAmount || it.landedCost || '0') || 0),
                  0
                );
                const explicitExtras = invoice.extraCharges || [];
                const expenseMatches = explicitExtras.length === 0 && invoice.notes
                  ? Array.from(
                      invoice.notes.matchAll(
                        /(Bardana|Commission|Tulai|Rerhi Kiraya|Loading|Other Expense|Extra Charges|Extra|باردانہ|کمیشن|تلائی|ریڑھی کرایہ|لوڈنگ|دیگر اخراجات|اضافی اخراجات)(?:\s*\(([^)]+)\))?:\s*Rs\.([\d.]+)/g
                      )
                    )
                  : [];
                const urduExpenseLabel = (raw: string, sub?: string) => {
                  const map: Record<string, string> = {
                    Bardana: 'باردانہ',
                    Commission: 'کمیشن',
                    Tulai: 'تلائی',
                    'Rerhi Kiraya': 'ریڑھی کرایہ',
                    Loading: 'لوڈنگ',
                    'Other Expense': 'دیگر اخراجات',
                    'Extra Charges': 'اضافی اخراجات',
                    Extra: 'اضافی خرچ',
                  };
                  if (raw === 'Extra' && sub) return sub;
                  const base = map[raw] || raw;
                  return sub ? `${base} (${sub})` : base;
                };
                const hasExpenses = explicitExtras.length > 0 || expenseMatches.length > 0;
                return (
                  <>
                    {(hasExpenses || isCommission) && itemsSum > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>{isCommission ? 'اجناس کی تخمینی مالیت:' : 'اجناس کا کل:'}</span>
                        <span className="font-mono">Rs. {itemsSum.toFixed(2)}</span>
                      </div>
                    )}
                    {explicitExtras.map((ec, i) => (
                      <div key={`ex-${i}`} className="flex justify-between text-slate-600">
                        <span>+ {ec.label}:</span>
                        <span className="font-mono">Rs. {parseFloat(ec.amount || '0').toFixed(2)}</span>
                      </div>
                    ))}
                    {expenseMatches.map((m, i) => {
                      const label = urduExpenseLabel(m[1], m[2]);
                      return (
                        <div key={i} className="flex justify-between text-slate-600">
                          <span>+ {label}:</span>
                          <span className="font-mono">Rs. {parseFloat(m[3]).toFixed(2)}</span>
                        </div>
                      );
                    })}
                    {!hasExpenses && !isCommission && invoice.grossAmount && (
                      <div className="flex justify-between text-slate-600">
                        <span>مجموعی رقم:</span>
                        <span className="font-mono">Rs. {invoice.grossAmount}</span>
                      </div>
                    )}
                  </>
                );
              })()}
              {invoice.discountAmount && parseFloat(invoice.discountAmount) > 0 && (
                <div className="flex justify-between text-rose-600">
                  <span>رعایت:</span>
                  <span className="font-mono">-Rs. {invoice.discountAmount}</span>
                </div>
              )}
              {(() => {
                const totalBags = (invoice.items || []).reduce((acc, it) => acc + (parseFloat(it.bags || '0') || 0), 0);
                if (totalBags <= 0) return null;
                return (
                  <div className="flex justify-between text-slate-700 font-semibold">
                    <span>کل تعداد (بوریاں):</span>
                    <span className="font-mono">{totalBags}</span>
                  </div>
                );
              })()}
              <div className="flex justify-between text-sm font-black text-slate-900 border-t border-slate-300 pt-1">
                <span>{isCommission ? 'کل تخمینی میزان:' : 'کل قابلِ ادائیگی میزان:'}</span>
                <span className="font-mono">Rs. {parseFloat(netTotal || '0').toFixed(2)}</span>
              </div>
              {!isCommission && (
                <>
                  <div className="flex justify-between text-slate-600">
                    <span>وصول / ادا شدہ رقم:</span>
                    <span className="font-mono text-emerald-700 font-bold">Rs. {invoice.paidAmount || '0.00'}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1">
                    <span>باقی رقم:</span>
                    <span className="font-mono text-rose-700 font-bold">Rs. {invoice.remainingBalance || '0.00'}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-300 text-center text-gray-400 text-[11px]">
            <div>
              <div className="border-b border-slate-400 w-44 mx-auto mb-1"></div>
              <span>دستخط مالک</span>
            </div>
            <div>
              <div className="border-b border-slate-400 w-44 mx-auto mb-1"></div>
              <span>
                {isCommission
                  ? 'دستخط سپلائر / بیوپاری'
                  : 'دستخط وصول کنندہ'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
