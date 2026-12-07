import React from 'react';
import { Server, Wifi, WifiOff, LogOut, Upload, CheckCircle2, RefreshCw } from 'lucide-react';

import type { ApiMode } from '../../api/client.js';

interface HeaderProps {
  title: string;
  isDbConnected: boolean;
  cloudSyncEnabled: boolean;
  apiMode?: ApiMode;
  onCycleApiMode?: () => void;
  username?: string;
  onLogout?: () => void;
  syncPending?: number;
  localServerUp?: boolean;
  isSyncing?: boolean;
  onSyncNow?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  isDbConnected,
  cloudSyncEnabled,
  apiMode = 'auto',
  onCycleApiMode,
  username = 'Admin',
  onLogout,
  syncPending = 0,
  localServerUp = false,
  isSyncing = false,
  onSyncNow,
}) => {
  const modeLabel =
    apiMode === 'auto'
      ? isDbConnected
        ? 'آٹو • آن لائن'
        : 'آٹو • آف لائن'
      : apiMode === 'online'
        ? 'صرف کلاؤڈ'
        : 'آف لائن موڈ';
  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 select-none flex-shrink-0 shadow-sm">
      {/* ── Right (RTL start): Page Title ── */}
      <div className="flex items-center gap-3">
        <div className="h-5 w-0.5 bg-brand-500 rounded-full" />
        <div>
          <h2 className="text-sm font-bold text-gray-900 leading-tight">{title}</h2>
          <span className="text-[10px] text-gray-400 leading-none">
            ایس این انوینٹری نظام &nbsp;•&nbsp; v1.1.0
          </span>
        </div>
      </div>

      {/* ── Left (RTL end): Status & Actions ── */}
      <div className="flex items-center gap-3">

        {/* DB Status */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
            apiMode === 'offline'
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : isDbConnected
                ? 'bg-green-50 border-green-200 text-green-700'
                : 'bg-red-50 border-red-200 text-red-600'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              apiMode === 'offline'
                ? 'bg-amber-500'
                : isDbConnected
                  ? 'bg-green-500 animate-pulse'
                  : 'bg-red-500'
            }`}
          />
          <Server className="w-3 h-3" />
          <span>
            {apiMode === 'offline'
              ? 'آف لائن کیچ فعال'
              : isDbConnected
                ? 'کلاؤڈ آن لائن'
                : 'کلاؤڈ آف لائن'}
          </span>
        </div>

        {/* Cloud / Offline Mode Switch */}
        <button
          type="button"
          onClick={onCycleApiMode}
          title="کنکشن موڈ تبدیل کرنے کے لیے کلک کریں: آٹو -> آف لائن -> صرف کلاؤڈ"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
            cloudSyncEnabled
              ? 'bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100'
              : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          {cloudSyncEnabled
            ? <Wifi className="w-3 h-3 text-sky-500" />
            : <WifiOff className="w-3 h-3 text-gray-500" />}
          <span>{modeLabel}</span>
        </button>

        {/* Sync Badge / Push Button */}
        <button
          type="button"
          onClick={onSyncNow}
          disabled={isSyncing}
          title={
            syncPending > 0
              ? `${syncPending} ریکارڈ اپلوڈ ہونا باقی ہیں — ابھی سنک کرنے کے لیے کلک کریں`
              : 'تمام ڈیٹا کلاؤڈ کے ساتھ سنک ہے (دوبارہ سنک کے لیے کلک کریں)'
          }
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
            isSyncing
              ? 'bg-sky-50 border-sky-200 text-sky-700'
              : syncPending > 0
                ? 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
          }`}
        >
          {isSyncing ? (
            <>
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>سنک ہو رہا ہے…</span>
            </>
          ) : syncPending > 0 ? (
            <>
              <Upload className="w-3 h-3" />
              <span>اپلوڈ کریں ({syncPending})</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3 h-3" />
              <span>سنک مکمل</span>
            </>
          )}
        </button>

        {/* Divider */}
        <div className="w-px h-5 bg-gray-200" />

        {/* Owner Badge */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow">
              <span className="text-[10px] font-bold text-white">
                {username.charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-xs font-semibold text-gray-800">{username}</span>
              <span className="text-[9px] text-brand-600 font-bold mt-0.5">مالک</span>
            </div>
          </div>

          {onLogout && (
            <button
              onClick={onLogout}
              title="لاک / لاگ آؤٹ"
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 border border-transparent hover:border-red-200 transition-all"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
