import React, { useEffect, useState } from 'react';
import {
  UserCheck,
  ShieldAlert,
  Phone,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  X,
  User,
  Coins,
  History,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  FileText
} from 'lucide-react';
import { api } from '../api/client.js';
import { ConfirmModal, type ConfirmDialogState } from '../components/common/ConfirmModal.js';

interface EmployeeAdvanceItem {
  id: string;
  date: string;
  amount: string;
  type: 'GIVEN' | 'DEDUCTED';
  notes?: string;
}

interface EmployeeSalaryPayment {
  id: number;
  voucherNumber: string;
  date: string;
  amount: string;
  narration?: string;
}

interface Employee {
  id: number;
  name: string;
  phone: string;
  address?: string;
  jobTitle: string;
  salary: string;
  joiningDate: string;
  openingBalance?: string;
  currentAdvance?: string;
  advances?: EmployeeAdvanceItem[];
  notes?: string;
  totalSalaryPaid?: string;
  lastSalaryPaidDate?: string | null;
  lastSalaryPaidAmount?: string | null;
  salaryPayments?: EmployeeSalaryPayment[];
}

interface CashAccount {
  id: number;
  accountName: string;
  accountType: string;
  currentBalance: string;
}

export const EmployeesPage: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cashAccounts, setCashAccounts] = useState<CashAccount[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [salary, setSalary] = useState('30000.00');
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().split('T')[0]);
  const [address, setAddress] = useState('');

  // Advance modal state
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [advanceEmp, setAdvanceEmp] = useState<Employee | null>(null);
  const [advanceType, setAdvanceType] = useState<'GIVEN' | 'DEDUCTED'>('GIVEN');
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceDate, setAdvanceDate] = useState(new Date().toISOString().split('T')[0]);
  const [advanceCashAccountId, setAdvanceCashAccountId] = useState('');
  const [advanceNotes, setAdvanceNotes] = useState('');

  // History modal state
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyEmp, setHistoryEmp] = useState<Employee | null>(null);

  const loadData = async () => {
    try {
      const [empData, accData] = await Promise.all([
        api.get<Employee[]>('/parties/employees'),
        api.get<CashAccount[]>('/vouchers/accounts').catch(() => [] as CashAccount[]),
      ]);
      setEmployees(empData);
      setCashAccounts(accData);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setJobTitle('');
    setSalary('30000.00');
    setOpeningBalance('0.00');
    setJoiningDate(new Date().toISOString().split('T')[0]);
    setAddress('');
  };

  const handleEdit = (emp: Employee) => {
    setEditingId(emp.id);
    setName(emp.name);
    setPhone(emp.phone);
    setJobTitle(emp.jobTitle);
    setSalary(emp.salary);
    setOpeningBalance(emp.openingBalance || '0.00');
    setJoiningDate(emp.joiningDate ? emp.joiningDate.split('T')[0] : new Date().toISOString().split('T')[0]);
    setAddress(emp.address || '');
    setIsModalOpen(true);
  };

  const handleDelete = (emp: Employee) => {
    setConfirmDialog({
      isOpen: true,
      title: 'ملازم حذف کریں',
      message: `کیا آپ ملازم "${emp.name}" کو حذف کرنا چاہتے ہیں؟`,
      confirmLabel: 'جی ہاں، حذف کریں',
      isDestructive: true,
      onConfirm: async () => {
        // Optimistic UI update
        setEmployees((prev) => prev.filter((e) => e.id !== emp.id));
        try {
          await api.delete(`/parties/employees/${emp.id}`);
          setStatusMsg(`ملازم ${emp.name} حذف کر دیا گیا۔`);
          loadData();
        } catch (err: unknown) {
          setStatusMsg(err instanceof Error ? err.message : 'حذف کرنے میں ناکامی ہوئی');
          loadData();
        }
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg(null);
    try {
      const payload = {
        name,
        phone,
        jobTitle,
        salary,
        openingBalance,
        joiningDate,
        address
      };
      if (editingId) {
        await api.put(`/parties/employees/${editingId}`, payload);
        setStatusMsg(`${name} کی تفصیل تبدیل کر دی گئی۔`);
      } else {
        await api.post('/parties/employees', payload);
        setStatusMsg(`${name} کامیابی سے رجسٹر ہو گیا۔`);
      }
      setIsModalOpen(false);
      resetForm();
      loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'محفوظ کرنے میں ناکامی ہوئی');
    } finally {
      setLoading(false);
    }
  };

  // Open Advance Modal
  const openAdvanceModal = (emp: Employee, defaultType: 'GIVEN' | 'DEDUCTED' = 'GIVEN') => {
    setAdvanceEmp(emp);
    setAdvanceType(defaultType);
    setAdvanceAmount('');
    setAdvanceDate(new Date().toISOString().split('T')[0]);
    setAdvanceCashAccountId(cashAccounts.length > 0 ? String(cashAccounts[0].id) : '');
    setAdvanceNotes('');
    setIsAdvanceModalOpen(true);
  };

  // Submit Advance / Deduction
  const handleAdvanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advanceEmp) return;
    if (!advanceAmount || parseFloat(advanceAmount) <= 0) {
      alert('براہ کرم درست رقم درج کریں۔');
      return;
    }
    setLoading(true);
    setStatusMsg(null);
    try {
      await api.post(`/parties/employees/${advanceEmp.id}/advance`, {
        date: advanceDate,
        amount: advanceAmount,
        type: advanceType,
        cashBankAccountId: advanceCashAccountId ? Number(advanceCashAccountId) : undefined,
        notes: advanceNotes,
      });
      setStatusMsg(
        advanceType === 'GIVEN'
          ? `${advanceEmp.name} کو Rs. ${advanceAmount} پیشگی (ایڈوانس) دیا گیا۔`
          : `${advanceEmp.name} سے Rs. ${advanceAmount} پیشگی واپس / کٹوتی وصول ہوئی۔`
      );
      setIsAdvanceModalOpen(false);
      loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'پیشگی محفوظ کرنے میں ناکامی ہوئی');
    } finally {
      setLoading(false);
    }
  };

  // Open History Modal
  const openHistoryModal = (emp: Employee) => {
    setHistoryEmp(emp);
    setIsHistoryModalOpen(true);
  };

  // Delete an advance entry
  const handleDeleteAdvance = (empId: number, advanceId: string) => {
    setConfirmDialog({
      isOpen: true,
      title: 'پیشگی ریکارڈ حذف کریں',
      message: 'کیا آپ یہ پیشگی / ایڈوانس ریکارڈ حذف کرنا چاہتے ہیں؟',
      confirmLabel: 'جی ہاں، حذف کریں',
      isDestructive: true,
      onConfirm: async () => {
        try {
          await api.delete(`/parties/employees/${empId}/advance/${advanceId}`);
          setStatusMsg('پیشگی ریکارڈ حذف کر دیا گیا۔');
          const updated = await api.get<Employee[]>('/parties/employees');
          setEmployees(updated);
          const found = updated.find((x) => x.id === empId);
          if (found) setHistoryEmp(found);
        } catch (err: unknown) {
          setStatusMsg(err instanceof Error ? err.message : 'حذف کرنے میں ناکامی ہوئی');
        }
      },
    });
  };

  const totalPayroll = employees.reduce((a, e) => a + parseFloat(e.salary || '0'), 0);
  const totalPaidSalary = employees.reduce((a, e) => a + parseFloat(e.totalSalaryPaid || '0'), 0);
  const totalAdvances = employees.reduce((a, e) => a + parseFloat(e.currentAdvance || '0'), 0);

  return (
    <div className="page-wrapper">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            <UserCheck className="w-5 h-5 text-brand-600" /> ملازمین کا ریکارڈ
          </h1>
          <p className="page-subtitle">
            ملازمین کی تنخواہ اور پیشگی (ایڈوانس) کا حساب کتاب
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" /> نیا ملازم شامل کریں
        </button>
      </div>

      <div className="alert-warning">
        <ShieldAlert className="w-4 h-4 flex-shrink-0" />
        <span>
          ملازمین کے کھاتے صرف تنخواہ اور پیشگی (ایڈوانس) کے ریکارڈ کے لیے ہیں، سسٹم لاگ ان کے لیے نہیں۔
        </span>
      </div>

      {statusMsg && (
        <div className="alert-success">
          <CheckCircle className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="card p-3">
          <span className="text-[11px] text-gray-500 font-semibold">کل ملازمین</span>
          <div className="text-xl font-bold text-brand-600 mt-1">{employees.length}</div>
        </div>
        <div className="card p-3">
          <span className="text-[11px] text-gray-500 font-semibold">ماہانہ تنخواہیں</span>
          <div className="text-lg font-bold font-mono text-amber-600 mt-1" dir="ltr">Rs. {totalPayroll.toFixed(2)}</div>
        </div>
        <div className="card p-3 bg-emerald-50/50 border-emerald-200">
          <span className="text-[11px] text-emerald-700 font-bold">ادا شدہ تنخواہیں</span>
          <div className="text-lg font-bold font-mono text-emerald-800 mt-1" dir="ltr">Rs. {totalPaidSalary.toFixed(2)}</div>
        </div>
        <div className="card p-3 bg-rose-50/50 border-rose-200">
          <span className="text-[11px] text-rose-700 font-bold">ملازمین کا کل ایڈوانس</span>
          <div className="text-lg font-bold font-mono text-rose-700 mt-1" dir="ltr">Rs. {totalAdvances.toFixed(2)}</div>
        </div>
        <div className="card p-3">
          <span className="text-[11px] text-gray-500 font-semibold">فعال ملازمین</span>
          <div className="text-xl font-bold text-sky-600 mt-1">{employees.length}</div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <table className="table-base">
          <thead className="table-head">
            <tr>
              <th className="table-th">ملازم کا نام</th>
              <th className="table-th">عہدہ</th>
              <th className="table-th">فون نمبر</th>
              <th className="table-th text-left">ماہانہ تنخواہ</th>
              <th className="table-th text-left text-emerald-700">ادا شدہ تنخواہ</th>
              <th className="table-th text-left">سابقہ بقایا</th>
              <th className="table-th text-left">موجودہ ایڈوانس</th>
              <th className="table-th text-center w-52">عمل</th>
            </tr>
          </thead>
          <tbody>
            {employees.length === 0 ? (
              <tr>
                <td colSpan={8} className="table-td text-center text-gray-400 italic py-10">
                  ابھی کوئی ملازم درج نہیں ہے۔ نیا ملازم شامل کرنے کے لیے اوپر بٹن دبائیں۔
                </td>
              </tr>
            ) : (
              employees.map((emp) => {
                const adv = parseFloat(emp.currentAdvance || '0');
                const op = parseFloat(emp.openingBalance || '0');
                const paidSalary = parseFloat(emp.totalSalaryPaid || '0');
                return (
                  <tr key={emp.id} className="table-row">
                    <td className="table-td font-medium text-gray-900">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-brand-50 text-brand-700 flex items-center justify-center font-bold text-xs">
                          {emp.name.charAt(0).toUpperCase()}
                        </div>
                        <span>{emp.name}</span>
                      </div>
                    </td>
                    <td className="table-td">
                      <span className="badge-blue">{emp.jobTitle}</span>
                    </td>
                    <td className="table-td text-gray-500">
                      <div className="flex items-center gap-1.5 text-xs">
                        <Phone className="w-3 h-3 text-gray-400" />
                        <span dir="ltr">{emp.phone}</span>
                      </div>
                    </td>
                    <td className="table-td text-left font-mono font-bold text-gray-900" dir="ltr">
                      Rs. {emp.salary}
                    </td>
                    <td className="table-td text-left font-mono font-bold">
                      {paidSalary > 0 ? (
                        <div>
                          <span className="px-2 py-0.5 rounded-md text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 inline-block" dir="ltr">
                            Rs. {emp.totalSalaryPaid}
                          </span>
                          {emp.lastSalaryPaidDate && (
                            <div className="text-[10px] text-gray-400 font-normal mt-0.5">
                              ادائیگی: <span dir="ltr">{emp.lastSalaryPaidDate}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs" dir="ltr">Rs. 0.00</span>
                      )}
                    </td>
                    <td className="table-td text-left font-mono text-gray-600 text-xs" dir="ltr">
                      Rs. {op.toFixed(2)}
                    </td>
                    <td className="table-td text-left font-mono font-bold">
                      <span className={`px-2 py-0.5 rounded-md text-xs ${adv > 0 ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'text-gray-500'}`} dir="ltr">
                        Rs. {adv.toFixed(2)}
                      </span>
                    </td>
                    <td className="table-td text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openAdvanceModal(emp, 'GIVEN')}
                          className="px-2 py-1 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold text-[11px] shadow-xs cursor-pointer flex items-center gap-1"
                          title="پیشگی رقم یا کٹوتی درج کریں"
                        >
                          <Coins className="w-3 h-3" /> پیشگی / ایڈوانس
                        </button>
                        <button
                          type="button"
                          onClick={() => openHistoryModal(emp)}
                          className="p-1 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
                          title="پیشگی اور تنخواہ کی تفصیل دیکھیں"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEdit(emp)}
                          className="p-1 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
                          title="تفصیل میں ترمیم کریں"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(emp)}
                          disabled={loading}
                          className="p-1 rounded-lg hover:bg-gray-100 text-gray-600 hover:text-rose-600 transition-colors"
                          title="ملازم حذف کریں"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Add / Edit Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg card overflow-hidden animate-fade-in shadow-xl">
            <div className="card-header flex items-center justify-between p-4 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white">
                  <User className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-gray-900">
                  {editingId ? 'ملازم کی تفصیل میں ترمیم کریں' : 'نیا ملازم شامل کریں'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsModalOpen(false);
                  resetForm();
                }}
                className="btn-ghost p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label text-xs font-semibold text-gray-700">ملازم کا نام *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثلاً محمد علی"
                    className="form-input text-xs"
                  />
                </div>
                <div>
                  <label className="form-label text-xs font-semibold text-gray-700">فون نمبر *</label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03001234567"
                    dir="ltr"
                    className="form-input text-xs"
                  />
                </div>
                <div>
                  <label className="form-label text-xs font-semibold text-gray-700">عہدہ / ذمہ داری *</label>
                  <input
                    type="text"
                    required
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="مثلاً منشی، ہیلپر، ڈرائیور"
                    className="form-input text-xs"
                  />
                </div>
                <div>
                  <label className="form-label text-xs font-semibold text-gray-700">ماہانہ تنخواہ (روپے) *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={salary}
                    onChange={(e) => setSalary(e.target.value)}
                    className="form-input font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="form-label text-xs font-semibold text-gray-700">
                    سابقہ بقایا / پرانا ایڈوانس (روپے)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    placeholder="0.00"
                    className="form-input font-mono text-xs"
                  />
                  <p className="text-[10px] text-gray-400 mt-0.5">پرانا کھڑا ایڈوانس اگر کوئی ہو</p>
                </div>
                <div>
                  <label className="form-label text-xs font-semibold text-gray-700">شمولیت کی تاریخ</label>
                  <input
                    type="date"
                    required
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="form-input text-xs"
                  />
                </div>
                <div className="col-span-2">
                  <label className="form-label text-xs font-semibold text-gray-700">پتہ (اختیاری)</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="رہائش / شہر"
                    className="form-input text-xs"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetForm();
                  }}
                  className="btn-secondary flex-1"
                >
                  منسوخ کریں
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary flex-1 justify-center"
                >
                  {loading ? 'محفوظ ہو رہا ہے…' : editingId ? 'تبدیل کریں' : 'محفوظ کریں'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Advance Modal: Advance Do / Katauti */}
      {isAdvanceModalOpen && advanceEmp && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md card overflow-hidden animate-fade-in shadow-xl">
            <div className="card-header flex items-center justify-between p-4 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-green-600 flex items-center justify-center text-white">
                  <Coins className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    پیشگی حساب: {advanceEmp.name}
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    موجودہ باقی ایڈوانس: <strong className="text-rose-600" dir="ltr">Rs. {advanceEmp.currentAdvance || '0.00'}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAdvanceModalOpen(false)}
                className="btn-ghost p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdvanceSubmit} className="p-5 space-y-4">
              {/* Type Switch: GIVEN vs DEDUCTED */}
              <div>
                <label className="form-label text-xs font-semibold text-gray-700">پیشگی کی نوعیت</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setAdvanceType('GIVEN')}
                    className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                      advanceType === 'GIVEN'
                        ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-xs'
                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    <ArrowUpRight className="w-4 h-4 text-rose-600" />
                    <span>ایڈوانس دیا (نقد ادائیگی)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdvanceType('DEDUCTED')}
                    className={`p-2.5 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                      advanceType === 'DEDUCTED'
                        ? 'bg-green-50 border-green-300 text-green-700 shadow-xs'
                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    <ArrowDownLeft className="w-4 h-4 text-green-600" />
                    <span>کٹوتی / واپسی وصول</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="form-label text-xs font-semibold text-gray-700">رقم (روپے) *</label>
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="مثلاً 5000"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  className="form-input font-mono text-base font-bold"
                />
              </div>

              <div>
                <label className="form-label text-xs font-semibold text-gray-700">تاریخ *</label>
                <input
                  type="date"
                  required
                  value={advanceDate}
                  onChange={(e) => setAdvanceDate(e.target.value)}
                  className="form-input text-xs"
                />
              </div>

              <div>
                <label className="form-label text-xs font-semibold text-gray-700">
                  نقد / بینک کھاتہ (اختیاری)
                </label>
                <select
                  value={advanceCashAccountId}
                  onChange={(e) => setAdvanceCashAccountId(e.target.value)}
                  className="form-select text-xs mt-1"
                >
                  <option value="">— صرف ملازم کے کھاتے میں درج کریں (نقد کھاتے سے کٹوتی نہیں) —</option>
                  {cashAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.accountName} ({a.accountType}) — Rs. {a.currentBalance}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-400 mt-1">
                  {advanceType === 'GIVEN'
                    ? 'اگر کھاتہ منتخب کریں گے تو نقد رقم اس کھاتے سے نکل جائے گی۔'
                    : 'اگر کھاتہ منتخب کریں گے تو واپسی کی رقم اس کھاتے میں جمع ہو جائے گی۔'}
                </p>
              </div>

              <div>
                <label className="form-label text-xs font-semibold text-gray-700">تفصیل / وضاحت</label>
                <input
                  type="text"
                  placeholder="مثلاً گھریلو ضرورت کے لیے ایڈوانس، تنخواہ سے کٹوتی"
                  value={advanceNotes}
                  onChange={(e) => setAdvanceNotes(e.target.value)}
                  className="form-input text-xs"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdvanceModalOpen(false)}
                  className="btn-secondary flex-1"
                >
                  منسوخ کریں
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className={`btn-primary flex-1 justify-center ${advanceType === 'GIVEN' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-green-600 hover:bg-green-700'}`}
                >
                  {loading ? 'محفوظ ہو رہا ہے…' : advanceType === 'GIVEN' ? 'ایڈوانس محفوظ کریں' : 'کٹوتی محفوظ کریں'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Advance History / Tafseel Modal */}
      {isHistoryModalOpen && historyEmp && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xl card overflow-hidden animate-fade-in shadow-xl max-h-[85vh] flex flex-col">
            <div className="card-header flex items-center justify-between p-4 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    {historyEmp.name} — پیشگی اور تنخواہ کا حساب
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    عہدہ: {historyEmp.jobTitle} | تنخواہ: <span dir="ltr">Rs. {historyEmp.salary}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="btn-ghost p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              {/* Summary stats */}
              <div className="grid grid-cols-3 gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200 text-xs">
                <div>
                  <span className="text-gray-500">سابقہ بقایا:</span>
                  <div className="font-mono font-bold text-sm text-gray-800" dir="ltr">
                    Rs. {parseFloat(historyEmp.openingBalance || '0').toFixed(2)}
                  </div>
                </div>
                <div>
                  <span className="text-gray-500">کل ایڈوانس دیا:</span>
                  <div className="font-mono font-bold text-sm text-rose-600" dir="ltr">
                    Rs. {((historyEmp.advances || [])
                      .filter((a) => a.type === 'GIVEN')
                      .reduce((sum, a) => sum + parseFloat(a.amount || '0'), 0)).toFixed(2)}
                  </div>
                </div>
                <div>
                  <span className="text-gray-500">موجودہ باقی ایڈوانس:</span>
                  <div className="font-mono font-bold text-sm text-brand-700" dir="ltr">
                    Rs. {parseFloat(historyEmp.currentAdvance || '0').toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Action bar */}
              <div className="flex justify-between items-center pt-1">
                <span className="text-xs font-bold text-gray-700">تمام ایڈوانس اور کٹوتی کے اندراجات:</span>
                <button
                  type="button"
                  onClick={() => {
                    setIsHistoryModalOpen(false);
                    openAdvanceModal(historyEmp, 'GIVEN');
                  }}
                  className="btn-primary text-xs py-1 px-2.5"
                >
                  <Plus className="w-3.5 h-3.5" /> نیا ایڈوانس / کٹوتی
                </button>
              </div>

              {/* List */}
              {(!historyEmp.advances || historyEmp.advances.length === 0) ? (
                <div className="text-center py-8 text-gray-400 italic text-xs border border-dashed rounded-xl">
                  ابھی تک کوئی پیشگی ریکارڈ درج نہیں ہے۔
                </div>
              ) : (
                <div className="space-y-2">
                  {historyEmp.advances.map((adv) => (
                    <div
                      key={adv.id}
                      className="p-3 rounded-xl border border-gray-200 bg-white flex items-center justify-between text-xs hover:border-gray-300 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                          adv.type === 'GIVEN' ? 'bg-rose-100 text-rose-700' : 'bg-green-100 text-green-700'
                        }`}>
                          {adv.type === 'GIVEN' ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownLeft className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-900">
                            {adv.type === 'GIVEN' ? 'ایڈوانس دیا' : 'کٹوتی / واپسی'}
                          </div>
                          <div className="text-[11px] text-gray-500 flex items-center gap-2 mt-0.5">
                            <span className="flex items-center gap-1" dir="ltr">
                              <Calendar className="w-3 h-3 text-gray-400" />
                              {adv.date}
                            </span>
                            {adv.notes && (
                              <span className="text-gray-600 italic">— {adv.notes}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className={`font-mono font-bold text-sm ${
                          adv.type === 'GIVEN' ? 'text-rose-600' : 'text-green-600'
                        }`} dir="ltr">
                          {adv.type === 'GIVEN' ? '+ Rs. ' : '- Rs. '}
                          {parseFloat(adv.amount).toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteAdvance(historyEmp.id, adv.id)}
                          className="text-gray-400 hover:text-rose-600 p-1"
                          title="اندراج حذف کریں"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Paid Salaries section */}
              <div className="pt-3 border-t border-gray-200">
                <span className="text-xs font-bold text-gray-700">تنخواہ کی ادائیگی کا ریکارڈ (بذریعہ واؤچر):</span>
                {(!historyEmp.salaryPayments || historyEmp.salaryPayments.length === 0) ? (
                  <div className="text-center py-4 text-gray-400 italic text-xs border border-dashed rounded-xl mt-2">
                    اس ملازم کو ابھی تک واؤچر کے ذریعے کوئی تنخواہ ادا نہیں کی گئی۔
                  </div>
                ) : (
                  <div className="space-y-2 mt-2">
                    {historyEmp.salaryPayments.map((sp) => (
                      <div
                        key={sp.id}
                        className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-emerald-100 text-emerald-700 font-bold text-xs">
                            روپے
                          </div>
                          <div>
                            <div className="font-semibold text-emerald-950 flex items-center gap-2">
                              <span>ماہانہ تنخواہ ادا شدہ</span>
                              <span className="badge-blue text-[10px]" dir="ltr">{sp.voucherNumber}</span>
                            </div>
                            <div className="text-[11px] text-gray-500 flex items-center gap-2 mt-0.5">
                              <span className="flex items-center gap-1" dir="ltr">
                                <Calendar className="w-3 h-3 text-gray-400" />
                                {sp.date}
                              </span>
                              {sp.narration && (
                                <span className="text-gray-600 italic">— {sp.narration}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-bold text-sm text-emerald-700" dir="ltr">
                          Rs. {parseFloat(sp.amount).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 border-t border-gray-200 bg-gray-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryModalOpen(false)}
                className="btn-secondary text-xs"
              >
                بند کریں
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal — avoids native window.confirm Electron input freeze */}
      <ConfirmModal dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />
    </div>
  );
};
