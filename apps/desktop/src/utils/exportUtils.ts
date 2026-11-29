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
<html>
<head>
  <meta charset="UTF-8" />
  <title>Invoice</title>
  ${styleLinks}
  ${inlineStyles}
  <style>
    @media print {
      body { margin: 0; padding: 0; background: #fff; }
      .print\\:hidden { display: none !important; }
    }
    body { background: #fff; color: #0f172a; font-family: sans-serif; }
  </style>
</head>
<body>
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
