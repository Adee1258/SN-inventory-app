/**
 * Export Utility for Wholesale / Ghalla Mandi ERP
 * Handles CSV / Excel downloads with UTF-8 BOM so Microsoft Excel renders numbers and text perfectly.
 */
export function exportToCsv(filename: string, headers: string[], rows: (string | number | undefined | null)[][]): void {
  const sanitize = (val: string | number | undefined | null): string => {
    if (val === undefined || val === null) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headerRow = headers.map(sanitize).join(',');
  const dataRows = rows.map((row) => row.map(sanitize).join(','));
  const csvContent = '\uFEFF' + [headerRow, ...dataRows].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Triggers system print dialog — only prints the #invoice-print-area element.
 * Works in Electron (via IPC) and in the browser (via window.print + scoped CSS).
 */
export function printDocument(): void {
  // Open a new blank window with just the invoice HTML and print it
  const printArea = document.getElementById('invoice-print-area');
  if (!printArea) {
    // Fallback
    if ((window as any).electronAPI) {
      (window as any).electronAPI.printInvoice();
    } else {
      window.print();
    }
    return;
  }

  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (!printWindow) {
    // Popup blocked — fallback to old method
    if ((window as any).electronAPI) {
      (window as any).electronAPI.printInvoice();
    } else {
      window.print();
    }
    return;
  }

  // Collect all stylesheets from the current document
  const styleLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map((l) => l.outerHTML)
    .join('\n');

  const inlineStyles = Array.from(document.querySelectorAll('style'))
    .map((s) => s.outerHTML)
    .join('\n');

  printWindow.document.write(`<!DOCTYPE html>
<html lang="ur" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>بل / رسید</title>
  ${styleLinks}
  ${inlineStyles}
  <style>
    @media print {
      body { margin: 0; padding: 0; background: #fff; }
      .print\\:hidden { display: none !important; }
    }
    body { background: #fff; color: #0f172a; font-family: 'Noto Naskh Arabic', 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; }
  </style>
</head>
<body dir="rtl">
  ${printArea.innerHTML}
  <script>
    window.onload = function() {
      window.print();
      setTimeout(function() { window.close(); }, 500);
    };
  <\/script>
</body>
</html>`);
  printWindow.document.close();
}

export interface PrintableSummaryCard {
  label: string;
  value: string;
}

export interface PrintableReportOptions {
  title: string;
  subtitle?: string;
  dateRange?: string;
  summaryCards?: PrintableSummaryCard[];
  headers: string[];
  rows: (string | number | undefined | null)[][];
  footerNote?: string;
}

function escapeHtml(val: string | number | undefined | null): string {
  if (val === undefined || val === null) return '—';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds a clean, standalone A4-ready HTML document for reports and ledgers
 * with full Urdu + English font support.
 */
export function buildPrintableReportHtml(options: PrintableReportOptions): string {
  const generatedAt = new Date().toLocaleString('ur-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const summaryHtml =
    options.summaryCards && options.summaryCards.length > 0
      ? `<div class="summary-grid">
          ${options.summaryCards
            .map(
              (c) => `<div class="summary-card">
                <div class="summary-label">${escapeHtml(c.label)}</div>
                <div class="summary-value">${escapeHtml(c.value)}</div>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  const headerCells = options.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows =
    options.rows.length > 0
      ? options.rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`
          )
          .join('')
      : `<tr><td colspan="${Math.max(options.headers.length, 1)}" class="empty-row">کوئی ریکارڈ نہیں ملا</td></tr>`;

  return `<!DOCTYPE html>
<html lang="ur" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      direction: rtl;
      font-family: 'Noto Naskh Arabic', 'Segoe UI', Tahoma, 'Jameel Noori Nastaleeq', Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.5;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
    }
    .brand-sub {
      font-size: 10px;
      color: #475569;
      margin-top: 2px;
    }
    .doc-meta {
      text-align: left;
      font-size: 10px;
      color: #475569;
    }
    .doc-title {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin: 0 0 2px 0;
    }
    .doc-subtitle {
      font-size: 11px;
      color: #334155;
      margin: 0 0 10px 0;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 8px;
      margin-bottom: 14px;
    }
    .summary-card {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 7px 10px;
      background: #f8fafc;
    }
    .summary-label {
      font-size: 9px;
      font-weight: 700;
      color: #475569;
    }
    .summary-value {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
      direction: ltr;
      unicode-bidi: plaintext;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 4px;
      font-size: 10px;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    th {
      background: #1e293b;
      color: #ffffff;
      text-align: right;
      padding: 6px 7px;
      font-weight: 700;
      font-size: 9.5px;
      border: 1px solid #1e293b;
    }
    td {
      padding: 5px 7px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
      color: #1e293b;
      text-align: right;
    }
    tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .empty-row {
      text-align: center;
      color: #64748b;
      padding: 18px;
      font-style: italic;
    }
    .doc-footer {
      margin-top: 14px;
      padding-top: 8px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748b;
    }
  </style>
</head>
<body dir="rtl">
  <div class="doc-header">
    <div>
      <div class="brand">ایس این انوینٹری و غلہ منڈی نظام</div>
      <div class="brand-sub">ہول سیل تجارت و کمیشن مینجمنٹ سسٹم</div>
    </div>
    <div class="doc-meta">
      ${options.dateRange ? `<div><strong>مدت:</strong> ${escapeHtml(options.dateRange)}</div>` : ''}
      <div><strong>تاریخِ اجرا:</strong> ${escapeHtml(generatedAt)}</div>
    </div>
  </div>
  <h1 class="doc-title">${escapeHtml(options.title)}</h1>
  ${options.subtitle ? `<p class="doc-subtitle">${escapeHtml(options.subtitle)}</p>` : ''}
  ${summaryHtml}
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="doc-footer">
    <span>${escapeHtml(options.footerNote || 'ایس این انوینٹری سسٹم • کمپیوٹر سے تیار کردہ رپورٹ')}</span>
    <span>کل اندراجات: ${options.rows.length}</span>
  </div>
</body>
</html>`;
}

function openBrowserPrintFallback(html: string): void {
  const printWindow = window.open('', '_blank', 'width=960,height=720');
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 250);
    return;
  }

  // Hidden iframe fallback if popup is blocked
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 250);
  }
}

/**
 * Downloads a formatted A4 PDF in Electron (native Save dialog) or triggers
 * clean Print-to-PDF in web browsers.
 */
export async function downloadPdfDocument(
  filename: string,
  options: PrintableReportOptions
): Promise<{ saved: boolean; filePath?: string; canceled?: boolean }> {
  const html = buildPrintableReportHtml(options);
  if (window.electronAPI?.savePdf) {
    return window.electronAPI.savePdf(html, filename);
  }
  openBrowserPrintFallback(html);
  return { saved: true };
}

/**
 * Prints a clean formatted A4 report/ledger in Electron or web browser.
 */
export async function printFormattedReport(options: PrintableReportOptions): Promise<void> {
  const html = buildPrintableReportHtml(options);
  if (window.electronAPI?.printHtml) {
    await window.electronAPI.printHtml(html);
    return;
  }
  openBrowserPrintFallback(html);
}
