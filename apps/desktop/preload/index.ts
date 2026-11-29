import { contextBridge, ipcRenderer } from 'electron';

export interface SavePdfResult {
  saved: boolean;
  filePath?: string;
  canceled?: boolean;
}

export interface ElectronAPI {
  printInvoice: (options?: unknown) => Promise<boolean>;
  printHtml: (html: string) => Promise<boolean>;
  savePdf: (html: string, defaultFilename: string) => Promise<SavePdfResult>;
  getAppVersion: () => string;
  platform: string;
}

const api: ElectronAPI = {
  printInvoice: (options) => ipcRenderer.invoke('print-invoice', options),
  printHtml: (html) => ipcRenderer.invoke('print-html', html),
  savePdf: (html, defaultFilename) => ipcRenderer.invoke('save-pdf', { html, defaultFilename }),
  getAppVersion: () => '1.0.0',
  platform: process.platform,
};

contextBridge.exposeInMainWorld('electronAPI', api);
