import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  Boxes,
  Percent,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  AlertTriangle,
  RefreshCw,
  Receipt,
  Calendar,
  CalendarDays,
  BarChart3,
  DollarSign,
  Package,
  Users,
  Truck,
  Clock,
} from 'lucide-react';
import { api } from '../api/client.js';

interface DashboardMetrics {
  sales: {
    today: string;
    thisWeek?: string;
    thisMonth: string;
    countToday: number;
    countWeek?: number;
    countMonth?: number;
  };
  purchases: { today: string; thisMonth: string; countToday: number };
  inventory: {
    ownStockBaseQty: string;
    ownStockValuation: string;
    consignmentStockBaseQty: string;
    totalPhysicalBaseQty: string;
    ownStockBags?: string;
    consignmentStockBags?: string;
    totalPhysicalBags?: string;
  };
  receivables: {
    totalCustomerReceivables: string;
    totalCustomerAdvances?: string;
  };
  payables: {
    ownPurchasesPayable: string;
    consignmentProceedsPayable: string;
    totalPayables: string;
    totalSupplierAdvances?: string;
  };
  liquidity: { cashInTill: string; bankBalance: string; totalLiquidFunds: string };
  commissionEarned: string;
  recentSales: Array<{
    id: number;
    invoiceNumber: string;
    invoiceDate: string;
    netInvoiceAmount: string;
    customer: { name: string };
  }>;
  systemStatus: {
    isServerHealthy: boolean;
    isDbConnected: boolean;
    pendingSyncEventsCount: number;
    serverTime: string;
  };
}

/* ── Stat Card variants ── */
interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  sub2?: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;   // tailwind gradient classes
  textColor?: string;
}

const StatCard: React.FC<StatCardProps> = ({
  label, value, sub, sub2, icon: Icon, gradient, textColor = 'text-white',
}) => (
  <div className={`stat-card bg-gradient-to-br ${gradient} text-white relative`}>
    {/* faint icon watermark */}
    <Icon className="absolute left-3 top-3 w-10 h-10 opacity-20" />
    <span className="stat-card-label">{label}</span>
    <span className={`stat-card-value ${textColor}`}>{value}</span>
    {sub && <span className="stat-card-sub">{sub}</span>}
    {sub2 && <span className="text-[10px] opacity-60 -mt-1">{sub2}</span>}
  </div>
);

/* ── Period card (Today / Weekly / Monthly) ── */
interface PeriodCardProps {
  label: string;
  amount: string;
  invoices: number;
  profit?: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
}

