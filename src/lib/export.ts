// File exports generated in the browser: CSV, Excel and PDF.
export type Cell = string | number;
export type Sheet = { title: string; subtitle?: string; headers: string[]; rows: Cell[][] };

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function toCsv(headers: string[], rows: Cell[][]): string {
  const esc = (cell: Cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`;
  return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}

export function buildCsv(sheet: Sheet): Blob {
  // BOM so Excel opens Arabic machine names correctly.
  return new Blob(["\uFEFF" + toCsv(sheet.headers, sheet.rows)], { type: "text/csv;charset=utf-8" });
}

export async function buildXlsx(sheet: Sheet): Promise<Blob> {
  const { default: writeExcelFile } = await import("write-excel-file/universal-single-thread");
  const data = [
    sheet.headers.map((h) => ({ value: h, fontWeight: "bold" as const })),
    ...sheet.rows.map((r) => r.map((value) => ({ value }))),
  ];
  return writeExcelFile(data).toBlob();
}

const ROWS_PER_PAGE = 22;

/** PDF built from page images so Arabic machine names render correctly. */
export async function buildPdf(sheet: Sheet): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-20000px;top:0;width:1400px;background:#fff;";
  document.body.appendChild(host);
  try {
    const pages = Math.max(1, Math.ceil(sheet.rows.length / ROWS_PER_PAGE));
    for (let p = 0; p < pages; p++) {
      const page = document.createElement("div");
      page.style.cssText =
        'width:1400px;padding:28px 32px;background:#fff;color:#0f172a;font-family:"Plus Jakarta Sans",Arial,sans-serif;font-size:15px;';
      const h = document.createElement("div");
      h.style.cssText = "display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px;";
      const left = document.createElement("div");
      const title = document.createElement("div");
      title.style.cssText = "font-size:22px;font-weight:700;";
      title.textContent = sheet.title;
      left.appendChild(title);
      if (sheet.subtitle) {
        const sub = document.createElement("div");
        sub.style.cssText = "font-size:14px;color:#64748b;margin-top:4px;";
        sub.textContent = sheet.subtitle;
        left.appendChild(sub);
      }
      const right = document.createElement("div");
      right.style.cssText = "font-size:13px;color:#64748b;";
      right.textContent = `Three Wire ATM • Page ${p + 1} of ${pages}`;
      h.append(left, right);
      page.appendChild(h);

      const table = document.createElement("table");
      table.style.cssText = "width:100%;border-collapse:collapse;";
      const headRow = document.createElement("tr");
      for (const text of sheet.headers) {
        const th = document.createElement("th");
        th.style.cssText = "text-align:left;padding:9px 10px;background:#0b192e;color:#fff;font-size:13px;font-weight:600;";
        th.textContent = text;
        headRow.appendChild(th);
      }
      table.appendChild(headRow);
      const slice = sheet.rows.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE);
      slice.forEach((row, i) => {
        const tr = document.createElement("tr");
        for (const cell of row) {
          const td = document.createElement("td");
          td.dir = "auto";
          td.style.cssText = `padding:8px 10px;border-bottom:1px solid #e2e8f0;background:${i % 2 ? "#f8fafc" : "#fff"};`;
          td.textContent = String(cell ?? "");
          tr.appendChild(td);
        }
        table.appendChild(tr);
      });
      if (slice.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = sheet.headers.length;
        td.style.cssText = "padding:24px;text-align:center;color:#64748b;";
        td.textContent = "No data to display";
        tr.appendChild(td);
        table.appendChild(tr);
      }
      page.appendChild(table);
      host.replaceChildren(page);

      const canvas = await html2canvas(page, { scale: 1.5, backgroundColor: "#ffffff" });
      const width = 277;
      const height = Math.min(190, (canvas.height / canvas.width) * width);
      if (p > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 10, 10, width, height);
    }
  } finally {
    host.remove();
  }
  return pdf.output("blob");
}

export type ExportFormat = "PDF" | "XLSX" | "CSV";

export async function buildExport(format: ExportFormat, sheet: Sheet): Promise<Blob> {
  if (format === "CSV") return buildCsv(sheet);
  if (format === "XLSX") return buildXlsx(sheet);
  return buildPdf(sheet);
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
