export interface SavePdfResult {
  saved: boolean;
  filePath?: string;
  canceled?: boolean;
}

export interface ElectronAPI {
  printInvoice: (options?: unknown) => Promise<boolean>;
  printHtml?: (html: string) => Promise<boolean>;
  savePdf?: (html: string, defaultFilename: string) => Promise<SavePdfResult>;
  getAppVersion: () => string;
  platform: string;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