const PeriodCard: React.FC<PeriodCardProps> = ({
  label, amount, invoices, profit, icon: Icon, accentColor,
}) => (
  <div className="card p-4 flex flex-col gap-2">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-gray-500">{label}</span>
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${accentColor}`}>
        <Icon className="w-4 h-4 text-white" />
      </div>
    </div>
    <span className="text-2xl font-bold font-mono text-gray-900">
      {parseFloat(amount) === 0
        ? <span className="text-gray-400">0.00</span>
        : amount}
    </span>
    <span className="text-[11px] text-gray-400">
      {invoices} بل
    </span>
    {profit !== undefined && (
      <span className="text-[11px] text-gray-500">
        منافع:&nbsp;
        <span className={parseFloat(profit) >= 0 ? 'text-brand-400 font-semibold font-mono' : 'text-rose-400 font-semibold font-mono'}>
          {profit}
        </span>
      </span>
    )}
  </div>
);

/* ── Finance pill (Receivables / Payables / Cash / Net Worth) ── */
interface FinancePillProps {
  label: string;
  value: string;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  valueColor: string;
  iconBg: string;
}

const FinancePill: React.FC<FinancePillProps> = ({
  label, value, sub, icon: Icon, valueColor, iconBg,
}) => (
  <div className="card p-4 flex items-center gap-3">
    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}>
      <Icon className="w-5 h-5 text-white" />
    </div>
    <div className="min-w-0">
      <span className="text-[11px] text-gray-500 font-semibold">{label}</span>
      <div className={`font-mono font-bold text-base ${valueColor} leading-tight truncate`}>
        {value}
      </div>
      {sub && <span className="text-[10px] text-gray-400">{sub}</span>}
    </div>
  </div>
);

export const DashboardPage: React.FC = () => {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const fetchMetrics = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<DashboardMetrics>('/dashboard/metrics');
      setMetrics(data);
      setLastRefresh(new Date());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ڈیش بورڈ کا ڈیٹا لوڈ کرنے میں خرابی';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
    const interval = setInterval(fetchMetrics, 30000);
    return () => clearInterval(interval);
  }, []);

  if (loading && !metrics) {
    return (
      <div className="flex-1 flex items-center justify-center gap-3 text-gray-500 text-sm">
        <RefreshCw className="w-5 h-5 animate-spin text-brand-500" />
        <span>لائیو حساب کتاب لوڈ ہو رہا ہے…</span>
      </div>
    );
  }

  return (
    <div className="page-wrapper">
      {/* ── Title Row ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">
            <BarChart3 className="w-5 h-5 text-brand-400" />
            کاروباری ڈیش بورڈ
          </h1>
          <p className="page-subtitle">
            لائیو حساب کتاب &nbsp;•&nbsp; ہر 30 سیکنڈ بعد خودکار تازہ کاری
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-gray-400">
            <Clock className="w-3 h-3 inline ml-1" />
            <span dir="ltr">{lastRefresh.toLocaleTimeString()}</span>
          </span>
          <button onClick={fetchMetrics} className="btn-secondary">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            تازہ کریں
          </button>
        </div>
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div className="alert-error">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {metrics && (
        <>
          {/* ════ ROW 1 — 4 Colourful KPI Cards ════ */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="اپنا مال (اسٹاک)"
              value={metrics.inventory.ownStockBaseQty}
              sub={`مالیت: Rs. ${metrics.inventory.ownStockValuation}`}
              sub2={`کل وزن: ${metrics.inventory.totalPhysicalBaseQty} کلوگرام`}
              icon={Boxes}
              gradient="from-orange-500 to-red-600"
            />
            <StatCard
              label="امانت / کمیشن مال"
              value={metrics.inventory.consignmentStockBaseQty}
              sub={
                parseFloat(metrics.inventory.consignmentStockBags || '0') > 0
                  ? `باقی تعداد: ${parseFloat(metrics.inventory.consignmentStockBags || '0')}`
                  : 'کمیشن اسٹاک'
              }
              sub2="سپلائر کی ملکیت"
              icon={Package}
              gradient="from-teal-500 to-emerald-600"
            />
            <StatCard
              label="کل فروخت (اس ماہ)"
              value={`Rs. ${metrics.sales.thisMonth}`}
              sub={`آج کے بل: ${metrics.sales.countToday}`}
              sub2="ماہانہ کاروبار"
              icon={TrendingUp}
              gradient="from-sky-500 to-blue-600"
            />
            <StatCard
              label="کمیشن آمدنی"
              value={`Rs. ${metrics.commissionEarned}`}
              sub="آڑھت / کمیشن کمائی"
              sub2="مجموعی کمیشن"
              icon={Percent}
              gradient="from-pink-500 to-rose-600"
            />
          </div>

          {/* ════ ROW 2 — Today / Weekly / Monthly ════ */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <PeriodCard
              label="آج کی فروخت"
              amount={metrics.sales.today}
              invoices={metrics.sales.countToday}
              profit="0.00"
              icon={Receipt}
              accentColor="bg-brand-600"
            />
            <PeriodCard
              label="ہفتہ وار فروخت"
              amount={metrics.sales.thisWeek || metrics.sales.today}
              invoices={metrics.sales.countWeek ?? metrics.sales.countToday}
              profit="0.00"
              icon={CalendarDays}
              accentColor="bg-sky-600"
            />
            <PeriodCard
              label="ماہانہ فروخت"
              amount={metrics.sales.thisMonth}
              invoices={metrics.sales.countMonth ?? metrics.sales.countToday}
              profit="0.00"
              icon={Calendar}
              accentColor="bg-violet-600"
            />
          </div>

          {/* ════ ROW 3 — 4 Finance Pills ════ */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <FinancePill
              label="لینے والی رقم (وصولی)"
              value={`Rs. ${metrics.receivables.totalCustomerReceivables}`}
              sub={
                parseFloat(metrics.receivables.totalCustomerAdvances || '0') > 0
                  ? `گاہک ایڈوانس: Rs. ${metrics.receivables.totalCustomerAdvances}`
                  : 'گاہکوں پر ادھار'
              }
              icon={Users}
              valueColor="text-rose-400"
              iconBg="bg-rose-600"
            />
            <FinancePill
              label="دینے والی رقم (واجبات)"
              value={`Rs. ${metrics.payables.totalPayables}`}
              sub={
                parseFloat(metrics.payables.totalSupplierAdvances || '0') > 0
                  ? `بیوپاری ایڈوانس: Rs. ${metrics.payables.totalSupplierAdvances}`
                  : `اپنا: ${metrics.payables.ownPurchasesPayable} + کمیشن: ${metrics.payables.consignmentProceedsPayable}`
              }
              icon={Truck}
              valueColor="text-amber-400"
              iconBg="bg-amber-600"
            />
            <FinancePill
              label="نقد رقم (کیش)"
              value={`Rs. ${metrics.liquidity.cashInTill}`}
              sub="موجود نقد بیلنس"
              icon={Wallet}
              valueColor={
                parseFloat(metrics.liquidity.cashInTill) >= 0
                  ? 'text-brand-400'
                  : 'text-rose-400'
              }
              iconBg="bg-brand-600"
            />
            <FinancePill
              label="کل سرمایہ"
              value={`Rs. ${metrics.liquidity.totalLiquidFunds}`}
              sub="نقد اور بینک بیلنس"
              icon={BarChart3}
              valueColor="text-sky-400"
              iconBg="bg-sky-600"
            />
          </div>

          {/* ════ ROW 4 — Stock breakdown + Recent Sales ════ */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            {/* Stock split card */}
            <div className="card p-4 space-y-3 lg:col-span-2">
              <h3 className="section-title">
                <Boxes className="w-4 h-4 text-brand-400" />
                اسٹاک کی تفصیل
              </h3>
              <div className="space-y-3">
                {/* Own stock */}
                <div className="p-3 rounded-xl bg-brand-600/10 border border-brand-600/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-700">اپنا ذاتی مال</span>
                    <span className="badge-green">FIFO</span>
                  </div>
                  <div className="text-xl font-bold text-brand-400 font-mono">
                    {metrics.inventory.ownStockBaseQty}
                    <span className="text-xs text-gray-500 mr-1">کلوگرام</span>
                    {parseFloat(metrics.inventory.ownStockBags || '0') > 0 && (
                      <span className="text-xs text-gray-600 mr-2">({parseFloat(metrics.inventory.ownStockBags || '0')} تعداد)</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    مالیت:&nbsp;
                    <span className="text-gray-800 font-bold font-mono">
                      Rs. {metrics.inventory.ownStockValuation}
                    </span>
                  </div>
                </div>
                {/* Consignment stock */}
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-700">امانت / کمیشن مال</span>
                    <span className="badge-amber">بیوپاری کا مال</span>
                  </div>
                  <div className="text-xl font-bold text-amber-400 font-mono">
                    {metrics.inventory.consignmentStockBaseQty}
                    <span className="text-xs text-gray-500 mr-1">کلوگرام</span>
                    {parseFloat(metrics.inventory.consignmentStockBags || '0') > 0 && (
                      <span className="text-xs text-gray-600 mr-2">({parseFloat(metrics.inventory.consignmentStockBags || '0')} تعداد)</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    فروخت پر بیوپاری کو ادائیگی واجب ہوگی
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Sales table */}
            <div className="card lg:col-span-3 overflow-hidden">
              <div className="card-header">
                <h3 className="section-title">
                  <Receipt className="w-4 h-4 text-brand-400" />
                  حالیہ فروخت
                </h3>
                <span className="text-[10px] text-gray-400">تازہ ترین بل</span>
              </div>
              <table className="table-base">
                <thead className="table-head">
                  <tr>
                    <th className="table-th">بل نمبر</th>
                    <th className="table-th">گاہک</th>
                    <th className="table-th">تاریخ</th>
                    <th className="table-th text-left">رقم</th>
                  </tr>
                </thead>
                <tbody>
                  {(!metrics.recentSales || metrics.recentSales.length === 0) ? (
                    <tr>
                      <td colSpan={4} className="table-td text-center text-gray-400 italic py-8">
                        آج ابھی تک کوئی فروخت درج نہیں ہوئی۔
                      </td>
                    </tr>
                  ) : (
                    metrics.recentSales.slice(0, 8).map((s) => (
                      <tr key={s.id} className="table-row">
                        <td className="table-td font-mono font-bold text-brand-400 text-[11px]">
                          {s.invoiceNumber}
                        </td>
                        <td className="table-td text-gray-800 font-medium">{s.customer?.name}</td>
                        <td className="table-td text-gray-400 text-[10px]">
                          {new Date(s.invoiceDate).toLocaleDateString('ur-PK')}
                        </td>
                        <td className="table-td text-left font-mono font-bold text-gray-900">
                          Rs. {s.netInvoiceAmount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ════ ROW 5 — Purchases row ════ */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4 flex items-center gap-3 col-span-2 lg:col-span-1">
              <div className="w-10 h-10 rounded-xl bg-sky-600 flex items-center justify-center flex-shrink-0">
                <ShoppingCart className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="text-[11px] text-gray-400 font-semibold">آج کی خریداری</span>
                <div className="font-mono font-bold text-base text-gray-900 leading-tight">
                  Rs. {metrics.purchases.today}
                </div>
                <span className="text-[10px] text-gray-400">
                  {metrics.purchases.countToday} بل
                </span>
              </div>
            </div>
            <div className="card p-4 flex items-center gap-3 col-span-2 lg:col-span-1">
              <div className="w-10 h-10 rounded-xl bg-violet-600 flex items-center justify-center flex-shrink-0">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="text-[11px] text-gray-400 font-semibold">ماہانہ خریداری</span>
                <div className="font-mono font-bold text-base text-gray-900 leading-tight">
                  Rs. {metrics.purchases.thisMonth}
                </div>
                <span className="text-[10px] text-gray-400">اس ماہ</span>
              </div>
            </div>
            <div className="card p-4 flex items-center gap-3 col-span-2 lg:col-span-2">
              <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center flex-shrink-0">
                <DollarSign className="w-5 h-5 text-white" />
              </div>
              <div>
                <span className="text-[11px] text-gray-400 font-semibold">بینک بیلنس</span>
                <div className="font-mono font-bold text-base text-sky-400 leading-tight">
                  Rs. {metrics.liquidity.bankBalance}
                </div>
                <span className="text-[10px] text-gray-400">
                  نقد کیش: Rs. {metrics.liquidity.cashInTill}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
